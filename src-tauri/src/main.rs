#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use reqwest::{Client, Method, StatusCode, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::HashMap, fs, path::PathBuf, sync::Mutex, time::{Duration, Instant}};
use tauri::{Manager, State};
mod desktop;
mod viewer;
mod startup;
mod features;
mod cache;
mod vault;
mod signaling;
mod message_tools;
mod calendar;
mod room_sync;
mod diagnostics;
use uuid::Uuid;
use base64::{Engine as _, engine::general_purpose::STANDARD};
use tauri_plugin_notification::NotificationExt;

const SERVICE: &str = "io.github.soliloquies.talkdesktoprs";
type Res<T> = Result<T, String>;
#[derive(Clone, Serialize, Deserialize)]
struct Account { id: String, server: String, username: String }
struct Pending { server: String, endpoint: Url, token: String, login: Url, started: Instant, launched: bool }
struct Core { http: Client, accounts: Mutex<Vec<Account>>, pending: Mutex<HashMap<String, Pending>>, directory: PathBuf, cache_lock:Mutex<()>, room_sync:room_sync::Rooms, history_slots:tokio::sync::Semaphore, vault:vault::Vault }


fn main_only(window:&tauri::WebviewWindow)->Res<()> {
    if window.label()!="main" {return Err("Command not available in web workspace".into());}
    local_only(window)
}
fn local_only(window:&tauri::WebviewWindow)->Res<()> {
    let url=window.url().map_err(|_|"Window unavailable")?;
    if (url.scheme()=="tauri" && url.host_str()==Some("localhost")) ||
       (url.scheme()=="http" && url.host_str()==Some("tauri.localhost")) {
        Ok(())
    }else{Err("Command not available from external websites".into())}
}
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
    Ok(request_with_cursor(core,a,pwd,method,path,query,body).await?.0)
}
async fn request_with_cursor(core:&Core,a:&Account,pwd:&str,method:Method,path:&str,query:&[(&str,&str)],body:Option<Value>)->Res<(Value,Option<u64>)>{
    let mut req=core.http.request(method,endpoint(a,path)?).basic_auth(&a.username,Some(pwd))
       .header("OCS-APIRequest","true").header("Accept","application/json").query(&[("format","json")]).query(query);
    if let Some(b)=body{req=req.json(&b);}
    let response=req.send().await.map_err(|_|"Network or TLS connection failed".to_string())?;
    let cursor=response.headers().get("X-Chat-Last-Given").and_then(|v|v.to_str().ok()).and_then(|v|v.parse::<u64>().ok());
    if response.status()==StatusCode::NOT_MODIFIED {return Ok((Value::Array(vec![]),cursor));}
    if !response.status().is_success(){return Err(format!("Nextcloud returned HTTP {}",response.status().as_u16()));}
    let json:Value=serde_json::from_slice(&bounded_body(response,16*1024*1024).await?).map_err(|_|"Invalid Nextcloud API response".to_string())?;
    let meta=&json["ocs"]["meta"];
    if meta["status"].as_str()==Some("failure"){return Err(format!("Nextcloud API error {}",meta["statuscode"]));}
    let data=json["ocs"].get("data").cloned().ok_or_else(||"Missing OCS data".to_string())?;Ok((data,cursor))
}
async fn save_account(core:&Core,server:&str,username:&str,password:&str)->Res<Account>{
    if username.trim().is_empty() || password.is_empty(){return Err("Empty account credentials".into());}
    let a=Account{id:Uuid::new_v4().to_string(),server:base(server)?.to_string(),username:username.to_string()};
    let rooms=request(core,&a,password,Method::GET,"ocs/v2.php/apps/spreed/api/v4/room",&[],None).await?;
    if !rooms.is_array(){return Err("Talk conversation API is unavailable".into());}
    let mut accounts=core.accounts.lock().map_err(|_|"State unavailable")?;
    if accounts.iter().any(|x|x.server==a.server && x.username==a.username){return Err("This account is already added; remove it first to reauthorize".into());}
    core.vault.store(&a.id,password)?;
    accounts.push(a.clone());
    if let Err(e)=persist(core,&accounts){accounts.pop();let _=core.vault.delete(&a.id);return Err(e);}
    Ok(a)
}
#[tauri::command]
fn accounts(window:tauri::WebviewWindow,core:State<'_,Core>)->Res<Vec<Account>>{
    main_only(&window)?;Ok(core.accounts.lock().map_err(|_|"State unavailable")?.clone())}
