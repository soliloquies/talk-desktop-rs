#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use reqwest::{Client, Method, StatusCode, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::HashMap, fs, path::PathBuf, sync::Mutex, time::{Duration, Instant}};
use tauri::{Manager, State};
use uuid::Uuid;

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
async fn get_messages(core:State<'_,Core>,id:String,token:String,before:Option<u64>)->Res<Value>{
    let a=account(&core,&id)?;let pwd=key(&id)?.get_password().map_err(|_|"Credential unavailable")?;
    let offset=before.unwrap_or(0).to_string();
    let mut q=vec![("lookIntoFuture","0"),("limit","50"),("setReadMarker",if before.is_some(){"0"}else{"1"})];
    if before.is_some(){q.push(("lastKnownMessageId",&offset));}
    request(&core,&a,&pwd,Method::GET,&room_path(&token)?,&q,None).await
}
#[tauri::command]
async fn send_message(core:State<'_,Core>,id:String,token:String,message:String)->Res<Value>{
    if message.trim().is_empty()||message.len()>32000{return Err("Message is empty or too large".into());}
    let a=account(&core,&id)?;let pwd=key(&id)?.get_password().map_err(|_|"Credential unavailable")?;
    request(&core,&a,&pwd,Method::POST,&room_path(&token)?,&[],Some(serde_json::json!({"message":message}))).await
}
#[tauri::command]
fn open_call(core:State<'_,Core>,id:String,token:String)->Res<()>{
    room_path(&token)?;let a=account(&core,&id)?;
    open::that(endpoint(&a,&format!("call/{token}"))?.as_str()).map_err(|_|"Could not open browser".into())
}
fn main(){
    tauri::Builder::default().setup(|app|{
      let directory=app.path().app_data_dir()?;
      let accounts=match fs::read(directory.join("accounts.json")){
        Ok(bytes)=>serde_json::from_slice(&bytes)?,
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Vec::new(),
        Err(e)=>return Err(Box::new(e)),
      };
      let http=Client::builder().redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30)).user_agent("TalkDesktopRS/0.1.0").build()?;
      app.manage(Core{http,accounts:Mutex::new(accounts),pending:Mutex::new(HashMap::new()),directory});Ok(())
    }).invoke_handler(tauri::generate_handler![accounts,add_account,begin_login,poll_login,cancel_login,remove_account,list_rooms,get_messages,send_message,open_call])
      .run(tauri::generate_context!()).expect("Unable to start Talk Desktop RS");
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn custom_port_and_subdirectory(){assert_eq!(base("https://cloud.example:8443/nc").unwrap().join("ocs/v2.php").unwrap().as_str(),"https://cloud.example:8443/nc/ocs/v2.php");}
 #[test]fn reject_unsafe_url(){for u in ["http://example.com","https://user:pass@example.com","https://example.com/#x","https://example.com/?a=b"]{assert!(base(u).is_err());}}
 #[test]fn room_token_validation(){assert!(room_path("abc123").is_ok());assert!(room_path("../secret").is_err());}
}
