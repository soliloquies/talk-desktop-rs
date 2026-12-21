#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use reqwest::{Client, Method, StatusCode, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::HashMap, fs, path::PathBuf, sync::Mutex, time::{Duration, Instant}};
use tauri::{Manager, State};
use uuid::Uuid;
use base64::{Engine as _, engine::general_purpose::STANDARD};
use tauri_plugin_notification::NotificationExt;

const SERVICE: &str = "io.github.soliloquies.talkdesktoprs";
type Res<T> = Result<T, String>;
#[derive(Clone, Serialize, Deserialize)]
struct Account { id: String, server: String, username: String }
struct Pending { server: String, endpoint: Url, token: String, started: Instant }
struct Core { http: Client, accounts: Mutex<Vec<Account>>, pending: Mutex<HashMap<String, Pending>>, directory: PathBuf }

fn base(s: &str) -> Res<Url> {
    let mut u = Url::parse(s.trim()).map_err(|_| "Enter a valid HTTPS Nextcloud URL".to_string())?;
    if u.scheme() != "https" || u.host_str().is_none() || !u.username().is_empty() || u.password().is_some() || u.query().is_some() || u.fragment().is_some() {
        return Err("Use an HTTPS URL without credentials, query or fragment".into());
    }
    let p = format!("{}/",u.path().trim_end_matches('/')); u.set_path(&p);
    Ok(u)
}
fn same_origin(a: &Url,b: &Url) -> bool {
    a.scheme()=="https" && a.origin()==b.origin() && b.username().is_empty() && b.password().is_none()
}
fn endpoint(a:&Account,path:&str)->Res<Url>{base(&a.server)?.join(path).map_err(|_|"Invalid endpoint".into())}
fn account(core:&Core,id:&str)->Res<Account>{
    core.accounts.lock().map_err(|_|"State unavailable")?.iter().find(|a|a.id==id).cloned().ok_or("Account not found".into())
}
fn key(id:&str)->Res<keyring::Entry>{keyring::Entry::new(SERVICE,id).map_err(|_|"OS credential vault unavailable".into())}
fn persist(core:&Core, accounts:&[Account])->Res<()> {
    let data=serde_json::to_vec_pretty(accounts).map_err(|_|"Could not serialize accounts")?;
    fs::create_dir_all(&core.directory).map_err(|_|"Cannot create settings directory")?;
    // Persist only public account metadata, never the app password.
    fs::write(core.directory.join("accounts.json"),data).map_err(|_|"Could not save account settings".into())
}
async fn request(core:&Core,a:&Account,pwd:&str,method:Method,path:&str,query:&[(&str,&str)],body:Option<Value>)->Res<Value>{
    let mut req=core.http.request(method,endpoint(a,path)?).basic_auth(&a.username,Some(pwd))
       .header("OCS-APIRequest","true").header("Accept","application/json").query(&[("format","json")]).query(query);
    if let Some(b)=body{req=req.json(&b);}
    let response=req.send().await.map_err(|_|"Network or TLS connection failed".to_string())?;
    if response.status()==StatusCode::NOT_MODIFIED {return Ok(Value::Array(vec![]));}
    if !response.status().is_success(){return Err(format!("Nextcloud returned HTTP {}",response.status().as_u16()));}
    let json:Value=response.json().await.map_err(|_|"Invalid Nextcloud API response".to_string())?;
    let meta=&json["ocs"]["meta"];
    if meta["status"].as_str()==Some("failure"){return Err(format!("Nextcloud API error {}",meta["statuscode"]));}
    json["ocs"].get("data").cloned().ok_or("Missing OCS data".into())
}
async fn save_account(core:&Core,server:&str,username:&str,password:&str)->Res<Account>{
    if username.trim().is_empty() || password.is_empty(){return Err("Empty account credentials".into());}
    let a=Account{id:Uuid::new_v4().to_string(),server:base(server)?.to_string(),username:username.to_string()};
    let rooms=request(core,&a,password,Method::GET,"ocs/v2.php/apps/spreed/api/v4/room",&[],None).await?;
    if !rooms.is_array(){return Err("Talk conversation API is unavailable".into());}
    let mut accounts=core.accounts.lock().map_err(|_|"State unavailable")?;
    if accounts.iter().any(|x|x.server==a.server && x.username==a.username){return Err("This account is already added; remove it first to reauthorize".into());}
    key(&a.id)?.set_password(password).map_err(|_|"Cannot save the app password in the OS credential vault")?;
    accounts.push(a.clone());
    if let Err(e)=persist(core,&accounts){accounts.pop();let _=key(&a.id).and_then(|k|k.delete_credential().map_err(|_|"Vault cleanup failed".into()));return Err(e);}
    Ok(a)
}
#[tauri::command]
fn accounts(core:State<'_,Core>)->Res<Vec<Account>>{Ok(core.accounts.lock().map_err(|_|"State unavailable")?.clone())}
#[tauri::command]
async fn add_account(core:State<'_,Core>,server:String,username:String,password:String)->Res<Account>{
    save_account(&core,&server,&username,&password).await
}
#[derive(Deserialize)]
struct Start { poll: Poll, login: String }
#[derive(Deserialize)]
struct Poll { token:String, endpoint:String }
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
struct LoginResult { server:String, login_name:String, app_password:String }
#[tauri::command]
async fn begin_login(core:State<'_,Core>,server:String)->Res<String>{
    let origin=base(&server)?;
    let r=core.http.post(origin.join("index.php/login/v2").map_err(|_|"Invalid URL")?).send().await.map_err(|_|"Login request failed")?;
    if !r.status().is_success(){return Err(format!("Login HTTP {}",r.status().as_u16()));}
    let s:Start=r.json().await.map_err(|_|"Invalid Login Flow response")?;
    let login=Url::parse(&s.login).map_err(|_|"Invalid login URL")?;
    let endpoint=Url::parse(&s.poll.endpoint).map_err(|_|"Invalid poll URL")?;
    if !same_origin(&origin,&login)||!same_origin(&origin,&endpoint){return Err("Server returned a different login origin; use an app password instead".into());}
    let id=Uuid::new_v4().to_string();
    open::that(login.as_str()).map_err(|_|"Could not open system browser")?;
    let mut pending=core.pending.lock().map_err(|_|"State unavailable")?;
    pending.retain(|_,p|p.started.elapsed()<Duration::from_secs(600));
    pending.insert(id.clone(),Pending{server:origin.to_string(),endpoint,token:s.poll.token,started:Instant::now()});
    Ok(id)
}
#[tauri::command]
async fn poll_login(core:State<'_,Core>,id:String)->Res<Option<Account>>{
    let (server,endpoint,token)={
        let mut p=core.pending.lock().map_err(|_|"State unavailable")?;
        p.retain(|_,v|v.started.elapsed()<Duration::from_secs(600));
        let entry=p.get(&id).ok_or("Login expired; please try again")?;
        (entry.server.clone(),entry.endpoint.clone(),entry.token.clone())
    };
    let r=core.http.post(endpoint).form(&[("token",token)]).send().await.map_err(|_|"Login polling failed")?;
    if r.status()==StatusCode::NOT_FOUND{return Ok(None);}
    if !r.status().is_success(){return Err(format!("Login polling HTTP {}",r.status().as_u16()));}
    let data:LoginResult=r.json().await.map_err(|_|"Invalid login response")?;
    if base(&server)?!=base(&data.server)?{return Err("Login result server mismatch".into());}
    core.pending.lock().map_err(|_|"State unavailable")?.remove(&id);
    Ok(Some(save_account(&core,&server,&data.login_name,&data.app_password).await?))
}
#[tauri::command]
fn cancel_login(core:State<'_,Core>,id:String)->Res<()>{
    core.pending.lock().map_err(|_|"State unavailable")?.remove(&id);Ok(())
}
#[tauri::command]
fn remove_account(core:State<'_,Core>,id:String)->Res<()>{
    let mut a=core.accounts.lock().map_err(|_|"State unavailable")?;
    let mut next=a.clone();next.retain(|x|x.id!=id);
    match key(&id)?.delete_credential(){Ok(())|Err(keyring::Error::NoEntry)=>{},Err(_)=>return Err("Could not delete stored credentials".into())}
    persist(&core,&next)?;*a=next;Ok(())
}
fn room_path(token:&str)->Res<String>{
    if token.is_empty()||!token.chars().all(|c|c.is_ascii_alphanumeric()||c=='-'||c=='_'){return Err("Invalid conversation token".into());}
    Ok(format!("ocs/v2.php/apps/spreed/api/v1/chat/{token}"))
}
#[tauri::command]
async fn list_rooms(core:State<'_,Core>,id:String)->Res<Value>{
    let a=account(&core,&id)?;let pwd=key(&id)?.get_password().map_err(|_|"Credential unavailable; add the account again")?;
    request(&core,&a,&pwd,Method::GET,"ocs/v2.php/apps/spreed/api/v4/room",&[],None).await
}
#[tauri::command]
async fn get_messages(core:State<'_,Core>,id:String,token:String,before:Option<u64>,mark_read:Option<bool>)->Res<Value>{
    let a=account(&core,&id)?;let pwd=key(&id)?.get_password().map_err(|_|"Credential unavailable")?;
    let offset=before.unwrap_or(0).to_string();
    let mut q=vec![("lookIntoFuture","0"),("limit","50"),("setReadMarker",if before.is_some()||!mark_read.unwrap_or(false){"0"}else{"1"})];
    if before.is_some(){q.push(("lastKnownMessageId",&offset));}
    request(&core,&a,&pwd,Method::GET,&room_path(&token)?,&q,None).await
}
#[tauri::command]
async fn send_message(core:State<'_,Core>,id:String,token:String,message:String,reply_to:Option<u64>)->Res<Value>{
    if message.trim().is_empty()||message.len()>32000{return Err("Message is empty or too large".into());}
    let a=account(&core,&id)?;let pwd=key(&id)?.get_password().map_err(|_|"Credential unavailable")?;
    let mut body=serde_json::json!({"message":message}); if let Some(reply)=reply_to {body["replyTo"]=serde_json::json!(reply);}
    request(&core,&a,&pwd,Method::POST,&room_path(&token)?,&[],Some(body)).await
}
#[tauri::command]
fn open_call(core:State<'_,Core>,id:String,token:String)->Res<()>{
    room_path(&token)?;let a=account(&core,&id)?;
    open::that(endpoint(&a,&format!("call/{token}"))?.as_str()).map_err(|_|"Could not open browser".into())
}
fn credentials(core:&Core,id:&str)->Res<(Account,String)>{
    let a=account(core,id)?;let pwd=key(id)?.get_password().map_err(|_|"Credential unavailable")?;Ok((a,pwd))
}
fn room_v4(token:&str)->Res<String>{room_path(token)?;Ok(format!("ocs/v2.php/apps/spreed/api/v4/room/{token}"))}
#[tauri::command]
async fn server_capabilities(core:State<'_,Core>,id:String)->Res<Value>{
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::GET,"ocs/v2.php/cloud/capabilities",&[],None).await
}
#[tauri::command]
async fn chat_action(core:State<'_,Core>,id:String,token:String,message_id:u64,action:String,value:Option<String>)->Res<Value>{
    if message_id==0{return Err("Invalid message ID".into());}
    let (a,pwd)=credentials(&core,&id)?;
    let path=format!("{}/{}",room_path(&token)?,message_id);
    let (method,path,body)=match action.as_str(){
       "edit"=>{let m=value.ok_or("Missing message")?;if m.trim().is_empty()||m.len()>32000{return Err("Invalid message length".into());}(Method::PUT,path,Some(serde_json::json!({"message":m})))},
       "delete"=>(Method::DELETE,path,None),
       "react"|"unreact"=>{let r=value.ok_or("Missing reaction")?;if !["👍","❤️","😂","🎉","😮","😢","👎"].contains(&r.as_str()){return Err("Unsupported reaction".into());}
         (if action=="react"{Method::POST}else{Method::DELETE},format!("ocs/v2.php/apps/spreed/api/v1/reaction/{token}/{message_id}"),Some(serde_json::json!({"reaction":r})))},
       _=>return Err("Unsupported message action".into())
    };
    request(&core,&a,&pwd,method,&path,&[],body).await
}
#[tauri::command]
async fn room_action(core:State<'_,Core>,id:String,token:String,action:String,value:Option<String>)->Res<Value>{
    let (a,pwd)=credentials(&core,&id)?;let room=room_v4(&token)?;
    let (method,path,body)=match action.as_str(){
      "favorite"=>(Method::POST,format!("{room}/favorite"),None),
      "unfavorite"=>(Method::DELETE,format!("{room}/favorite"),None),
      "unread"=>(Method::DELETE,format!("{}/read",room_path(&token)?),None),
      "read"=>(Method::POST,format!("{}/read",room_path(&token)?),None),
      "rename"=>{let name=value.ok_or("Missing name")?;if name.trim().is_empty()||name.chars().count()>255{return Err("Invalid room name".into());}(Method::PUT,room,Some(serde_json::json!({"roomName":name})))},
      _=>return Err("Unsupported conversation action".into())
    };
    request(&core,&a,&pwd,method,&path,&[],body).await
}
#[tauri::command]
async fn participants(core:State<'_,Core>,id:String,token:String)->Res<Value>{
    let (a,pwd)=credentials(&core,&id)?;request(&core,&a,&pwd,Method::GET,&format!("{}/participants",room_v4(&token)?),&[("includeStatus","true")],None).await
}
#[tauri::command]
async fn create_room(core:State<'_,Core>,id:String,kind:u8,name:String,invite:String)->Res<Value>{
    let (a,pwd)=credentials(&core,&id)?;
    let body=match kind {
      1 if !invite.trim().is_empty()=>serde_json::json!({"roomType":1,"invite":invite.trim()}),
      2 if !name.trim().is_empty()&&name.chars().count()<=255=>serde_json::json!({"roomType":2,"roomName":name.trim()}),
      _=>return Err("Enter a username or group name".into())
    };
    request(&core,&a,&pwd,Method::POST,"ocs/v2.php/apps/spreed/api/v4/room",&[],Some(body)).await
}
#[tauri::command]
async fn add_participant(core:State<'_,Core>,id:String,token:String,username:String)->Res<Value>{
    if username.trim().is_empty(){return Err("Enter a Nextcloud user ID".into());}
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::POST,&format!("{}/participants",room_v4(&token)?),&[],Some(serde_json::json!({"newParticipant":username.trim(),"source":"users"}))).await
}
#[tauri::command]
async fn image_data(core:State<'_,Core>,id:String,kind:String,token:Option<String>,file_id:Option<u64>)->Res<String>{
    let (a,pwd)=credentials(&core,&id)?;
    let (path,q)=match kind.as_str(){
       "avatar"=>{let t=token.ok_or("Missing conversation")?;room_path(&t)?;(format!("ocs/v2.php/apps/spreed/api/v1/room/{t}/avatar"),vec![])},
       "preview"=>{let f=file_id.filter(|x|*x>0).ok_or("Invalid file ID")?;("index.php/core/preview".into(),vec![("fileId",f.to_string()),("x","640".into()),("y","400".into()),("a","true".into())])},
       _=>return Err("Unsupported image type".into())
    };
    let mut response=core.http.get(endpoint(&a,&path)?).basic_auth(&a.username,Some(pwd)).header("OCS-APIRequest","true").query(&q).send().await.map_err(|_|"Image unavailable")?;
    if !response.status().is_success(){return Err("Image unavailable".into());}
    let mime=response.headers().get(reqwest::header::CONTENT_TYPE).and_then(|h|h.to_str().ok()).unwrap_or("").split(';').next().unwrap_or("").to_string();
    if !["image/png","image/jpeg","image/webp","image/gif"].contains(&mime.as_str()){return Err("Unsupported image format".into());}
    const LIMIT:usize=2*1024*1024;let mut data=Vec::new();
    if response.content_length().unwrap_or(0)>LIMIT as u64{return Err("Image too large".into());}
    while let Some(chunk)=response.chunk().await.map_err(|_|"Image transfer failed")?{
        if data.len()+chunk.len()>LIMIT{return Err("Image too large".into());}data.extend_from_slice(&chunk);
    }
    Ok(format!("data:{mime};base64,{}",STANDARD.encode(data)))
}
#[tauri::command]
fn open_file(core:State<'_,Core>,id:String,file_id:u64)->Res<()>{
    if file_id==0{return Err("Invalid file ID".into());}
    let a=account(&core,&id)?;open::that(endpoint(&a,&format!("index.php/f/{file_id}"))?.as_str()).map_err(|_|"Could not open browser".into())
}
fn safe_filename(name:&str)->Res<String>{
    if name.is_empty()||name=="."||name==".."||name.chars().count()>180||name.chars().any(|c|c.is_control()||"/\\:*?\"<>|".contains(c))||name.ends_with(['.',' ']){return Err("Unsupported file name".into());}
    Ok(name.to_string())
}
fn dav_url(a:&Account,parts:&[&str])->Res<Url>{
    let mut u=endpoint(a,"remote.php/dav/files/")?;
    {let mut s=u.path_segments_mut().map_err(|_|"Invalid WebDAV URL")?;s.pop_if_empty();s.push(&a.username);for p in parts {s.push(p);}}
    Ok(u)
}
#[tauri::command]
async fn upload_file(core:State<'_,Core>,id:String,token:String,name:String,data:String)->Res<Value>{
    room_path(&token)?;let name=safe_filename(&name)?;
    const LIMIT:usize=20*1024*1024;
    if data.len()>LIMIT.div_ceil(3)*4{return Err("Files must be at most 20 MiB".into());}
    let bytes=STANDARD.decode(data).map_err(|_|"Invalid file payload")?;
    if bytes.len()>LIMIT{return Err("Files must be at most 20 MiB".into());}
    let (a,pwd)=credentials(&core,&id)?;
    let folder=format!("TalkRS-{}",Uuid::new_v4());
    let mkcol=Method::from_bytes(b"MKCOL").map_err(|_|"Invalid method")?;
    let r=core.http.request(mkcol,dav_url(&a,&[&folder])?).basic_auth(&a.username,Some(&pwd)).timeout(Duration::from_secs(120)).send().await.map_err(|_|"Could not create attachment folder")?;
    if !r.status().is_success(){return Err(format!("Create attachment folder HTTP {}",r.status().as_u16()));}
    let path=format!("/{folder}/{name}");
    let r=core.http.put(dav_url(&a,&[&folder,&name])?).basic_auth(&a.username,Some(&pwd)).header("If-None-Match","*").header("Content-Type","application/octet-stream").timeout(Duration::from_secs(120)).body(bytes).send().await.map_err(|_|format!("Upload failed; inspect {folder} in Nextcloud Files"))?;
    if !r.status().is_success(){return Err(format!("Upload HTTP {}; inspect {folder} in Files",r.status().as_u16()));}
    request(&core,&a,&pwd,Method::POST,"ocs/v2.php/apps/files_sharing/api/v1/shares",&[],Some(serde_json::json!({"shareType":10,"shareWith":token,"path":path}))).await.map_err(|e|format!("File uploaded, but sharing failed ({e}). File is saved at {path}."))
}
#[tauri::command]
fn notify_unread(app:tauri::AppHandle,count:u32)->Res<()>{
    if count==0{return Ok(());}
    app.notification().builder().title("Talk Desktop RS").body(format!("{count} new unread messages")).show().map_err(|_|"Desktop notifications unavailable".into())
}

