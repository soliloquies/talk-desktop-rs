// Native process owns background call discovery, independent of hidden webview timers.
use super::*;
use tauri::{Emitter,menu::{Menu,MenuItem},tray::{TrayIconBuilder,TrayIconEvent,MouseButton,MouseButtonState}};
use std::collections::HashSet;
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
struct Settings { calls_enabled:bool,tray_enabled:bool, #[serde(default="enabled_by_default")] message_notifications:bool }
fn enabled_by_default()->bool{true}
impl Default for Settings{fn default()->Self{Self{calls_enabled:true,tray_enabled:true,message_notifications:true}}}
#[derive(Clone,Serialize)]
struct Call { id:String,token:String,name:String,user:String }
#[derive(Default)]
struct Calls { baseline:HashMap<String,HashMap<String,i64>>,alerts:HashMap<(String,String),Call> }
#[derive(Clone,Default)]
struct UnreadRoom{count:u64,last:u64}
#[derive(Default)]
struct Unread{accounts:HashMap<String,HashMap<String,UnreadRoom>>,current:Option<(String,String,bool)>,shown:Option<u64>}
struct Desktop { settings:Mutex<Settings>,calls:Mutex<Calls>,unread:Mutex<Unread>,file:PathBuf,tray_available:bool }
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Snapshot { calls_enabled:bool,tray_enabled:bool,tray_available:bool,calls:Vec<Call>,message_notifications:bool,unread_count:u64 }
fn restore(app:&tauri::AppHandle){if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}}
pub fn window_event(w:&tauri::Window,event:&tauri::WindowEvent){
 if w.label()=="main"{if let tauri::WindowEvent::Focused(true)=event{let _=w.request_user_attention(None);}
 if let tauri::WindowEvent::CloseRequested{api,..}=event{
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
 app.manage(Desktop{settings:Mutex::new(settings),calls:Mutex::new(Calls::default()),unread:Mutex::new(Unread::default()),file,tray_available});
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
fn room_notifies(r:&Value)->bool{
 if r["isArchived"].as_bool()==Some(true){return false;}
 match r["notificationLevel"].as_i64().unwrap_or(0){
  1=>true, 2=>r["unreadMention"].as_bool()==Some(true),
  0=>r["type"].as_i64()==Some(1)||r["unreadMention"].as_bool()==Some(true), _=>false
 }
}
fn reconcile_unread(u:&mut Unread,a:&Account,rooms:&[Value],focused:bool)->(u64,bool){
 let prev=u.accounts.get(&a.id);let mut next=HashMap::new();let mut fresh=0u64;
 for r in rooms{
  let Some(t)=r["token"].as_str()else{continue;};if room_path(t).is_err(){continue;}
  let count=r["unreadMessages"].as_u64().unwrap_or(0);let last=r["lastMessage"]["id"].as_u64().unwrap_or(0);
  let old=prev.and_then(|p|p.get(t));let old_count=old.map_or(0,|o|o.count);let old_last=old.map_or(0,|o|o.last);
  let own=r["lastMessage"]["actorType"].as_str()==Some("users")&&r["lastMessage"]["actorId"].as_str()==Some(a.username.as_str());
  let reading=focused&&u.current.as_ref().is_some_and(|(id,room,bottom)|id==&a.id&&room==t&&*bottom);
  // Do not replay historic unread messages at startup, or alert for a count change caused
  // solely by manually marking the same last message unread.
  if prev.is_some()&&count>0&&((last>0&&last>old_last)||(last==0&&count>old_count))&&room_notifies(r)&&!own&&!reading{fresh=fresh.saturating_add(count.saturating_sub(old_count).max(1));}
  // Preserve high-water ID across reads and transient missing lastMessage.
  next.insert(t.to_owned(),UnreadRoom{count,last:last.max(old_last)});
 }
 let changed=prev.is_none_or(|p|p.len()!=next.len()||next.iter().any(|(t,n)|p.get(t).is_none_or(|o|o.count!=n.count||o.last!=n.last)));
 u.accounts.insert(a.id.clone(),next);(fresh,changed)
}
fn total_unread(u:&Unread)->u64{u.accounts.values().flat_map(|r|r.values()).fold(0u64,|n,r|n.saturating_add(r.count))}
fn red_dot(size:u32)->tauri::image::Image<'static>{
 let mut rgba=vec![0; (size*size*4) as usize];
 for y in 0..size{for x in 0..size{let dx=x as f64-(size as f64-1.)/2.;let dy=y as f64-(size as f64-1.)/2.;let d=(dx*dx+dy*dy).sqrt();let radius=size as f64/2.-1.;if d<=radius{let i=((y*size+x)*4) as usize;rgba[i..i+4].copy_from_slice(if d>radius-1.4{&[255,255,255,255]}else{&[225,45,61,255]});}}}
 tauri::image::Image::new_owned(rgba,size,size)
}
fn unread_icon(app:&tauri::AppHandle)->Option<tauri::image::Image<'static>>{
 let icon=app.default_window_icon()?;let (w,h)=(icon.width(),icon.height());if w==0||h==0{return None;}
 let mut rgba=icon.rgba().to_vec();let size=(w.min(h)/2).max(1);let dot=red_dot(size);
 for y in 0..size{for x in 0..size{let i=((y*size+x)*4) as usize;if dot.rgba()[i+3]==0{continue;}let j=(((h-size+y)*w+w-size+x)*4) as usize;rgba[j..j+4].copy_from_slice(&dot.rgba()[i..i+4]);}}
 Some(tauri::image::Image::new_owned(rgba,w,h))
}
fn update_badges(app:&tauri::AppHandle,force:bool){
 let desktop=app.state::<Desktop>();
 let (count,changed)=match desktop.unread.lock(){Ok(mut u)=>{let count=total_unread(&u);let changed=force||u.shown!=Some(count);u.shown=Some(count);(count,changed)},Err(_)=>return};
 let calls=desktop.calls.lock().map(|c|c.alerts.len()).unwrap_or(0);
 if let Some(tray)=app.tray_by_id("talk-tray"){
  let _=tray.set_tooltip(Some(format!("Talk Desktop RS · {count} unread · {calls} call alerts")));
  if changed{let icon=if count>0{unread_icon(app)}else{app.default_window_icon().cloned()};if let Some(icon)=icon{let _=tray.set_icon(Some(icon));}}
 }
 if let Some(w)=app.get_webview_window("main"){
  if changed{
   #[cfg(target_os="windows")]
   {let icon=if count>0{Some(red_dot(24))}else{None};let _=w.set_overlay_icon(icon);}
   #[cfg(target_os="macos")]
   {let _=w.set_badge_count(if count>0{Some(count.min(i64::MAX as u64) as i64)}else{None});}
  }
  if count==0{let _=w.request_user_attention(None);}
 }
}
async fn poll(app:&tauri::AppHandle){
 let desktop=app.state::<Desktop>();let core=app.state::<Core>();let accounts=core.accounts.lock().map(|a|a.clone()).unwrap_or_default();
 let mut jobs=Vec::new();
 for a in accounts{let app=app.clone();jobs.push(tauri::async_runtime::spawn(async move{
   let core=app.state::<Core>();let Ok(pwd)=key(&a.id).and_then(|k|k.get_password().map_err(|_|"Vault unavailable".into()))else{return;};
   let result=tokio::time::timeout(Duration::from_secs(5),request(&core,&a,&pwd,Method::GET,"ocs/v2.php/apps/spreed/api/v4/room",&[],None)).await;
   let Ok(Ok(data))=result else{return;};let Some(rooms)=data.as_array()else{return;};
   if account(&core,&a.id).is_err(){return;}
   let desktop=app.state::<Desktop>();let settings=desktop.settings.lock().map(|s|s.clone()).unwrap_or_default();
   if settings.calls_enabled{
    let n=desktop.calls.lock().map(|mut c|reconcile(&mut c,&a,rooms)).unwrap_or(0);
    if n>0{let _=app.notification().builder().title("Talk Desktop RS").body(format!("{n} new active call(s) — open Talk to join")).show();}
   }
   let focused=app.get_webview_window("main").is_some_and(|w|w.is_visible().unwrap_or(false)&&w.is_focused().unwrap_or(false));
   let (fresh,changed)=desktop.unread.lock().map(|mut u|reconcile_unread(&mut u,&a,rooms,focused)).unwrap_or((0,false));
   if changed{let _=app.emit_to("main","rooms-changed",());}
   if fresh>0&&settings.message_notifications{
    let _=app.notification().builder().title("Talk Desktop RS").body(format!("{fresh} new unread message(s)")).show();
    if let Some(w)=app.get_webview_window("main"){if !focused{let _=w.request_user_attention(Some(tauri::UserAttentionType::Critical));}}
   }
 }));}
 for j in jobs{let _=j.await;}
 let ids:HashSet<_>=core.accounts.lock().map(|a|a.iter().map(|a|a.id.clone()).collect()).unwrap_or_default();
 if let Ok(mut c)=desktop.calls.lock(){c.baseline.retain(|id,_|ids.contains(id));c.alerts.retain(|(id,_),_|ids.contains(id));}
 if let Ok(mut u)=desktop.unread.lock(){u.accounts.retain(|id,_|ids.contains(id));}
 update_badges(app,false);
}
pub fn forget_account(app:&tauri::AppHandle,id:&str){let d=app.state::<Desktop>();if let Ok(mut c)=d.calls.lock(){c.baseline.remove(id);c.alerts.retain(|(a,_),_|a!=id);};if let Ok(mut u)=d.unread.lock(){u.accounts.remove(id);if u.current.as_ref().is_some_and(|(a,_,_)|a==id){u.current=None;}}update_badges(app,false);}
#[tauri::command]
pub fn reading_room(window:tauri::WebviewWindow,core:State<'_,Core>,id:Option<String>,token:Option<String>,at_bottom:bool)->Res<()>{
 main_only(&window)?;
 let current=match (id,token){(Some(id),Some(token))=>{account(&core,&id)?;room_path(&token)?;Some((id,token,at_bottom))},_=>None};
 let d=window.app_handle().state::<Desktop>();d.unread.lock().map_err(|_|"State unavailable")?.current=current;Ok(())
}
#[tauri::command]
pub fn test_notification(window:tauri::WebviewWindow)->Res<()>{
 main_only(&window)?;
 window.app_handle().notification().builder().title("Talk Desktop RS").body("Test notification — desktop notifications are available.").show().map_err(|_|"Desktop notifications unavailable".into())
}
#[tauri::command]
pub fn desktop_state(window:tauri::WebviewWindow)->Res<Snapshot>{
 main_only(&window)?;let d=window.app_handle().state::<Desktop>();let settings=d.settings.lock().map_err(|_|"Settings unavailable")?.clone();let mut calls:Vec<_>=d.calls.lock().map_err(|_|"Calls unavailable")?.alerts.values().cloned().collect();calls.sort_by(|a,b|(&a.id,&a.token).cmp(&(&b.id,&b.token)));
 let unread_count={let u=d.unread.lock().map_err(|_|"State unavailable")?;total_unread(&u)};
 Ok(Snapshot{calls_enabled:settings.calls_enabled,tray_enabled:d.tray_available&&settings.tray_enabled,tray_available:d.tray_available,calls,message_notifications:settings.message_notifications,unread_count})
}
#[tauri::command]
pub fn desktop_settings(window:tauri::WebviewWindow,calls_enabled:bool,tray_enabled:bool,message_notifications:bool)->Res<()>{
 main_only(&window)?;let d=window.app_handle().state::<Desktop>();let next=Settings{calls_enabled,tray_enabled,message_notifications};
 if let Some(parent)=d.file.parent(){fs::create_dir_all(parent).map_err(|_|"Cannot save settings")?;}
 fs::write(&d.file,serde_json::to_vec(&next).map_err(|_|"Cannot serialize settings")?).map_err(|_|"Cannot save settings")?;
 *d.settings.lock().map_err(|_|"Settings unavailable")?=next;
 if !message_notifications{let _=window.request_user_attention(None);}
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
 #[test]fn unread_baseline_focus_and_mute(){
 let a=Account{id:"a".into(),server:"https://example.invalid/".into(),username:"u".into()};let mut u=Unread::default();
 let room=|count,last,level|serde_json::json!({"token":"abc","type":1,"notificationLevel":level,"unreadMessages":count,"lastMessage":{"id":last,"actorType":"users","actorId":"other"}});
 assert_eq!(reconcile_unread(&mut u,&a,&[room(2,10,1)],false).0,0);
 assert_eq!(reconcile_unread(&mut u,&a,&[room(3,11,1)],false).0,1);
 assert_eq!(reconcile_unread(&mut u,&a,&[room(3,11,1)],false).0,0);
 assert_eq!(reconcile_unread(&mut u,&a,&[room(4,12,3)],false).0,0);
 u.current=Some(("a".into(),"abc".into(),true));
 assert_eq!(reconcile_unread(&mut u,&a,&[room(5,13,1)],true).0,0);
 assert_eq!(reconcile_unread(&mut u,&a,&[room(6,14,1)],false).0,1);
 assert_eq!(total_unread(&u),6);
 assert_eq!(reconcile_unread(&mut u,&a,&[room(0,14,1)],false).0,0);
 assert_eq!(reconcile_unread(&mut u,&a,&[room(1,14,1)],false).0,0);
 assert_eq!(total_unread(&u),1);
 }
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
