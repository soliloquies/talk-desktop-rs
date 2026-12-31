// Bounded encrypted snapshots; keys are stored separately in the OS credential vault.
use super::*;
use aes_gcm::{Aes256Gcm,KeyInit,Nonce,aead::{Aead,OsRng,Payload,rand_core::RngCore}};
use std::time::{SystemTime,UNIX_EPOCH};
const LIMIT:usize=8*1024*1024;
#[derive(Default,Serialize,Deserialize)]
struct Snapshot { rooms:Option<Entry>, messages:HashMap<String,Entry> }
#[derive(Clone,Serialize,Deserialize)]
pub struct Entry { at:u64,data:Value }
fn now()->u64{SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()}
fn path(core:&Core,id:&str)->Res<PathBuf>{Uuid::parse_str(id).map_err(|_|"Invalid account ID")?;Ok(core.directory.join("offline").join(format!("{id}.bin")))}
fn cipher(core:&Core,id:&str,create:bool)->Res<Aes256Gcm>{
 let entry_id=format!("cache:{id}");
 let encoded=core.vault.get_or_load(&entry_id,||{
  let e=key(&entry_id)?;
  match e.get_password(){
   Ok(s)=>Ok(zeroize::Zeroizing::new(s)),
   Err(keyring::Error::NoEntry) if create=>{
    let mut b=zeroize::Zeroizing::new([0u8;32]);OsRng.fill_bytes(&mut *b);
    let encoded=zeroize::Zeroizing::new(STANDARD.encode(&*b));
    e.set_password(encoded.as_str()).map_err(|_|"Cache key unavailable")?;Ok(encoded)
   },
   _=>Err("Cache key unavailable; quit and reopen Talk to retry vault access".into())
  }
 })?;
 let bytes=zeroize::Zeroizing::new(STANDARD.decode(encoded.as_str()).map_err(|_|"Invalid cache key")?);
 Aes256Gcm::new_from_slice(&bytes).map_err(|_|"Invalid cache key".into())
}
fn encrypt(c:&Aes256Gcm,id:&str,plain:&[u8])->Res<Vec<u8>>{
 let mut n=[0u8;12];OsRng.fill_bytes(&mut n);
 let data=c.encrypt(Nonce::from_slice(&n),Payload{msg:plain,aad:id.as_bytes()}).map_err(|_|"Cache encryption failed")?;
 let mut out=b"TRSC1".to_vec();out.extend_from_slice(&n);out.extend_from_slice(&data);Ok(out)
}
fn decrypt(c:&Aes256Gcm,id:&str,data:&[u8])->Res<Vec<u8>>{
 if !data.starts_with(b"TRSC1")||data.len()<33||data.len()>LIMIT+64{return Err("Invalid cache".into());}
 c.decrypt(Nonce::from_slice(&data[5..17]),Payload{msg:&data[17..],aad:id.as_bytes()}).map_err(|_|"Cache verification failed".into())
}
fn load(core:&Core,id:&str)->Res<Snapshot>{
 let p=path(core,id)?;
 match fs::metadata(&p){
  Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(Snapshot::default()),
  Ok(m) if m.len()<=LIMIT as u64+64=>{let b=fs::read(p).map_err(|_|"Cache unavailable")?;let plain=decrypt(&cipher(core,id,false)?,id,&b)?;serde_json::from_slice(&plain).map_err(|_|"Invalid cache".into())},
  _=>Err("Cache unavailable".into())
 }
}
fn save(core:&Core,id:&str,s:&mut Snapshot)->Res<()>{
 while s.messages.len()>20 {let k=s.messages.iter().min_by_key(|(_,v)|v.at).map(|(k,_)|k.clone()).ok_or("Cache unavailable")?;s.messages.remove(&k);}
 let plain=loop{let p=serde_json::to_vec(s).map_err(|_|"Invalid cache")?;if p.len()<=LIMIT{break p;}let k=s.messages.iter().min_by_key(|(_,v)|v.at).map(|(k,_)|k.clone()).ok_or("Cache exceeds limit")?;s.messages.remove(&k);};
 let p=path(core,id)?;let bytes=encrypt(&cipher(core,id,true)?,id,&plain)?;
 fs::create_dir_all(p.parent().ok_or("Invalid cache directory")?).map_err(|_|"Cache directory unavailable")?;
 let tmp=p.with_extension("tmp");fs::write(&tmp,bytes).map_err(|_|"Cache write failed")?;fs::rename(&tmp,&p).map_err(|_|"Cache replacement failed".into())
}
fn scrub(v:&mut Value){match v{Value::Object(m)=>{m.retain(|k,_|!matches!(k.to_ascii_lowercase().as_str(),"password"|"apppassword"|"sessionid"|"ticket"|"helloauthparams"|"credential"|"resumetoken"|"resumeid"));for v in m.values_mut(){scrub(v);}},Value::Array(a)=>for v in a{scrub(v)},_=>{}}}
pub fn remember(core:&Core,id:&str,token:Option<&str>,result:&Value,incremental:bool){
 if !result.is_array()||(incremental&&result.as_array().is_some_and(|a|a.is_empty())){return;}
 let Ok(_guard)=core.cache_lock.lock()else{return;};if account(core,id).is_err(){return;}
 let Ok(mut s)=load(core,id)else{return;};
 let mut data=result.clone();scrub(&mut data);
 if let Some(t)=token{
  let mut rows=std::collections::BTreeMap::new();
  if incremental{if let Some(a)=s.messages.get(t).and_then(|v|v.data.as_array()){for m in a{if let Some(i)=m["id"].as_u64(){rows.insert(i,m.clone());}}}}
  if let Some(a)=data.as_array(){for m in a{if let Some(i)=m["id"].as_u64(){rows.insert(i,m.clone());}}}
  let mut v:Vec<_>=rows.into_values().rev().take(100).collect();v.reverse();data=Value::Array(v);
  if s.messages.get(t).is_some_and(|e|e.data==data&&now().saturating_sub(e.at)<60){return;}
  s.messages.insert(t.into(),Entry{at:now(),data});
 }else{
  if s.rooms.as_ref().is_some_and(|e|e.data==data&&now().saturating_sub(e.at)<60){return;}
  if let Some(a)=data.as_array(){s.messages.retain(|t,_|a.iter().any(|r|r["token"].as_str()==Some(t.as_str())));}
  s.rooms=Some(Entry{at:now(),data});
 }
 let _=save(core,id,&mut s);
}
// Remove an acknowledged deletion from the encrypted offline snapshot.
pub fn forget_message(core:&Core,id:&str,token:&str,message_id:u64){
 let Ok(_g)=core.cache_lock.lock()else{return;};if account(core,id).is_err(){return;}
 let Ok(mut s)=load(core,id)else{return;};
 if let Some(e)=s.messages.get_mut(token){if let Some(rows)=e.data.as_array_mut(){rows.retain(|m|m["id"].as_u64()!=Some(message_id));}}
 if let Some(e)=s.rooms.as_mut(){if let Some(rows)=e.data.as_array_mut(){for r in rows{if r["token"].as_str()==Some(token)&&r["lastMessage"]["id"].as_u64()==Some(message_id){r["lastMessage"]=Value::Null;}}}}
 let _=save(core,id,&mut s);
}
// Map tiles are public raster data, but viewed areas may be private; store
// separately per account, encrypted with the existing account cache key.
fn tile_dir(core:&Core,id:&str)->Res<PathBuf>{Uuid::parse_str(id).map_err(|_|"Invalid account ID")?;Ok(core.directory.join("map-tiles").join(id))}
pub fn map_tile_read(core:&Core,id:&str,x:u32,y:u32)->Option<Value>{
 let _g=core.cache_lock.lock().ok()?;account(core,id).ok()?;
 let path=tile_dir(core,id).ok()?.join(format!("13-{x}-{y}.bin"));
 if fs::metadata(&path).ok()?.len()>800*1024{return None;}
 let plain=decrypt(&cipher(core,id,false).ok()?,id,&fs::read(path).ok()?).ok()?;
 serde_json::from_slice(&plain).ok()
}
pub fn map_tile_write(core:&Core,id:&str,x:u32,y:u32,value:Option<&Value>)->Res<()>{
 let _g=core.cache_lock.lock().map_err(|_|"Cache unavailable")?;account(core,id)?;
 let dir=tile_dir(core,id)?;let path=dir.join(format!("13-{x}-{y}.bin"));
 if let Some(value)=value{
  let plain=serde_json::to_vec(value).map_err(|_|"Cache unavailable")?;
  if plain.len()>700*1024{return Err("Map tile too large".into());}
  fs::create_dir_all(&dir).map_err(|_|"Cache unavailable")?;
  let tmp=path.with_extension("tmp");fs::write(&tmp,encrypt(&cipher(core,id,true)?,id,&plain)?).map_err(|_|"Cache unavailable")?;
  if path.exists(){fs::remove_file(&path).map_err(|_|"Cache unavailable")?;}
  fs::rename(&tmp,&path).map_err(|_|"Cache unavailable")?;
  let mut files:Vec<_>=fs::read_dir(&dir).map_err(|_|"Cache unavailable")?.filter_map(Result::ok).filter(|e|e.path().extension().is_some_and(|x|x=="bin")).collect();
  files.sort_by_key(|e|e.metadata().and_then(|m|m.modified()).ok());
  let excess=files.len().saturating_sub(256);for entry in files.into_iter().take(excess){let _=fs::remove_file(entry.path());}
 }else if path.exists(){fs::remove_file(path).map_err(|_|"Cache unavailable")?;}
 Ok(())
}
pub fn purge(core:&Core,id:&str)->Res<()>{
 let _g=core.cache_lock.lock().map_err(|_|"Cache unavailable")?;let p=path(core,id)?;
 core.vault.evict(&format!("cache:{id}"))?;
 let tiles=tile_dir(core,id)?;match fs::remove_dir_all(tiles){Ok(())=>{},Err(e) if e.kind()==std::io::ErrorKind::NotFound=>{},Err(_)=>return Err("Map cache deletion failed".into())}
 for f in [p.with_extension("tmp"),p]{match fs::remove_file(f){Ok(())=>{},Err(e) if e.kind()==std::io::ErrorKind::NotFound=>{},Err(_)=>return Err("Cache deletion failed".into())}}
 core.vault.delete(&format!("cache:{id}")).map_err(|_|"Cache key deletion failed".into())
}
#[tauri::command]
pub fn cached_rooms(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<Option<Entry>>{
 main_only(&window)?;account(&core,&id)?;let _g=core.cache_lock.lock().map_err(|_|"Cache unavailable")?;Ok(load(&core,&id)?.rooms)
}
#[tauri::command]
pub fn cached_messages(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<Option<Entry>>{
 main_only(&window)?;account(&core,&id)?;room_path(&token)?;let _g=core.cache_lock.lock().map_err(|_|"Cache unavailable")?;Ok(load(&core,&id)?.messages.remove(&token))
}
#[tauri::command]
pub fn clear_cache(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<()>{main_only(&window)?;account(&core,&id)?;viewer::close_account_viewers(window.app_handle(),&id);purge(&core,&id)}
#[cfg(test)]
mod tests{use super::*;#[test]fn account_binding_and_tamper(){let c=Aes256Gcm::new_from_slice(&[7;32]).unwrap();let mut b=encrypt(&c,"a",b"hello").unwrap();assert_eq!(decrypt(&c,"a",&b).unwrap(),b"hello");assert!(decrypt(&c,"b",&b).is_err());let i=b.len()-1;b[i]^=1;assert!(decrypt(&c,"a",&b).is_err());}}

