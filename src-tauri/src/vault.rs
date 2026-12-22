// Process-only secret cache. The OS credential vault remains authoritative on
// every launch; no secret or denial state is persisted by this module.
use super::{key,Res};
use std::{collections::HashMap,sync::{Mutex,atomic::{AtomicBool,Ordering}}};
use zeroize::Zeroizing;

pub(super) type Secret=Zeroizing<String>;
enum Entry { Ready(Secret), Unavailable }
#[derive(Default)]
pub(super) struct Vault {
    entries:Mutex<HashMap<String,Entry>>,
    closed:AtomicBool,
}

impl Vault {
    fn check_open(&self)->Res<()> {
        if self.closed.load(Ordering::Acquire){Err("Credential vault is closing".into())}else{Ok(())}
    }
    // Keep the lock across a cold read. Incoming requests for the same
    // secret coalesce, and prompts for different entries cannot overlap.
    pub(super) fn get_or_load(&self,id:&str,load:impl FnOnce()->Res<Secret>)->Res<Secret>{
        self.check_open()?;
        let mut entries=self.entries.lock().map_err(|_|"Credential vault unavailable")?;
        self.check_open()?;
        match entries.get(id){
            Some(Entry::Ready(value))=>return Ok(value.clone()),
            Some(Entry::Unavailable)=>return Err("Credential unavailable; quit and reopen Talk to retry vault access".into()),
            None=>{}
        }
        let result=load();
        // Explicit quit may happen while macOS is displaying an access dialog.
        if self.check_open().is_err(){entries.clear();return Err("Credential vault is closing".into());}
        match result {
            Ok(value)=>{entries.insert(id.into(),Entry::Ready(value.clone()));Ok(value)}
            Err(e)=>{entries.insert(id.into(),Entry::Unavailable);Err(e)}
        }
    }

    pub(super) fn password(&self,id:&str)->Res<Secret>{
        self.get_or_load(id,||key(id)?.get_password().map(Zeroizing::new)
            .map_err(|_|"Credential unavailable; quit and reopen Talk to retry vault access".into()))
    }

    pub(super) fn store(&self,id:&str,password:&str)->Res<()>{
        self.check_open()?;
        let mut entries=self.entries.lock().map_err(|_|"Credential vault unavailable")?;
        self.check_open()?;
        key(id)?.set_password(password).map_err(|_|"Cannot save the credential in the OS credential vault")?;
        self.check_open()?;
        entries.insert(id.into(),Entry::Ready(Zeroizing::new(password.to_owned())));
        Ok(())
    }

    fn delete_with(&self,id:&str,delete:impl FnOnce()->Res<()>)->Res<()>{
        let mut entries=self.entries.lock().map_err(|_|"Credential vault unavailable")?;
        entries.remove(id); // Evict even when the OS refuses the operation.
        if let Err(e)=delete(){entries.insert(id.into(),Entry::Unavailable);return Err(e);}
        Ok(())
    }

    pub(super) fn delete(&self,id:&str)->Res<()>{
        self.delete_with(id,||match key(id)?.delete_credential(){
            Ok(())|Err(keyring::Error::NoEntry)=>Ok(()),
            Err(_)=>Err("Could not delete stored credential".into())
        })
    }

    pub(super) fn evict(&self,id:&str)->Res<()>{
        self.entries.lock().map_err(|_|"Credential vault unavailable")?.remove(id);
        Ok(())
    }

    // Do not block quit on an OS authentication dialog. If a read is in
    // flight it will discard its result as soon as control returns.
    pub(super) fn shutdown(&self){
        self.closed.store(true,Ordering::Release);
        if let Ok(mut entries)=self.entries.try_lock(){entries.clear();}
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    use std::{sync::{Arc,Barrier,atomic::AtomicUsize},thread,time::Duration};
    #[test]
    fn concurrent_reads_share_one_os_lookup_and_isolate_entries(){
        let vault=Arc::new(Vault::default());
        let count=Arc::new(AtomicUsize::new(0));
        let start=Arc::new(Barrier::new(8));
        let jobs:Vec<_>=(0..8).map(|_|{
            let (vault,count,start)=(vault.clone(),count.clone(),start.clone());
            thread::spawn(move||{
                start.wait();
                let value=vault.get_or_load("account-a",||{
                    count.fetch_add(1,Ordering::SeqCst);
                    thread::sleep(Duration::from_millis(20));
                    Ok(Zeroizing::new("test-a".into()))
                }).unwrap();
                assert_eq!(value.as_str(),"test-a");
            })
        }).collect();
        for job in jobs{job.join().unwrap();}
        assert_eq!(count.load(Ordering::SeqCst),1);
        assert_eq!(vault.get_or_load("account-b",||Ok(Zeroizing::new("test-b".into()))).unwrap().as_str(),"test-b");
        assert_eq!(vault.get_or_load("cache:account-a",||Ok(Zeroizing::new("test-cache".into()))).unwrap().as_str(),"test-cache");
    }
    #[test]
    fn denied_access_is_not_immediately_retried_by_background_work(){
        let vault=Vault::default();
        assert!(vault.get_or_load("denied",||Err("denied".into())).is_err());
        assert!(vault.get_or_load("denied",||panic!("unexpected repeated OS lookup")).is_err());
        assert!(vault.get_or_load("other",||Ok(Zeroizing::new("ok".into()))).is_ok());
        vault.shutdown();
        assert!(vault.entries.lock().unwrap().is_empty());
        assert!(vault.get_or_load("other",||panic!("lookup after shutdown")).is_err());
    }
    #[test]
    fn removal_evicts_old_secret_and_failure_blocks_stale_reads(){
        let vault=Vault::default();
        vault.get_or_load("a",||Ok(Zeroizing::new("old".into()))).unwrap();
        vault.get_or_load("b",||Ok(Zeroizing::new("keep".into()))).unwrap();
        vault.delete_with("a",||Ok(())).unwrap();
        assert_eq!(vault.get_or_load("a",||Ok(Zeroizing::new("new".into()))).unwrap().as_str(),"new");
        assert!(vault.delete_with("a",||Err("denied".into())).is_err());
        assert!(vault.get_or_load("a",||panic!("denied deletion retried")).is_err());
        assert_eq!(vault.get_or_load("b",||panic!("other account evicted")).unwrap().as_str(),"keep");
    }
    #[test]
    fn late_lookup_is_discarded_during_shutdown(){
        let vault=Vault::default();
        assert!(vault.get_or_load("late",||{vault.shutdown();Ok(Zeroizing::new("test".into()))}).is_err());
        assert!(vault.entries.lock().unwrap().is_empty());
    }
}
