// Capability-gated UI; server remains authoritative for permissions.
use super::*;

#[tauri::command]
pub async fn reaction_details(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message_id:u64,reaction:String)->Res<Value>{
    main_only(&window)?;room_path(&token)?;
    if message_id==0||!valid_reaction(&reaction){return Err("Invalid message or reaction".into());}
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::GET,&format!("ocs/v2.php/apps/spreed/api/v1/reaction/{token}/{message_id}"),&[("reaction",&reaction)],None).await
}
fn reminder_timestamp(timestamp:Option<u64>,now:u64)->Res<u64>{
    timestamp.filter(|t|*t>now&&*t<=now.saturating_add(366*24*60*60)).ok_or("Choose a future reminder within one year".into())
}
#[tauri::command]
pub async fn message_reminder(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message_id:u64,action:String,timestamp:Option<u64>)->Res<Value>{
    main_only(&window)?;
    if message_id==0{return Err("Invalid message ID".into());}
    let path=format!("{}/{message_id}/reminder",room_path(&token)?);
    let (method,body)=match action.as_str(){
        "get"=>(Method::GET,None),
        "set"=>{let now=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|_|"Invalid system clock")?.as_secs();(Method::POST,Some(serde_json::json!({"timestamp":reminder_timestamp(timestamp,now)?})))},
        "remove"=>(Method::DELETE,None),
        _=>return Err("Unsupported reminder action".into())
    };
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,method,&path,&[],body).await
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn validates_reaction_and_reminder(){
        assert!(valid_reaction("👍🏽"));assert!(valid_reaction("❤️"));assert!(!valid_reaction(""));assert!(!valid_reaction("a b"));assert!(!valid_reaction(&"a".repeat(65)));
        assert_eq!(reminder_timestamp(Some(101),100),Ok(101));assert!(reminder_timestamp(Some(100),100).is_err());assert!(reminder_timestamp(Some(u64::MAX),100).is_err());assert!(reminder_timestamp(None,100).is_err());
    }
}