fn main(){
    tauri::Builder::default().plugin(tauri_plugin_notification::init()).setup(|app|{
      let directory=app.path().app_data_dir()?;
      let accounts=match fs::read(directory.join("accounts.json")){
        Ok(bytes)=>serde_json::from_slice(&bytes)?,
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Vec::new(),
        Err(e)=>return Err(Box::new(e)),
      };
      let http=Client::builder().redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30)).user_agent("TalkDesktopRS/0.2.0").build()?;
      app.manage(Core{http,accounts:Mutex::new(accounts),pending:Mutex::new(HashMap::new()),directory});Ok(())
    }).invoke_handler(tauri::generate_handler![accounts,add_account,begin_login,poll_login,cancel_login,remove_account,list_rooms,get_messages,send_message,open_call,chat_action,room_action,participants,create_room,add_participant,image_data,open_file,upload_file,notify_unread,server_capabilities])
      .run(tauri::generate_context!()).expect("Unable to start Talk Desktop RS");
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn custom_port_and_subdirectory(){assert_eq!(base("https://cloud.example:8443/nc").unwrap().join("ocs/v2.php").unwrap().as_str(),"https://cloud.example:8443/nc/ocs/v2.php");}
 #[test]fn reject_unsafe_url(){for u in ["http://example.com","https://user:pass@example.com","https://example.com/#x","https://example.com/?a=b"]{assert!(base(u).is_err());}}
 #[test]fn file_names(){assert!(safe_filename("中文.txt").is_ok());assert!(safe_filename("../file").is_err());assert!(safe_filename("evil\\file").is_err());}
 #[test]fn room_token_validation(){assert!(room_path("abc123").is_ok());assert!(room_path("../secret").is_err());}
}
