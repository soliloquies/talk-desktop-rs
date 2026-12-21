// Native process owns background call discovery, independent of hidden webview timers.
use super::*;
use tauri::{menu::{Menu,MenuItem},tray::{TrayIconBuilder,TrayIconEvent,MouseButton,MouseButtonState}};
use std::collections::HashSet;
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
struct Settings { calls_enabled:bool,tray_enabled:bool }
impl Default for Settings{fn default()->Self{Self{calls_enabled:true,tray_enabled:true}}}
#[derive(Clone,Serialize)]
struct Call { id:String,token:String,name:String,user:String }
#[derive(Default)]
struct Calls { baseline:HashMap<String,HashMap<String,i64>>,alerts:HashMap<(String,String),Call> }
struct Desktop { settings:Mutex<Settings>,calls:Mutex<Calls>,file:PathBuf,tray_available:bool }
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Snapshot { calls_enabled:bool,tray_enabled:bool,tray_available:bool,calls:Vec<Call> }
fn restore(app:&tauri::AppHandle){if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}}
pub fn window_event(w:&tauri::Window,event:&tauri::WindowEvent){
 if w.label()=="main"{if let tauri::WindowEvent::CloseRequested{api,..}=event{
  if w.try_state::<Desktop>().and_then(|d|d.settings.lock().ok().map(|s|d.tray_available&&s.tray_enabled)).unwrap_or(false){api.prevent_close();let _=w.hide();}
 }}
}
pub fn init(app:&tauri::AppHandle,dir:&std::path::Path){
 let file=dir.join("desktop.json");
 let settings=fs::read(&file).ok().and_then(|b|serde_json::from_slice(&b).ok()).unwrap_or_default();
 let tray_available=match build_tray(app){
  Ok(())=>{startup::record("tray-ready");true},
  Err(_)=>{startup::record("tray-unavailable");false}
 };
 app.manage(Desktop{settings:Mutex::new(settings),calls:Mutex::new(Calls::default()),file,tray_available});
 let app=app.clone();tauri::async_runtime::spawn(async move{loop{poll(&app).await;tokio::time::sleep(Duration::from_secs(5)).await;}});
}
fn build_tray(app:&tauri::AppHandle)->tauri::Result<()> {
 let show=MenuItem::with_id(app,"show","Open Talk",true,None::<&str>)?;
 let quit=MenuItem::with_id(app,"quit","Quit Talk",true,None::<&str>)?;
 let menu=Menu::with_items(app,&[&show,&quit])?;
 let mut tray=TrayIconBuilder::with_id("talk-tray").tooltip("Talk Desktop RS").menu(&menu).show_menu_on_left_click(false)
    .on_menu_event(|app,event|match event.id().as_ref(){"show"=>restore(app),"quit"=>app.exit(0),_=>{}})
    .on_tray_icon_event(|tray,event|{if matches!(event,TrayIconEvent::Click{button:MouseButton::Left,button_state:MouseButtonState::Up,..}){restore(tray.app_handle());}});
 if let Some(icon)=app.default_window_icon(){tray=tray.icon(icon.clone());}
 tray.build(app)?;
 Ok(())
}
fn call_active(r:&Value)->bool{
 r["hasCall"].as_bool()==Some(true)
 && r["notificationCalls"].as_i64()!=Some(0)
 && r["participantFlags"].as_i64().unwrap_or(0)&1==0
 && !r["isArchived"].as_bool().unwrap_or(false)
}
fn reconcile(c:&mut Calls,a:&Account,rooms:&[Value])->usize{
 let mut next=HashMap::new();let mut fresh=Vec::new();
 let prev=c.baseline.get(&a.id);
 for r in rooms{
  if !call_active(r){continue;}let Some(token)=r["token"].as_str()else{continue};if room_path(token).is_err(){continue;}
  let started=r["callStartTime"].as_i64().unwrap_or(0);next.insert(token.to_owned(),started);
  let is_new=prev.map(|p|match p.get(token){None=>true,Some(v)=>started>0&&*v>0&&started!=*v}).unwrap_or(false);
  if is_new{
   let name=r["displayName"].as_str().or_else(||r["name"].as_str()).unwrap_or("Conversation").chars().take(150).collect();
   fresh.push(Call{id:a.id.clone(),token:token.to_owned(),name,user:a.username.clone()});
  }
 }
 c.alerts.retain(|(id,t),_|id!=&a.id||next.contains_key(t));
 c.baseline.insert(a.id.clone(),next);
 let n=fresh.len();for alert in fresh{c.alerts.insert((alert.id.clone(),alert.token.clone()),alert);}n
}
async fn poll(app:&tauri::AppHandle){
 let desktop=app.state::<Desktop>();
 if !desktop.settings.lock().map(|s|s.calls_enabled).unwrap_or(false){return;}
 let core=app.state::<Core>();let accounts=core.accounts.lock().map(|a|a.clone()).unwrap_or_default();
 // Independent, concurrent per-account work; failed account polls retain their baseline.
 let mut jobs=Vec::new();
 for a in accounts{let app=app.clone();jobs.push(tauri::async_runtime::spawn(async move{
   let core=app.state::<Core>();let Ok(pwd)=key(&a.id).and_then(|k|k.get_password().map_err(|_|"Vault unavailable".into()))else{return;};
   let result=tokio::time::timeout(Duration::from_secs(5),request(&core,&a,&pwd,Method::GET,"ocs/v2.php/apps/spreed/api/v4/room",&[],None)).await;
   let Ok(Ok(data))=result else{return;};let Some(rooms)=data.as_array()else{return;};
   if account(&core,&a.id).is_err(){return;}
   let desktop=app.state::<Desktop>();if !desktop.settings.lock().map(|s|s.calls_enabled).unwrap_or(false){return;}
   let n=desktop.calls.lock().map(|mut c|reconcile(&mut c,&a,rooms)).unwrap_or(0);
   if n>0{let _=app.notification().builder().title("Talk Desktop RS").body(format!("{n} new active call(s) — open Talk to join")).show();}
 }));}
 for j in jobs{let _=j.await;}
 let ids:HashSet<_>=core.accounts.lock().map(|a|a.iter().map(|a|a.id.clone()).collect()).unwrap_or_default();
 let count=desktop.calls.lock().map(|mut c|{c.baseline.retain(|id,_|ids.contains(id));c.alerts.retain(|(id,_),_|ids.contains(id));c.alerts.len()}).unwrap_or(0);
 if let Some(tray)=app.tray_by_id("talk-tray"){let label=if count==0{"Talk Desktop RS".into()}else{format!("Talk Desktop RS · {count} active call alerts")};let _=tray.set_tooltip(Some(label));}
}
pub fn forget_account(app:&tauri::AppHandle,id:&str){let d=app.state::<Desktop>();if let Ok(mut c)=d.calls.lock(){c.baseline.remove(id);c.alerts.retain(|(a,_),_|a!=id);};}
#[tauri::command]
pub fn desktop_state(window:tauri::WebviewWindow)->Res<Snapshot>{
 main_only(&window)?;let d=window.app_handle().state::<Desktop>();let settings=d.settings.lock().map_err(|_|"Settings unavailable")?.clone();let mut calls:Vec<_>=d.calls.lock().map_err(|_|"Calls unavailable")?.alerts.values().cloned().collect();calls.sort_by(|a,b|(&a.id,&a.token).cmp(&(&b.id,&b.token)));
 Ok(Snapshot{calls_enabled:settings.calls_enabled,tray_enabled:d.tray_available&&settings.tray_enabled,tray_available:d.tray_available,calls})
}
#[tauri::command]
pub fn desktop_settings(window:tauri::WebviewWindow,calls_enabled:bool,tray_enabled:bool)->Res<()>{
 main_only(&window)?;let d=window.app_handle().state::<Desktop>();let next=Settings{calls_enabled,tray_enabled};
 if let Some(parent)=d.file.parent(){fs::create_dir_all(parent).map_err(|_|"Cannot save settings")?;}
 fs::write(&d.file,serde_json::to_vec(&next).map_err(|_|"Cannot serialize settings")?).map_err(|_|"Cannot save settings")?;
 *d.settings.lock().map_err(|_|"Settings unavailable")?=next;
 if !calls_enabled{*d.calls.lock().map_err(|_|"Calls unavailable")?=Calls::default();}
 Ok(())
}
#[tauri::command]
pub fn dismiss_call(window:tauri::WebviewWindow,id:String,token:String)->Res<()>{
 main_only(&window)?;window.app_handle().state::<Desktop>().calls.lock().map_err(|_|"Calls unavailable")?.alerts.remove(&(id,token));Ok(())
}
#[tauri::command]
pub fn join_detected_call(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<()>{
 main_only(&window)?;room_path(&token)?;let a=account(&core,&id)?;
 let d=window.app_handle().state::<Desktop>();if !d.calls.lock().map_err(|_|"Calls unavailable")?.alerts.contains_key(&(id.clone(),token.clone())){return Err("Call is no longer active".into());}
 // Use specific room URL: never redirect an already-open workspace away from a meeting.
 open::that(endpoint(&a,&format!("index.php/call/{token}"))?.as_str()).map_err(|_|"Could not open call")?;
 d.calls.lock().map_err(|_|"Calls unavailable")?.alerts.remove(&(id,token));Ok(())
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn dedup_and_mute(){
 let a=Account{id:"a".into(),server:"https://example.invalid/".into(),username:"u".into()};let mut c=Calls::default();
 assert_eq!(reconcile(&mut c,&a,&[]),0);
 let r=serde_json::json!({"token":"abc","hasCall":true,"notificationCalls":1,"participantFlags":0});
 assert_eq!(reconcile(&mut c,&a,&[r.clone()]),1);assert_eq!(reconcile(&mut c,&a,&[r.clone()]),0);
 c.alerts.clear();assert_eq!(reconcile(&mut c,&a,&[r.clone()]),0);
 assert_eq!(reconcile(&mut c,&a,&[]),0);assert_eq!(reconcile(&mut c,&a,&[r]),1);
 let muted=serde_json::json!({"token":"muted","hasCall":true,"notificationCalls":0});assert_eq!(reconcile(&mut c,&a,&[muted]),0);assert!(c.alerts.is_empty());
 }
}