#[tauri::command]
async fn add_account(window:tauri::WebviewWindow,core:State<'_,Core>,server:String,username:String,password:String)->Res<Account>{
    main_only(&window)?;
    save_account(&core,&server,&username,&password).await
}
#[derive(Deserialize)]
struct Start { poll: Poll, login: String }
#[derive(Deserialize)]
struct Poll { token:String, endpoint:String }
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
struct LoginResult { server:String, login_name:String, app_password:String }
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
struct PreparedLogin { id:String, prepare_ms:u64 }
#[tauri::command]
async fn prepare_login(window:tauri::WebviewWindow,core:State<'_,Core>,server:String)->Res<PreparedLogin>{
    main_only(&window)?;
    let started=Instant::now();
    let origin=base(&server)?;
    let r=core.http.post(origin.join("index.php/login/v2").map_err(|_|"Invalid URL")?).timeout(Duration::from_secs(12)).send().await.map_err(|_|"Login request failed")?;
    if !r.status().is_success(){return Err(format!("Login HTTP {}",r.status().as_u16()));}
    let s:Start=serde_json::from_slice(&bounded_body(r,64*1024).await?).map_err(|_|"Invalid Login Flow response")?;
    let login=Url::parse(&s.login).map_err(|_|"Invalid login URL")?;
    let endpoint=Url::parse(&s.poll.endpoint).map_err(|_|"Invalid poll URL")?;
    if !same_origin(&origin,&login)||!same_origin(&origin,&endpoint){return Err("Server returned a different login origin; use an app password instead".into());}
    let id=Uuid::new_v4().to_string();
    let mut pending=core.pending.lock().map_err(|_|"State unavailable")?;
    pending.retain(|_,p|p.started.elapsed()<Duration::from_secs(if p.launched{600}else{120}));
    if pending.len()>=8{return Err("Too many pending login attempts; please wait".into());}
    pending.insert(id.clone(),Pending{server:origin.to_string(),endpoint,token:s.poll.token,login,started:Instant::now(),launched:false});
    Ok(PreparedLogin{id,prepare_ms:started.elapsed().as_millis() as u64})
}
#[tauri::command]
async fn launch_login(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<u64>{
    main_only(&window)?;
    let started=Instant::now();
    let login={
        let mut p=core.pending.lock().map_err(|_|"State unavailable")?;
        let e=p.get_mut(&id).ok_or("Login expired; please try again")?;
        if e.launched||e.started.elapsed()>=Duration::from_secs(120){return Err("Login expired or already launched".into());}
        e.launched=true;e.started=Instant::now();e.login.clone()
    };
    open::that_detached(login.as_str()).map_err(|_|"Could not open system browser")?;
    Ok(started.elapsed().as_millis() as u64)
}
#[tauri::command]
async fn poll_login(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<Option<Account>>{
    main_only(&window)?;
    let (server,endpoint,token)={
        let mut p=core.pending.lock().map_err(|_|"State unavailable")?;
        p.retain(|_,v|v.started.elapsed()<Duration::from_secs(600));
        let entry=p.get(&id).filter(|e|e.launched).ok_or("Login expired; please try again")?;
        (entry.server.clone(),entry.endpoint.clone(),entry.token.clone())
    };
    let r=core.http.post(endpoint).form(&[("token",token)]).send().await.map_err(|_|"Login polling failed")?;
    if r.status()==StatusCode::NOT_FOUND{return Ok(None);}
    if !r.status().is_success(){return Err(format!("Login polling HTTP {}",r.status().as_u16()));}
    let data:LoginResult=serde_json::from_slice(&bounded_body(r,64*1024).await?).map_err(|_|"Invalid login response")?;
    if base(&server)?!=base(&data.server)?{return Err("Login result server mismatch".into());}
    if core.pending.lock().map_err(|_|"State unavailable")?.remove(&id).is_none(){return Err("Login cancelled".into());}
    Ok(Some(save_account(&core,&server,&data.login_name,&data.app_password).await?))
}
#[tauri::command]
fn cancel_login(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<()>{
    main_only(&window)?;
    core.pending.lock().map_err(|_|"State unavailable")?.remove(&id);Ok(())
}
#[tauri::command]
fn remove_account(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<()>{
    main_only(&window)?;
    if let Some(w)=window.app_handle().get_webview_window(&format!("talk-{id}")) {w.close().map_err(|_|"Close the Talk workspace first")?;}
    viewer::close_account_viewers(window.app_handle(),&id);
    desktop::forget_account(window.app_handle(),&id);
    signaling::forget(window.app_handle(),&id);
    let mut a=core.accounts.lock().map_err(|_|"State unavailable")?;
    let mut next=a.clone();next.retain(|x|x.id!=id);
    core.vault.delete(&id)?;
    persist(&core,&next)?;*a=next;drop(a);core.room_sync.forget(&id);cache::purge(&core,&id)
}
fn room_path(token:&str)->Res<String>{
    if token.is_empty()||!token.chars().all(|c|c.is_ascii_alphanumeric()||c=='-'||c=='_'){return Err("Invalid conversation token".into());}
    Ok(format!("ocs/v2.php/apps/spreed/api/v1/chat/{token}"))
}
#[tauri::command]
async fn list_rooms(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,fresh:Option<bool>)->Res<Value>{
    main_only(&window)?;
    let result=room_sync::fetch(&core,&id,fresh.unwrap_or(true)).await?;
    cache::remember(&core,&id,None,&result,false);Ok(result)
}
#[tauri::command]
async fn get_messages(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,before:Option<u64>,mark_read:Option<bool>)->Res<Value>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;
    let offset=before.unwrap_or(0).to_string();
    let mut q=vec![("lookIntoFuture","0"),("limit","50"),("setReadMarker",if before.is_some()||!mark_read.unwrap_or(false){"0"}else{"1"})];
    if before.is_some(){q.push(("lastKnownMessageId",&offset));}
    let (mut result,header)=request_with_cursor(&core,&a,&pwd,Method::GET,&room_path(&token)?,&q,None).await?;
    let rows=result.as_array_mut().ok_or("Unexpected messages response")?;
    if let Some(b)=before{let nonempty=!rows.is_empty();rows.retain(|m|m["id"].as_u64().is_some_and(|id|id>0&&id<b));if nonempty&&rows.is_empty(){return Err("History cursor did not advance; retry".into());}}
    let next=features::older_cursor(rows,header,before);
    if before.is_none(){cache::remember(&core,&id,Some(&token),&result,false);}Ok(serde_json::json!({"items":result,"next":next}))
}
#[tauri::command]
async fn send_message(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message:String,reply_to:Option<u64>,reference_id:Option<String>,silent:Option<bool>)->Res<Value>{
    main_only(&window)?;
    if message.trim().is_empty()||message.len()>32000{return Err("Message is empty or too large".into());}
    let (a,pwd)=credentials(&core,&id)?;
    let mut body=serde_json::json!({"message":message}); if silent==Some(true){body["silent"]=Value::Bool(true);} if let Some(reply)=reply_to {body["replyTo"]=serde_json::json!(reply);}
    if let Some(r)=reference_id{if r.len()!=64||!r.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Invalid message reference".into());}body["referenceId"]=serde_json::json!(r);}
    request(&core,&a,&pwd,Method::POST,&room_path(&token)?,&[],Some(body)).await
}
// The real server Talk UI runs in a separate, unprivileged, per-account webview.
#[tauri::command]
async fn open_workspace(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:Option<String>)->Res<()>{
    main_only(&window)?;
    let a=account(&core,&id)?;
    let profile=Uuid::parse_str(&a.id).map_err(|_|"Invalid account identifier")?;
    let path=if let Some(t)=token {room_path(&t)?;format!("index.php/call/{t}")}else{"index.php/apps/spreed/".into()};
    let target=endpoint(&a,&path)?;
    let origin=base(&a.server)?;
    let label=format!("talk-{}",a.id);
    let app=window.app_handle();
    if let Some(existing)=app.get_webview_window(&label){
        // Do not navigate a live workspace away from an ongoing meeting.
        existing.show().map_err(|_|"Could not show Talk workspace")?;
        existing.set_focus().map_err(|_|"Could not focus Talk workspace")?;
        return Ok(());
    }
    let builder=tauri::WebviewWindowBuilder::new(app,&label,tauri::WebviewUrl::External(target))
      .title(format!("Talk workspace — {} ({})",a.username,origin.host_str().unwrap_or("")))
      .inner_size(1200.0,800.0).min_inner_size(760.0,480.0)
      .incognito(true)
      .on_navigation(move |u|same_origin(&origin,u))
      .on_new_window(|_,_|tauri::webview::NewWindowResponse::Deny);
    #[cfg(target_os="macos")]
    let builder=builder.data_store_identifier(*profile.as_bytes());
    #[cfg(target_os="windows")]
    let builder=builder.data_directory(core.directory.join("web-workspaces").join(profile.to_string()))
      .icon(desktop::windows_app_icon()).map_err(|_|"Could not set workspace icon")?;
    builder.build().map_err(|_|"Could not open workspace; use the system browser")?;
    Ok(())
}
fn credentials(core:&Core,id:&str)->Res<(Account,vault::Secret)>{
    // Never hold the account metadata lock during an OS prompt. A removal
    // serializes vault deletion with the lookup; revalidate before returning.
    let a=account(core,id)?;
    let pwd=core.vault.password(id)?;
    account(core,id)?;Ok((a,pwd))
}
fn room_v4(token:&str)->Res<String>{room_path(token)?;Ok(format!("ocs/v2.php/apps/spreed/api/v4/room/{token}"))}
#[tauri::command]
fn set_ui_theme(window:tauri::WebviewWindow, theme:String)->Res<()> {
    main_only(&window)?;
    let theme=match theme.as_str() {
        "light"=>Some(tauri::Theme::Light), "dark"=>Some(tauri::Theme::Dark),
        "system"=>None, _=>return Err("Invalid theme".into())
    };
    window.set_theme(theme).map_err(|_|"Native theme unavailable".into())
}
#[tauri::command]
async fn server_capabilities(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<Value>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::GET,"ocs/v2.php/cloud/capabilities",&[],None).await
}
fn valid_reaction(r:&str)->bool{
    !r.is_empty() && r.len()<=64 && !r.chars().any(|c|c.is_whitespace()||c.is_control())
}
#[tauri::command]
async fn chat_action(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message_id:u64,action:String,value:Option<String>)->Res<Value>{
    main_only(&window)?;
    if message_id==0{return Err("Invalid message ID".into());}
    let (a,pwd)=credentials(&core,&id)?;
    let path=format!("{}/{}",room_path(&token)?,message_id);
    let (method,path,body)=match action.as_str(){
       "edit"=>{let m=value.ok_or("Missing message")?;if m.trim().is_empty()||m.len()>32000{return Err("Invalid message length".into());}(Method::PUT,path,Some(serde_json::json!({"message":m})))},
       "delete"=>(Method::DELETE,path,None),
       "react"|"unreact"=>{let r=value.ok_or("Missing reaction")?;if !valid_reaction(&r){return Err("Unsupported reaction".into());}
         (if action=="react"{Method::POST}else{Method::DELETE},format!("ocs/v2.php/apps/spreed/api/v1/reaction/{token}/{message_id}"),Some(serde_json::json!({"reaction":r})))},
       _=>return Err("Unsupported message action".into())
    };
    let result=request(&core,&a,&pwd,method,&path,&[],body).await?;
    if action=="delete"{cache::forget_message(&core,&id,&token,message_id);}
    if action=="edit" && (result["id"].as_u64()==Some(message_id) ||
        (result["systemMessage"].as_str()==Some("message_edited") && result["parent"]["id"].as_u64()==Some(message_id))) {
        cache::remember(&core,&id,Some(&token),&serde_json::json!([result.clone()]),true);
    }
    Ok(result)
}
#[tauri::command]
async fn room_action(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,action:String,value:Option<String>)->Res<Value>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;let room=room_v4(&token)?;
    let (method,path,body)=match action.as_str(){
      "archive"=>(Method::POST,format!("{room}/archive"),None),
      "unarchive"=>(Method::DELETE,format!("{room}/archive"),None),
      "favorite"=>(Method::POST,format!("{room}/favorite"),None),
      "unfavorite"=>(Method::DELETE,format!("{room}/favorite"),None),
      "unread"=>(Method::DELETE,format!("{}/read",room_path(&token)?),None),
      "read"=>(Method::POST,format!("{}/read",room_path(&token)?),None),
      "notify"=>{let level=value.and_then(|v|v.parse::<u8>().ok()).filter(|v|*v<=3).ok_or("Invalid notification level")?;(Method::POST,format!("{room}/notify"),Some(serde_json::json!({"level":level})))},
      "rename"=>{let name=value.ok_or("Missing name")?;if name.trim().is_empty()||name.chars().count()>255{return Err("Invalid room name".into());}(Method::PUT,room,Some(serde_json::json!({"roomName":name})))},
      "description"=>{let description=value.unwrap_or_default();if description.chars().count()>2000{return Err("Description too long".into());}(Method::PUT,format!("{room}/description"),Some(serde_json::json!({"description":description})))},
      "public"=>(Method::POST,format!("{room}/public"),None),
      "private"=>(Method::DELETE,format!("{room}/public"),None),
      "read-only"|"lobby"=>{let state=value.and_then(|v|v.parse::<u8>().ok()).filter(|v|*v<=1).ok_or("Invalid state")?;let suffix=if action=="lobby"{"webinar/lobby"}else{"read-only"};(Method::PUT,format!("{room}/{suffix}"),Some(serde_json::json!({"state":state})))},
      "leave"=>(Method::DELETE,format!("{room}/participants/self"),None),
      _=>return Err("Unsupported conversation action".into())
    };
    request(&core,&a,&pwd,method,&path,&[],body).await
}
#[tauri::command]
async fn participants(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<Value>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;request(&core,&a,&pwd,Method::GET,&format!("{}/participants",room_v4(&token)?),&[("includeStatus","true")],None).await
}
#[tauri::command]
async fn create_room(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,kind:u8,name:String,invite:String)->Res<Value>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;
    let body=match kind {
      1 if !invite.trim().is_empty()=>serde_json::json!({"roomType":1,"invite":invite.trim()}),
      2|3 if !name.trim().is_empty()&&name.chars().count()<=255=>serde_json::json!({"roomType":kind,"roomName":name.trim()}),
      _=>return Err("Enter a username or group name".into())
    };
    request(&core,&a,&pwd,Method::POST,"ocs/v2.php/apps/spreed/api/v4/room",&[],Some(body)).await
}
#[tauri::command]
async fn add_participant(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,username:String)->Res<Value>{
    main_only(&window)?;
    if username.trim().is_empty(){return Err("Enter a Nextcloud user ID".into());}
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::POST,&format!("{}/participants",room_v4(&token)?),&[],Some(serde_json::json!({"newParticipant":username.trim(),"source":"users"}))).await
}
#[tauri::command]
async fn image_data(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,kind:String,token:Option<String>,file_id:Option<u64>)->Res<String>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;
    if kind=="profile"||kind=="user_avatar"{
        let username=if kind=="profile"{a.username.clone()}else{token.filter(|t|!t.is_empty()&&t.len()<=512&&!t.chars().any(char::is_control)).ok_or("Invalid avatar user")?};
        let mut url=endpoint(&a,"index.php/avatar/")?;
        {let mut seg=url.path_segments_mut().map_err(|_|"Invalid avatar URL")?;seg.pop_if_empty();seg.push(&username);seg.push("128");}
        let response=core.http.get(url).basic_auth(&a.username,Some(pwd.as_str())).send().await.map_err(|_|"Profile avatar unavailable")?;
        return raster_data(response,2*1024*1024).await;
    }
    let (path,q)=match kind.as_str(){
       "avatar"=>{let t=token.ok_or("Missing conversation")?;room_path(&t)?;(format!("ocs/v2.php/apps/spreed/api/v1/room/{t}/avatar"),vec![])},
       "preview"=>{let f=file_id.filter(|x|*x>0).ok_or("Invalid file ID")?;("index.php/core/preview".into(),vec![("fileId",f.to_string()),("x","640".into()),("y","400".into()),("a","true".into())])},
       _=>return Err("Unsupported image type".into())
    };
    let response=core.http.get(endpoint(&a,&path)?).basic_auth(&a.username,Some(pwd.as_str())).header("OCS-APIRequest","true").query(&q).send().await.map_err(|_|"Image unavailable")?;
    raster_data(response,2*1024*1024).await
}
async fn bounded_body(mut response:reqwest::Response,limit:usize)->Res<Vec<u8>>{
    if !response.status().is_success(){return Err(format!("HTTP {}",response.status().as_u16()));}
    if response.content_length().unwrap_or(0)>limit as u64{return Err("File exceeds viewer size limit; open it in Nextcloud".into());}
    let mut data=Vec::new();
    while let Some(chunk)=response.chunk().await.map_err(|_|"Transfer failed")?{
        if data.len()+chunk.len()>limit{return Err("File exceeds viewer size limit; open it in Nextcloud".into());}data.extend_from_slice(&chunk);
    }
    Ok(data)
}
fn raster_mime(data:&[u8])->Res<&'static str>{
    if data.starts_with(b"\x89PNG\r\n\x1a\n"){Ok("image/png")}
    else if data.starts_with(b"\xff\xd8\xff"){Ok("image/jpeg")}
    else if data.starts_with(b"GIF87a")||data.starts_with(b"GIF89a"){Ok("image/gif")}
    else if data.starts_with(b"RIFF")&&data.get(8..12)==Some(b"WEBP"){Ok("image/webp")}
    else{Err("Unsupported image encoding; open it in Nextcloud".into())}
}
async fn raster_data(response:reqwest::Response,limit:usize)->Res<String>{
    let data=bounded_body(response,limit).await?;
    let mime=raster_mime(&data)?;
    Ok(format!("data:{mime};base64,{}",STANDARD.encode(data)))
}
fn xml_escape(s:&str)->String{s.replace('&',"&amp;").replace('<',"&lt;").replace('>',"&gt;")}
fn dav_search_url(a:&Account,xml:&str,id:u64)->Res<Url>{
    let doc=roxmltree::Document::parse(xml).map_err(|_|"Invalid WebDAV search response")?;
    let root=dav_url(a,&[])?;
    let prefix=format!("{}/",root.path().trim_end_matches('/'));
    for entry in doc.descendants().filter(|n|n.has_tag_name(("DAV:","response"))){
        let valid=entry.children().filter(|n|n.has_tag_name(("DAV:","propstat"))).any(|stat|{
            let ok=stat.children().find(|n|n.has_tag_name(("DAV:","status"))).and_then(|n|n.text()).map(|t|t.split_whitespace().nth(1)==Some("200")).unwrap_or(false);
            ok&&stat.descendants().any(|n|n.has_tag_name(("http://owncloud.org/ns","fileid"))&&n.text().and_then(|v|v.parse::<u64>().ok())==Some(id))
        });
        if !valid{continue;}
        let Some(href)=entry.children().find(|n|n.has_tag_name(("DAV:","href"))).and_then(|n|n.text())else{continue};
        let Ok(u)=root.join(href)else{continue};
        if same_origin(&root,&u) && u.path().starts_with(&prefix) && u.path().len()>prefix.len() && u.query().is_none() && u.fragment().is_none() && !u.path().to_ascii_lowercase().contains("%2f") && !u.path().to_ascii_lowercase().contains("%5c"){return Ok(u);}
    }
    Err("Original not available through this account's WebDAV; open in Nextcloud".into())
}
#[tauri::command]
async fn original_image(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64)->Res<String>{
    main_only(&window)?;
    fetch_original(&core,&id,file_id).await
}
async fn fetch_original(core:&Core,id:&str,file_id:u64)->Res<String>{
    raster_data(fetch_file(core,id,file_id).await?,32*1024*1024).await
}
async fn fetch_file(core:&Core,id:&str,file_id:u64)->Res<reqwest::Response>{
    if file_id==0{return Err("Invalid file ID".into());}
    let (a,pwd)=credentials(core,id)?;
    let dav=endpoint(&a,"remote.php/dav/")?;
    let scope=dav_url(&a,&[])?;
    let scope=scope.path().strip_prefix(dav.path()).ok_or("Invalid WebDAV scope")?;
    let body=format!(r#"<d:searchrequest xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:basicsearch><d:select><d:prop><oc:fileid/></d:prop></d:select><d:from><d:scope><d:href>/{}</d:href><d:depth>infinity</d:depth></d:scope></d:from><d:where><d:eq><d:prop><oc:fileid/></d:prop><d:literal>{file_id}</d:literal></d:eq></d:where><d:orderby/></d:basicsearch></d:searchrequest>"#,xml_escape(scope));
    let response=core.http.request(Method::from_bytes(b"SEARCH").map_err(|_|"Invalid method")?,dav)
      .basic_auth(&a.username,Some(pwd.as_str())).header("Content-Type","application/xml").body(body).send().await.map_err(|_|"WebDAV lookup failed")?;
    let xml=String::from_utf8(bounded_body(response,1024*1024).await?).map_err(|_|"Invalid WebDAV response")?;
    let url=dav_search_url(&a,&xml,file_id)?;
    let response=core.http.get(url).basic_auth(&a.username,Some(pwd.as_str())).timeout(Duration::from_secs(120)).send().await.map_err(|_|"Original image download failed")?;
    Ok(response)
}
#[tauri::command]
async fn download_file(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64,name:String)->Res<String>{
    main_only(&window)?;let name=safe_filename(&name)?;
    let data=bounded_body(fetch_file(&core,&id,file_id).await?,64*1024*1024).await?;
    let dir=window.app_handle().path().download_dir().map_err(|_|"Downloads folder unavailable")?;
    fs::create_dir_all(&dir).map_err(|_|"Cannot create Downloads folder")?;
    let path=dir.join(format!("Talk-{}-{name}",Uuid::new_v4()));
    use std::io::Write;
    let mut output=fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(|_|"Cannot create download")?;
    if output.write_all(&data).is_err(){drop(output);let _=fs::remove_file(&path);return Err("Cannot write download".into());}
    Ok(path.to_string_lossy().into_owned())
}
#[tauri::command]
async fn audio_file(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64)->Res<String>{
    main_only(&window)?;
    let data=bounded_body(fetch_file(&core,&id,file_id).await?,20*1024*1024).await?;
    let mime=if data.starts_with(b"OggS"){"audio/ogg"}else if data.starts_with(b"\x1a\x45\xdf\xa3"){"audio/webm"}else if data.get(4..8)==Some(b"ftyp"){"audio/mp4"}else if data.starts_with(b"ID3"){"audio/mpeg"}else if data.starts_with(b"RIFF")&&data.get(8..12)==Some(b"WAVE"){"audio/wav"}else{return Err("Unsupported audio encoding".into());};
    Ok(format!("data:{mime};base64,{}",STANDARD.encode(data)))
}
#[tauri::command]
async fn video_file(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64)->Res<String>{
    main_only(&window)?;
    let data=bounded_body(fetch_file(&core,&id,file_id).await?,20*1024*1024).await?;
    let mime=if data.starts_with(b"\x1a\x45\xdf\xa3"){"video/webm"}else if data.get(4..8)==Some(b"ftyp"){if data.get(8..12)==Some(b"qt  "){"video/quicktime"}else{"video/mp4"}}else{return Err("Unsupported video encoding; download the original to play it.".into());};
    Ok(format!("data:{mime};base64,{}",STANDARD.encode(data)))
}
#[tauri::command]
fn open_message_link(window:tauri::WebviewWindow,url:String)->Res<()>{
    main_only(&window)?;
    if url.len()>8192{return Err("Link too long".into());}
    let u=Url::parse(&url).map_err(|_|"Invalid link")?;
    if !matches!(u.scheme(),"http"|"https")||u.host_str().is_none()||!u.username().is_empty()||u.password().is_some(){return Err("Unsupported link".into());}
    open::that_detached(u.as_str()).map_err(|_|"Could not open system browser".into())
}
#[tauri::command]
fn open_file(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64)->Res<()>{
    main_only(&window)?;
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
// Use the local account's Talk capability, not a room-controlled URL/path.
fn attachment_directory(capabilities:&Value)->Res<Vec<String>>{
    let settings=&capabilities["capabilities"]["spreed"]["config"]["attachments"];
    if settings["allowed"].as_bool()==Some(false){return Err("Talk attachments are disabled for this account".into());}
    let raw=match settings.get("folder"){
        None|Some(Value::Null)=>"/Talk",
        Some(value)=>value.as_str().ok_or("Invalid Talk attachment folder")?,
    };
    if raw.is_empty()||raw.len()>1024{return Err("Invalid Talk attachment folder".into());}
    if raw=="/"{return Ok(vec![]);}
    let path=raw.strip_prefix('/').unwrap_or(raw);
    let path=path.strip_suffix('/').unwrap_or(path);
    if path.is_empty(){return Err("Invalid Talk attachment folder".into());}
    let parts=path.split('/').map(safe_filename).collect::<Res<Vec<_>>>()?;
    if parts.len()>32{return Err("Talk attachment folder is too deep".into());}
    Ok(parts)
}
fn attachment_collision_name(name:&str,nonce:Uuid)->String{
    let (stem,ext)=match name.rsplit_once('.'){
        Some((stem,ext)) if !stem.is_empty()&&!ext.is_empty()&&ext.chars().count()<=20&&ext.len()<=32=>(stem,format!(".{ext}")),
        _=>(name,String::new()),
    };
    let suffix=format!("-{}{ext}",nonce.simple());
    let max_chars=180-suffix.chars().count();
    let max_bytes=255-suffix.len();
    let mut prefix=String::new();
    for ch in stem.chars().take(max_chars){
        if prefix.len()+ch.len_utf8()>max_bytes{break;}
        prefix.push(ch);
    }
    format!("{prefix}{suffix}")
}
fn attachment_share_path(folder:&[String],name:&str)->String{
    let mut path=folder.to_vec();path.push(name.to_owned());
    format!("/{}",path.join("/"))
}
// Only called when PUT reported a missing parent. MKCOL 405 means that a
// component may already exist; the subsequent conditional PUT still validates it.
async fn ensure_attachment_directory(core:&Core,a:&Account,pwd:&str,folder:&[String])->Res<()>{
    let mkcol=Method::from_bytes(b"MKCOL").map_err(|_|"Invalid method")?;
    let parts:Vec<&str>=folder.iter().map(String::as_str).collect();
    for end in 1..=parts.len(){
        let r=core.http.request(mkcol.clone(),dav_url(a,&parts[..end])?).basic_auth(&a.username,Some(pwd))
          .timeout(Duration::from_secs(120)).send().await.map_err(|_|"Could not create Talk attachment folder")?;
        if !r.status().is_success()&&r.status()!=StatusCode::METHOD_NOT_ALLOWED{
            return Err(format!("Create Talk attachment folder HTTP {}",r.status().as_u16()));
        }
    }
    Ok(())
}
#[tauri::command]
async fn upload_file(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,name:String,data:String,voice:Option<bool>)->Res<Value>{
    main_only(&window)?;
    room_path(&token)?;let name=safe_filename(&name)?;
    const LIMIT:usize=20*1024*1024;
    if data.len()>LIMIT.div_ceil(3)*4{return Err("Files must be at most 20 MiB".into());}
    let bytes=STANDARD.decode(data).map_err(|_|"Invalid file payload")?;
    if bytes.len()>LIMIT{return Err("Files must be at most 20 MiB".into());}
    let (a,pwd)=credentials(&core,&id)?;
    let capabilities=request(&core,&a,&pwd,Method::GET,"ocs/v2.php/cloud/capabilities",&[],None).await?;
    let folder=attachment_directory(&capabilities)?;
    let mut candidate=name.clone();
    let mut folder_checked=false;
    let mut conflicts=0;
    let path=loop{
        let mut parts:Vec<&str>=folder.iter().map(String::as_str).collect();parts.push(&candidate);
        let path=attachment_share_path(&folder,&candidate);
        // Conditional PUT protects existing attachments, including concurrent uploads.
        let r=core.http.put(dav_url(&a,&parts)?).basic_auth(&a.username,Some(pwd.as_str()))
            .header("If-None-Match","*").header("Content-Type","application/octet-stream")
            .timeout(Duration::from_secs(120)).body(bytes.clone()).send().await
            .map_err(|_|format!("Upload status unknown; inspect {path} in Nextcloud Files before retrying"))?;
        let status=r.status();
        if status.is_success(){break path;}
        if status==StatusCode::PRECONDITION_FAILED&&conflicts<3{
            conflicts+=1;candidate=attachment_collision_name(&name,Uuid::new_v4());continue;
        }
        if (status==StatusCode::CONFLICT||status==StatusCode::NOT_FOUND)&&!folder_checked&&!folder.is_empty(){
            folder_checked=true;ensure_attachment_directory(&core,&a,pwd.as_str(),&folder).await?;continue;
        }
        return Err(format!("Upload HTTP {}; inspect {path} in Files",status.as_u16()));
    };
    let mut share=serde_json::json!({"shareType":10,"shareWith":token,"path":path});
    if voice.unwrap_or(false){share["talkMetaData"]=Value::String("{\"messageType\":\"voice-message\"}".into());}
    request(&core,&a,&pwd,Method::POST,"ocs/v2.php/apps/files_sharing/api/v1/shares",&[],Some(share)).await.map_err(|e|format!("File uploaded, but sharing failed ({e}). File is saved at {path}."))
}
#[tauri::command]
fn app_version(window:tauri::WebviewWindow)->Res<&'static str>{
    main_only(&window)?;
    Ok(env!("CARGO_PKG_VERSION"))
}
#[tauri::command]
fn quit_talk(window:tauri::WebviewWindow)->Res<()>{
    main_only(&window)?;
    window.app_handle().state::<Core>().vault.shutdown();
    window.app_handle().exit(0);
    Ok(())
}
// Keep the native frame: DWM owns rounded corners, snap, resize and maximize.
// Windows 10 does not implement this preference; failure is intentionally non-fatal.
#[cfg(target_os="windows")]
fn prefer_rounded_main_window(app: &tauri::AppHandle) {
    use std::ffi::c_void;
    #[link(name="dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(hwnd: *mut c_void, attribute: u32, value: *const c_void, size: u32) -> i32;
    }
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(hwnd) = window.hwnd() {
            let preference = DWMWCP_ROUND;
            // SAFETY: valid HWND from Tauri and a live u32 of the documented size.
            unsafe {
                let _ = DwmSetWindowAttribute(hwnd.0 as *mut c_void, DWMWA_WINDOW_CORNER_PREFERENCE,
                    (&preference as *const u32).cast(), std::mem::size_of::<u32>() as u32);
            }
        }
    }
}
fn main(){
    startup::record("process-start");
    // Release Windows binaries have no console; never log panic payloads (may contain private data).
    std::panic::set_hook(Box::new(|_| startup::panic_hook()));
    let builder=tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app,_,_|desktop::second_instance(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent,None))
        .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app,_,event|desktop::shortcut_event(app,event.state())).build())
        .plugin(tauri_plugin_notification::init());
    let result=builder.on_window_event(desktop::window_event).setup(|app|{
      startup::record("setup-start");
      #[cfg(target_os="windows")]
      {
        // Config/PE icons alone do not guarantee the live HWND taskbar icon.
        let window=app.get_webview_window("main").ok_or_else(||std::io::Error::new(std::io::ErrorKind::NotFound,"Main window unavailable"))?;
        window.set_icon(desktop::windows_app_icon())?;
        prefer_rounded_main_window(app.handle());
        startup::record("windows-window-icon-set");
      }
      let directory=app.path().app_data_dir()?;
      startup::record("account-load");
      let accounts=match fs::read(directory.join("accounts.json")){
        Ok(bytes)=>serde_json::from_slice(&bytes).map_err(|_|std::io::Error::new(std::io::ErrorKind::InvalidData,"Account metadata is invalid; original file was not changed"))?,
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Vec::new(),
        Err(e)=>return Err(Box::new(e)),
      };
      startup::record("http-init");
      let http=Client::builder().redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30)).user_agent(concat!("TalkDesktopRS/",env!("CARGO_PKG_VERSION"))).build()?;
      app.manage(Core{http,accounts:Mutex::new(accounts),pending:Mutex::new(HashMap::new()),directory:directory.clone(),cache_lock:Mutex::new(()),room_sync:room_sync::Rooms::default(),history_slots:tokio::sync::Semaphore::new(2),vault:vault::Vault::default()});
      signaling::init(app.handle());
      viewer::init(app.handle());
      startup::record("desktop-init");
      desktop::init_integration(app.handle());
      desktop::init(app.handle(),&directory);
      startup::record("setup-complete");
      Ok(())
    }).invoke_handler(tauri::generate_handler![calendar::calendar_list,calendar::calendar_events,calendar::calendar_save,message_tools::message_reminder,message_tools::reaction_details,features::thread_messages,features::thread_list,features::thread_send,features::attendee_permissions,signaling::select_signal_room,signaling::set_typing,cache::cached_rooms,cache::cached_messages,cache::clear_cache,features::create_poll,features::poll_action,features::mention_candidates,features::map_preview,features::shared_items,features::shared_page,features::history_search,features::indexed_history_search,features::message_context,features::messages_since,features::member_action,startup::ui_ready,diagnostics::connectivity_probe,set_ui_theme,app_version,quit_talk,accounts,add_account,prepare_login,launch_login,poll_login,cancel_login,remove_account,list_rooms,get_messages,send_message,chat_action,room_action,participants,create_room,add_participant,image_data,open_message_link,open_file,download_file,audio_file,video_file,upload_file,desktop::desktop_integration,desktop::set_autostart,desktop::take_navigation,desktop::reading_room,desktop::test_notification,server_capabilities,open_workspace,original_image,viewer::open_image_window,viewer::viewer_info,viewer::viewer_image,viewer::viewer_file,viewer::viewer_close,desktop::desktop_state,desktop::desktop_settings,desktop::dismiss_call])
       .build(tauri::generate_context!());
    if let Ok(app)=result{app.run(|_handle,_event|{
        #[cfg(target_os="macos")]
        if matches!(_event,tauri::RunEvent::Reopen{..}){desktop::restore(_handle);}
    });}else{
        startup::record("startup-failed");
        startup::show_fatal();
        std::process::exit(1);
    }
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn original_href_is_account_scoped(){
  let a=Account{id:"a".into(),server:"https://cloud.example:8443/nc/".into(),username:"alice".into()};
  let xml=|href:&str|format!(r#"<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:response><d:href>{href}</d:href><d:propstat><d:prop><oc:fileid>123</oc:fileid></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>"#);
  assert!(dav_search_url(&a,&xml("/nc/remote.php/dav/files/alice/photo%20one.png"),123).is_ok());
  for href in ["https://evil.example/nc/remote.php/dav/files/alice/a.png","/nc/remote.php/dav/files/bob/a.png","/nc/remote.php/dav/files/alice/../bob/a.png","/nc/remote.php/dav/files/alice/a%2Fb.png"]{assert!(dav_search_url(&a,&xml(href),123).is_err());}
  assert!(dav_search_url(&a,&xml("/nc/remote.php/dav/files/alice/photo.png"),456).is_err());
 }
 #[test]fn raster_signature(){assert_eq!(raster_mime(b"\x89PNG\r\n\x1a\n").unwrap(),"image/png");assert!(raster_mime(b"<svg/>").is_err());}
 #[test]fn custom_port_and_subdirectory(){assert_eq!(base("https://cloud.example:8443/nc").unwrap().join("ocs/v2.php").unwrap().as_str(),"https://cloud.example:8443/nc/ocs/v2.php");}
 #[test]fn reject_unsafe_url(){for u in ["http://example.com","https://user:pass@example.com","https://example.com/#x","https://example.com/?a=b"]{assert!(base(u).is_err());}}
 #[test]fn file_names(){assert!(safe_filename("中文.txt").is_ok());assert!(safe_filename("../file").is_err());assert!(safe_filename("evil\\file").is_err());}
 #[test]fn talk_attachment_directory_settings(){
  let caps=|folder:Value,allowed:bool|serde_json::json!({"capabilities":{"spreed":{"config":{"attachments":{"folder":folder,"allowed":allowed}}}}});
  assert_eq!(attachment_directory(&serde_json::json!({})).unwrap(),vec!["Talk".to_string()]);
  assert_eq!(attachment_directory(&caps(serde_json::json!("/Talk"),true)).unwrap(),vec!["Talk".to_string()]);
  assert_eq!(attachment_directory(&caps(serde_json::json!("/Chats/共享 附件/"),true)).unwrap(),vec!["Chats".to_string(),"共享 附件".to_string()]);
  assert_eq!(attachment_directory(&caps(serde_json::json!("/"),true)).unwrap(),Vec::<String>::new());
  for folder in ["","//Talk","/Talk//photos","/Talk/../Other","/Talk/./photos","https://other.example/a","/Talk\\Other"]{
   assert!(attachment_directory(&caps(serde_json::json!(folder),true)).is_err(),"{folder}");
  }
  assert!(attachment_directory(&caps(serde_json::json!("/Talk"),false)).is_err());
  assert!(attachment_directory(&caps(serde_json::json!(1),true)).is_err());
 }
 #[test]fn attachment_name_collision_and_path(){
  let nonce=Uuid::parse_str("123e4567-e89b-12d3-a456-426614174000").unwrap();
  assert_eq!(attachment_collision_name("photo.jpg",nonce),"photo-123e4567e89b12d3a456426614174000.jpg");
  let original=format!("{}.png","图".repeat(175));
  let name=attachment_collision_name(&original,nonce);
  assert!(name.ends_with(".png")&&name.len()<=255&&safe_filename(&name).is_ok());
  let folder=vec!["Talk".to_string()];
  assert_eq!(attachment_share_path(&folder,"photo.jpg"),"/Talk/photo.jpg");
  assert_eq!(attachment_share_path(&[],"photo.jpg"),"/photo.jpg");
  let a=Account{id:"a".into(),server:"https://cloud.example:8443/nc/".into(),username:"alice".into()};
  assert_eq!(dav_url(&a,&["Talk","photo #1.jpg"]).unwrap().as_str(),"https://cloud.example:8443/nc/remote.php/dav/files/alice/Talk/photo%20%231.jpg");
 }
 #[test]fn room_token_validation(){assert!(room_path("abc123").is_ok());assert!(room_path("../secret").is_err());}
}
