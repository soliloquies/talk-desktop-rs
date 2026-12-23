// Experimental native chat signaling only: never joins a media call or force-replaces another session.
use super::*;
use futures_util::{SinkExt,StreamExt};
use serde_json::json;
use tauri::Emitter;
use tokio::{sync::watch,time::{sleep,timeout}};
use tokio_tungstenite::{connect_async,MaybeTlsStream,WebSocketStream,tungstenite::Message};
type Socket=WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;
#[derive(Clone,Debug,PartialEq,Eq)]
struct Target { id:String,token:String,g:u64 }
pub struct SignalState { target:watch::Sender<Option<Target>>, typing:Mutex<Option<(u64,Instant)>>,generation:Mutex<u64> }
fn stopped(t:&watch::Receiver<Option<Target>>,target:&Target)->bool{t.borrow().as_ref()!=Some(target)}
fn emit(app:&tauri::AppHandle,t:&Target,event:Value){
 let mut data=event;data["id"]=json!(t.id);data["token"]=json!(t.token);data["g"]=json!(t.g);
 let _=app.emit_to("main","talk-signal",data);
}
pub fn init(app:&tauri::AppHandle){
 let (tx,mut rx)=watch::channel(None);
 app.manage(SignalState{target:tx,typing:Mutex::new(None),generation:Mutex::new(0)});
 let app=app.clone();
 tauri::async_runtime::spawn(async move{
  loop{
   let target=rx.borrow_and_update().clone();
   if let Some(t)=target {
    sleep(Duration::from_millis(250)).await;if stopped(&rx,&t){continue;}
    emit(&app,&t,json!({"status":"connecting"}));
    let result=run(&app,&mut rx,&t).await;
    if !stopped(&rx,&t){emit(&app,&t,json!({"status":"unavailable"}));if result.is_err(){tokio::select!{_ = sleep(Duration::from_secs(30))=>{},_ = rx.changed()=>{}}}else{let _=rx.changed().await;}}
   }else if rx.changed().await.is_err(){break;}
  }
 });
}
#[tauri::command]
pub fn select_signal_room(window:tauri::WebviewWindow,core:State<'_,Core>,state:State<'_,SignalState>,id:Option<String>,token:Option<String>,g:u64)->Res<()>{
 main_only(&window)?;
 let t=match(id,token){(Some(id),Some(token))=>{account(&core,&id)?;room_path(&token)?;Some(Target{id,token,g})},(None,None)=>None,_=>return Err("Invalid signaling room".into())};
 let mut gen=state.generation.lock().map_err(|_|"Signaling unavailable")?;if g<*gen{return Ok(());}*gen=g;
 *state.typing.lock().map_err(|_|"Signaling unavailable")?=None;state.target.send_replace(t);Ok(())
}
pub fn forget(app:&tauri::AppHandle,id:&str){let state=app.state::<SignalState>();let matches=state.target.borrow().as_ref().is_some_and(|t|t.id==id);if matches{state.target.send_replace(None);}}
#[tauri::command]
pub fn set_typing(window:tauri::WebviewWindow,state:State<'_,SignalState>,g:u64,typing:bool)->Res<()>{
 main_only(&window)?;
 if state.target.borrow().as_ref().is_some_and(|t|t.g==g){*state.typing.lock().map_err(|_|"Signaling unavailable")?=if typing{Some((g,Instant::now()))}else{None};}Ok(())
}
fn ws_url(s:&str)->Res<Url>{
 let mut u=Url::parse(s).map_err(|_|"Invalid HPB URL")?;
 if u.scheme()=="https"{u.set_scheme("wss").map_err(|_|"Invalid HPB scheme")?;}
 if u.scheme()!="wss"||u.host_str().is_none()||!u.username().is_empty()||u.password().is_some()||u.query().is_some()||u.fragment().is_some(){return Err("Secure HPB URL required".into());}
 let p=u.path().trim_end_matches('/').to_string();if !p.ends_with("/spreed"){u.set_path(&format!("{p}/spreed"));}else{u.set_path(&p);}Ok(u)
}
async fn send(ws:&mut Socket,v:Value)->Res<()>{
 timeout(Duration::from_secs(4),ws.send(Message::Text(v.to_string().into()))).await.map_err(|_|"Signaling timeout")?.map_err(|_|"Signaling send failed".into())
}
async fn next_json(ws:&mut Socket)->Res<Value>{
 loop{match ws.next().await{Some(Ok(Message::Text(s))) if s.len()<=1024*1024=>{if let Ok(v)=serde_json::from_str(&s){return Ok(v);}},Some(Ok(Message::Ping(_)))=>{ws.flush().await.map_err(|_|"Signaling ping failed")?;},Some(Ok(Message::Close(_)))|None|Some(Err(_))=>return Err("Signaling closed".into()),_=>{}}}
}
async fn wait_reply(ws:&mut Socket,id:&str,kind:&str)->Res<Value>{
 timeout(Duration::from_secs(8),async{loop{let v=next_json(ws).await?;if v["id"].as_str()==Some(id){if v["type"].as_str()==Some(kind){return Ok(v);}return Err("Signaling request refused".into());}}}).await.map_err(|_|"Signaling reply timeout")?
}
async fn typing_to(ws:&mut Socket,sid:&str,on:bool)->Res<()>{
 send(ws,json!({"type":"message","message":{"recipient":{"type":"session","sessionid":sid},"data":{"to":sid,"type":if on{"startedTyping"}else{"stoppedTyping"}}}})).await
}
async fn hello(a:&Account,settings:&Value)->Res<(Socket,String)>{
 let url=ws_url(settings["server"].as_str().ok_or("No external signaling server")?)?;
 let (version,params)=if settings["helloAuthParams"]["2.0"]["token"].is_string(){("2.0",settings["helloAuthParams"]["2.0"].clone())}else if settings["helloAuthParams"]["1.0"].is_object(){("1.0",settings["helloAuthParams"]["1.0"].clone())}else if settings["ticket"].is_string()&&settings["userId"].is_string(){("1.0",json!({"userid":settings["userId"],"ticket":settings["ticket"]}))}else{return Err("No supported signaling authentication".into());};
 let backend=endpoint(a,"ocs/v2.php/apps/spreed/api/v3/signaling/backend")?;
 let (mut ws,_)=timeout(Duration::from_secs(8),connect_async(url.as_str())).await.map_err(|_|"HPB connection timeout")?.map_err(|_|"HPB connection failed")?;
 send(&mut ws,json!({"id":"hello","type":"hello","hello":{"version":version,"auth":{"url":backend.as_str(),"params":params}}})).await?;
 let hello=wait_reply(&mut ws,"hello","hello").await?;
 let own=hello["hello"]["sessionid"].as_str().filter(|s|!s.is_empty()).ok_or("Missing signaling session")?.to_string();
 Ok((ws,own))
 
}
pub(super) async fn probe(a:&Account,settings:&Value)->Res<()>{
 let (mut ws,_)=hello(a,settings).await?;
 let _=send(&mut ws,json!({"type":"bye"})).await;
 let _=timeout(Duration::from_secs(1),ws.close(None)).await;
 Ok(())
}
async fn run(app:&tauri::AppHandle,rx:&mut watch::Receiver<Option<Target>>,t:&Target)->Res<()>{
 let core=app.state::<Core>();let (a,pwd)=credentials(&core,&t.id)?;
 let caps=request(&core,&a,&pwd,Method::GET,"ocs/v2.php/cloud/capabilities",&[],None).await?;
 let config=&caps["capabilities"]["spreed"]["config"]["chat"];
 let public=config["typing-privacy"].as_i64()==Some(0);
 let settings=request(&core,&a,&pwd,Method::GET,"ocs/v2.php/apps/spreed/api/v3/signaling/settings",&[("token",&t.token)],None).await?;
 if stopped(rx,t){return Ok(());}
 let (mut ws,own)=hello(&a,&settings).await?;
 if stopped(rx,t){let _=send(&mut ws,json!({"type":"bye"})).await;return Ok(());}
 let joined=request(&core,&a,&pwd,Method::POST,&format!("{}/participants/active",room_v4(&t.token)?),&[],Some(json!({"force":false}))).await?;
 if caps["capabilities"]["spreed"]["features"].as_array().is_some_and(|f|f.iter().any(|x|x=="session-state")){let _=request(&core,&a,&pwd,Method::PUT,&format!("{}/participants/state",room_v4(&t.token)?),&[],Some(json!({"state":0}))).await;}
 let room_session=joined["sessionId"].as_str().filter(|s|!s.is_empty()&&*s!="0").ok_or("No room session")?;
 send(&mut ws,json!({"id":"room","type":"room","room":{"roomid":t.token,"sessionid":room_session}})).await?;
 // Room join events may arrive before the acknowledgement; process them in the main loop.
 let mut members:HashMap<String,String>=HashMap::new();let mut ready=false;let mut was_typing=false;let mut last_refresh=Instant::now()-Duration::from_secs(1);
 let deadline=Instant::now()+Duration::from_secs(8);
 let result=loop{
  if stopped(rx,t){break Ok(());}
  if !ready&&Instant::now()>deadline{break Err("Room join timeout".into());}
  tokio::select!{
   _=rx.changed()=>{},
   _=sleep(Duration::from_millis(250))=>{
    if !ready{continue;}
    let on=public&&app.state::<SignalState>().typing.lock().ok().and_then(|v|*v).is_some_and(|(g,at)|g==t.g&&at.elapsed()<Duration::from_secs(5));
    if on!=was_typing{was_typing=on;for sid in members.keys(){if let Err(e)=typing_to(&mut ws,sid,on).await{let _=e;break;}}}
   },
   incoming=next_json(&mut ws)=>{
    let v=match incoming{Ok(v)=>v,Err(e)=>break Err(e)};
    if v["type"]=="error"&&v["id"]=="room"{break Err("Room signaling refused".into());}
    if v["type"]=="room"&&v["room"]["roomid"].as_str()==Some(t.token.as_str()){ready=true;emit(app,t,json!({"status":"connected"}));}
    if v["type"]=="bye"{break Err("Signaling session ended".into());}
    let e=&v["event"];
    if e["target"]=="room"&&e["type"]=="join"{if let Some(rows)=e["join"].as_array(){for row in rows.iter().take(500){if let Some(sid)=row["sessionid"].as_str(){if sid!=own&&row["userid"].as_str()!=Some(a.username.as_str())&&sid.len()<=1024&&members.len()<500{let name=row["user"]["displayname"].as_str().or(row["userid"].as_str()).unwrap_or("Participant");members.insert(sid.to_string(),name.chars().take(128).collect());if was_typing{let _=typing_to(&mut ws,sid,true).await;}}}}}}
    if e["target"]=="room"&&e["type"]=="leave"{if let Some(rows)=e["leave"].as_array(){for sid in rows.iter().filter_map(Value::as_str){if let Some(name)=members.remove(sid){emit(app,t,json!({"typing":false,"name":name,"peer":sid}));}}}}
    if !ready{continue;}
    if e["target"]=="room"&&e["type"]=="message"&&e["message"]["data"]["type"]=="chat"&&last_refresh.elapsed()>=Duration::from_millis(300){last_refresh=Instant::now();emit(app,t,json!({"refresh":true}));}
    let m=&v["message"];
    if v["type"]=="message"{if let Some(sid)=m["sender"]["sessionid"].as_str(){if let Some(name)=members.get(sid){if let Some(kind)=m["data"]["type"].as_str(){if matches!(kind,"startedTyping"|"stoppedTyping"){emit(app,t,json!({"typing":kind=="startedTyping","name":name,"peer":sid}));}}}}}
   }
  }
 };
 // Explicit bye; do not DELETE a possibly shared Nextcloud session or force another client out.
 let _=send(&mut ws,json!({"type":"bye"})).await;let _=timeout(Duration::from_secs(1),ws.close(None)).await;result
}
#[cfg(test)]
mod tests{use super::*;#[test]fn secure_endpoint(){assert_eq!(ws_url("https://hpb.example:8443/path/").unwrap().as_str(),"wss://hpb.example:8443/path/spreed");assert!(ws_url("ws://example.test").is_err());assert!(ws_url("wss://u:p@example.test").is_err());}}

