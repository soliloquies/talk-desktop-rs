// Native process owns background call discovery, independent of hidden webview timers.
use super::*;
use futures_util::stream::{self,StreamExt};
use tauri::{Emitter,menu::{Menu,MenuItem},tray::{TrayIconBuilder,TrayIconEvent,MouseButton,MouseButtonState}};
use std::collections::HashSet;
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::{Code,GlobalShortcutExt,Modifiers,Shortcut,ShortcutState};

#[derive(Clone,Serialize,Debug,PartialEq,Eq)]
#[serde(rename_all="camelCase")]
pub struct Destination { id:String, token:String, message_id:Option<u64> }
#[derive(Default)]
struct Navigation { pending:Mutex<Option<Destination>>, newest:Mutex<Option<Destination>> }
fn parse_link(url:&Url)->Option<Destination>{
 if url.scheme()!="talk-desktop-rs"||url.host_str()!=Some("room")||!url.username().is_empty()||url.password().is_some()||url.port().is_some()||url.query().is_some(){return None;}
 let mut parts=url.path_segments()?;
 let id=parts.next()?;Uuid::parse_str(id).ok()?;
 let token=parts.next()?;room_path(token).ok()?;
 if parts.next().is_some(){return None;}
 let message_id=match url.fragment(){None=>None,Some(f)=>Some(f.strip_prefix("message_")?.parse::<u64>().ok().filter(|v|*v>0&&*v<=9_007_199_254_740_991)?)};
 Some(Destination{id:id.to_owned(),token:token.to_owned(),message_id})
}
fn navigate(app:&tauri::AppHandle,d:Destination){
 if account(&app.state::<Core>(),&d.id).is_err(){return;}
 if let Ok(mut p)=app.state::<Navigation>().pending.lock(){*p=Some(d);}
 restore(app);let _=app.emit_to("main","desktop-navigation",());
}
fn handle_link(app:&tauri::AppHandle,url:&Url){if let Some(d)=parse_link(url){navigate(app,d);}}
pub fn init_integration(app:&tauri::AppHandle){
 app.manage(Navigation::default());
 if let Ok(Some(urls))=app.deep_link().get_current(){for url in urls{handle_link(app,&url);}}
 let handle=app.clone();app.deep_link().on_open_url(move|event|{for url in event.urls(){handle_link(&handle,&url);}});
}
pub fn second_instance(app:&tauri::AppHandle){restore(app);}
pub fn register_shortcut(app:&tauri::AppHandle)->bool{
 #[cfg(target_os="macos")]
 let modifier=Modifiers::SUPER;
 #[cfg(not(target_os="macos"))]
 let modifier=Modifiers::CONTROL;
 let shortcut=Shortcut::new(Some(modifier|Modifiers::SHIFT),Code::KeyJ);
 app.global_shortcut().register(shortcut).is_ok()
}
pub fn shortcut_event(app:&tauri::AppHandle,state:ShortcutState){if state==ShortcutState::Pressed{restore(app);}}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Integration { autostart:Option<bool>, shortcut:bool }
#[tauri::command]
pub fn desktop_integration(window:tauri::WebviewWindow)->Res<Integration>{
 main_only(&window)?;let app=window.app_handle();
 Ok(Integration{autostart:app.autolaunch().is_enabled().ok(),shortcut:app.state::<Desktop>().shortcut})
}
#[tauri::command]
pub fn set_autostart(window:tauri::WebviewWindow,enabled:bool)->Res<bool>{
 main_only(&window)?;let manager=window.app_handle().autolaunch();
 (if enabled{manager.enable()}else{manager.disable()}).map_err(|_|"Could not change launch-at-login setting")?;
 manager.is_enabled().map_err(|_|"Could not read launch-at-login setting".into())
}
#[tauri::command]
pub fn take_navigation(window:tauri::WebviewWindow)->Res<Option<Destination>>{
 main_only(&window)?;let app=window.app_handle();let nav=app.state::<Navigation>();
 let target=nav.pending.lock().map_err(|_|"Navigation unavailable")?.take();
 Ok(target.filter(|d|account(&app.state::<Core>(),&d.id).is_ok()))
}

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
struct Desktop { settings:Mutex<Settings>,calls:Mutex<Calls>,unread:Mutex<Unread>,file:PathBuf,tray_available:bool,shortcut:bool }
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Snapshot { calls_enabled:bool,tray_enabled:bool,tray_available:bool,calls:Vec<Call>,message_notifications:bool,unread_count:u64 }
pub fn restore(app:&tauri::AppHandle){if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}}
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
 let shortcut=register_shortcut(app);
 app.manage(Desktop{settings:Mutex::new(settings),calls:Mutex::new(Calls::default()),unread:Mutex::new(Unread::default()),file,tray_available,shortcut});
 let app=app.clone();tauri::async_runtime::spawn(async move{loop{poll(&app).await;tokio::time::sleep(Duration::from_secs(5)).await;}});
}
fn build_tray(app:&tauri::AppHandle)->tauri::Result<()> {
 let show=MenuItem::with_id(app,"show","Open Talk",true,None::<&str>)?;
 let quit=MenuItem::with_id(app,"quit","Quit Talk",true,None::<&str>)?;
 let unread=MenuItem::with_id(app,"unread","Open newest message alert",true,None::<&str>)?;
 let menu=Menu::with_items(app,&[&show,&unread,&quit])?;
 let mut tray=TrayIconBuilder::with_id("talk-tray").tooltip("Talk Desktop RS").menu(&menu).show_menu_on_left_click(false)
    .on_menu_event(|app,event|match event.id().as_ref(){"show"=>restore(app),"unread"=>{let target=app.state::<Navigation>().newest.lock().ok().and_then(|v|v.clone());if let Some(d)=target{navigate(app,d);}else{restore(app);}},"quit"=>{app.state::<Core>().vault.shutdown();app.exit(0)},_=>{}})
    .on_tray_icon_event(|tray,event|{if matches!(event,TrayIconEvent::Click{button:MouseButton::Left,button_state:MouseButtonState::Up,..}){restore(tray.app_handle());}});
 tray=tray.icon(tray_icon(false));
 #[cfg(target_os="macos")]
 {tray=tray.icon_as_template(true);}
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
fn reconcile_unread(u:&mut Unread,a:&Account,rooms:&[Value],focused:bool)->(u64,bool,Option<Destination>){
 let prev=u.accounts.get(&a.id);let mut next=HashMap::new();let mut fresh=0u64;let mut target:Option<Destination>=None;let mut activity=0u64;
 for r in rooms{
  let Some(t)=r["token"].as_str()else{continue;};if room_path(t).is_err(){continue;}
  let count=r["unreadMessages"].as_u64().unwrap_or(0);let last=r["lastMessage"]["id"].as_u64().unwrap_or(0);
  let old=prev.and_then(|p|p.get(t));let old_count=old.map_or(0,|o|o.count);let old_last=old.map_or(0,|o|o.last);
  let own=r["lastMessage"]["actorType"].as_str()==Some("users")&&r["lastMessage"]["actorId"].as_str()==Some(a.username.as_str());
  let reading=focused&&u.current.as_ref().is_some_and(|(id,room,bottom)|id==&a.id&&room==t&&*bottom);
  // Do not replay historic unread messages at startup, or alert for a count change caused
  // solely by manually marking the same last message unread.
  if prev.is_some()&&count>0&&((last>0&&last>old_last)||(last==0&&count>old_count))&&room_notifies(r)&&!own&&!reading{fresh=fresh.saturating_add(count.saturating_sub(old_count).max(1));let at=r["lastActivity"].as_u64().unwrap_or(0);if target.is_none()||at>=activity{activity=at;target=Some(Destination{id:a.id.clone(),token:t.to_owned(),message_id:None});}}
  // Preserve high-water ID across reads and transient missing lastMessage.
  next.insert(t.to_owned(),UnreadRoom{count,last:last.max(old_last)});
 }
 let changed=prev.is_none_or(|p|p.len()!=next.len()||next.iter().any(|(t,n)|p.get(t).is_none_or(|o|o.count!=n.count||o.last!=n.last)));
 u.accounts.insert(a.id.clone(),next);(fresh,changed,target)
}
fn total_unread(u:&Unread)->u64{u.accounts.values().flat_map(|r|r.values()).fold(0u64,|n,r|n.saturating_add(r.count))}
// Render a dedicated small icon rather than scaling the full application icon.
fn raster(size:u32, sample:impl Fn(f64,f64)->[u8;4])->tauri::image::Image<'static>{
 let mut rgba=Vec::with_capacity((size*size*4) as usize);
 for y in 0..size{for x in 0..size{
  let mut a=0u32;let mut rgb=[0u32;3];
  for sy in 0..4{for sx in 0..4{
   let c=sample((x as f64+(sx as f64+0.5)/4.0)/size as f64,(y as f64+(sy as f64+0.5)/4.0)/size as f64);
   a+=c[3] as u32;for k in 0..3{rgb[k]+=c[k] as u32*c[3] as u32;}
  }}
  for v in rgb{rgba.push(if a==0{0}else{(v/a) as u8});}rgba.push((a/16) as u8);
 }}
 tauri::image::Image::new_owned(rgba,size,size)
}
fn circle(x:f64,y:f64,cx:f64,cy:f64,r:f64)->bool{(x-cx).powi(2)+(y-cy).powi(2)<=r*r}
fn rounded(x:f64,y:f64,l:f64,t:f64,r:f64,b:f64,rad:f64)->bool{
 if x<l||x>r||y<t||y>b{return false;}
 let cx=x.clamp(l+rad,r-rad);let cy=y.clamp(t+rad,b-rad);circle(x,y,cx,cy,rad)
}
#[cfg(target_os="windows")]
fn red_dot(size:u32)->tauri::image::Image<'static>{
 raster(size,|x,y|if circle(x,y,0.5,0.5,0.45){if circle(x,y,0.5,0.5,0.35){[220,38,58,255]}else{[255,255,255,255]}}else{[0,0,0,0]})
}
fn tray_image(unread:bool,mono:bool)->tauri::image::Image<'static>{
 raster(32,|x,y|{
  let transparent=[0,0,0,0];let ink=[0,0,0,255];let blue=[25,101,194,255];let white=[255,255,255,255];
  if unread&&circle(x,y,0.79,0.79,0.20){
   return if circle(x,y,0.79,0.79,0.135){if mono{ink}else{[220,38,58,255]}}else{if mono{transparent}else{white}};
  }
  let front=rounded(x,y,0.43,0.39,0.84,0.77,0.10)||((0.62..0.75).contains(&x)&&y>=0.72&&y<=0.87);
  let front_inside=rounded(x,y,0.49,0.45,0.78,0.71,0.05);
  let back=rounded(x,y,0.16,0.16,0.66,0.58,0.10)||((0.24..0.36).contains(&x)&&y>=0.52&&y<=0.68);
  let back_inside=rounded(x,y,0.22,0.22,0.60,0.52,0.05);
  let body=if front{!front_inside}else{back&&!back_inside};
  if mono{if body{ink}else{transparent}}
  else if body{white}
  else if rounded(x,y,0.06,0.06,0.94,0.94,0.20){blue}else{transparent}
 })
}
// The macOS menu bar uses a distinct transparent, monochrome Retina template.
#[cfg(target_os="macos")]
fn tray_icon(unread:bool)->tauri::image::Image<'static>{
 let bytes:&'static [u8]=if unread{include_bytes!("../tray/unread@2x.png")}else{include_bytes!("../tray/idle@2x.png")};
 tauri::image::Image::from_bytes(bytes).unwrap_or_else(|_|tray_image(unread,true))
}
// The runtime window and Windows notification-area icon use the same
// original raster artwork as the macOS ICNS and Windows executable ICO.
// Compile-time decoding prevents a silently substituted default icon.
#[cfg(target_os="windows")]
pub(crate) fn windows_app_icon()->tauri::image::Image<'static>{
 tauri::include_image!("icons/128x128@2x.png")
}
#[cfg(target_os="windows")]
fn windows_tray_base()->tauri::image::Image<'static>{
 tauri::include_image!("icons/32x32.png")
}
#[cfg(target_os="windows")]
fn tray_icon(unread:bool)->tauri::image::Image<'static>{
 let base=windows_tray_base();
 if !unread{return base;}
 // Source-over alpha composite an independent unread dot in the bottom-right.
 let dot=red_dot(12);
 let mut rgba=base.rgba().to_vec();
 for y in 0..12usize{for x in 0..12usize{
  let dst=((20+y)*32+20+x)*4;
  let src=(y*12+x)*4;
  let s=&dot.rgba()[src..src+4];
  let sa=s[3] as u32;
  if sa==0{continue;}
  let da=rgba[dst+3] as u32;
  let a=sa*255+da*(255-sa);
  for c in 0..3{
   let numerator=s[c] as u32*sa*255+rgba[dst+c] as u32*da*(255-sa);
   rgba[dst+c]=((numerator+a/2)/a) as u8;
  }
  rgba[dst+3]=((a+127)/255) as u8;
 }}
 tauri::image::Image::new_owned(rgba,32,32)
}
#[cfg(not(any(target_os="macos",target_os="windows")))]
fn tray_icon(unread:bool)->tauri::image::Image<'static>{
 tray_image(unread,false)
}
fn update_badges(app:&tauri::AppHandle,force:bool){
 let desktop=app.state::<Desktop>();
 let (count,changed)=match desktop.unread.lock(){Ok(mut u)=>{let count=total_unread(&u);let changed=force||u.shown!=Some(count);u.shown=Some(count);(count,changed)},Err(_)=>return};
 let calls=desktop.calls.lock().map(|c|c.alerts.len()).unwrap_or(0);
 if let Some(tray)=app.tray_by_id("talk-tray"){
  let _=tray.set_tooltip(Some(format!("Talk Desktop RS · {count} unread · {calls} call alerts")));
  if changed{
   // Replacing a template with set_icon() renders its raw black pixels.
   // Update both the image and template status atomically on macOS.
   #[cfg(target_os="macos")]
   {let _=tray.set_icon_with_as_template(Some(tray_icon(count>0)),true);}
   #[cfg(not(target_os="macos"))]
   {let _=tray.set_icon(Some(tray_icon(count>0)));}
  }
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
 stream::iter(accounts).for_each_concurrent(4,|a|async move{
   let core=app.state::<Core>();let result=tokio::time::timeout(Duration::from_secs(5),room_sync::fetch(&core,&a.id,false)).await;
   let Ok(Ok(data))=result else{return;};let Some(rooms)=data.as_array()else{return;};
   if account(&core,&a.id).is_err(){return;}
   let desktop=app.state::<Desktop>();let settings=desktop.settings.lock().map(|s|s.clone()).unwrap_or_default();
   if settings.calls_enabled{
    let n=desktop.calls.lock().map(|mut c|reconcile(&mut c,&a,rooms)).unwrap_or(0);
    if n>0{let _=app.notification().builder().title("Talk Desktop RS").body(format!("{n} new active call(s) or meeting(s) — open Talk for details")).show();}
   }
   let focused=app.get_webview_window("main").is_some_and(|w|w.is_visible().unwrap_or(false)&&w.is_focused().unwrap_or(false));
   let (fresh,changed,target)=desktop.unread.lock().map(|mut u|reconcile_unread(&mut u,&a,rooms,focused)).unwrap_or((0,false,None));
   if changed{let _=app.emit_to("main","rooms-changed",());}
   if fresh>0&&settings.message_notifications{
    if let Some(d)=target{if let Ok(mut v)=app.state::<Navigation>().newest.lock(){*v=Some(d);}}
    let _=app.notification().builder().title("Talk Desktop RS").body(format!("{fresh} new unread message(s)")).show();
    if let Some(w)=app.get_webview_window("main"){if !focused{let _=w.request_user_attention(Some(tauri::UserAttentionType::Critical));}}
   }
 }).await;
 let ids:HashSet<_>=core.accounts.lock().map(|a|a.iter().map(|a|a.id.clone()).collect()).unwrap_or_default();
 if let Ok(mut c)=desktop.calls.lock(){c.baseline.retain(|id,_|ids.contains(id));c.alerts.retain(|(id,_),_|ids.contains(id));}
 if let Ok(mut u)=desktop.unread.lock(){u.accounts.retain(|id,_|ids.contains(id));}
 update_badges(app,false);
}
pub fn forget_account(app:&tauri::AppHandle,id:&str){let nav=app.state::<Navigation>();for slot in [&nav.pending,&nav.newest]{if let Ok(mut v)=slot.lock(){if v.as_ref().is_some_and(|d|d.id==id){*v=None;}}}let d=app.state::<Desktop>();if let Ok(mut c)=d.calls.lock(){c.baseline.remove(id);c.alerts.retain(|(a,_),_|a!=id);};if let Ok(mut u)=d.unread.lock(){u.accounts.remove(id);if u.current.as_ref().is_some_and(|(a,_,_)|a==id){u.current=None;}}update_badges(app,false);}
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
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn tray_states_have_visible_badge_and_transparency(){
  for mono in [false,true]{
   let idle=tray_image(false,mono);let unread=tray_image(true,mono);
   assert_eq!((idle.width(),idle.height()),(32,32));
   assert_eq!(&idle.rgba()[..4],&[0,0,0,0]);
   assert_ne!(idle.rgba(),unread.rgba());
   let center=(25*32+25)*4;assert_eq!(unread.rgba()[center+3],255);
   if !mono{assert_eq!(&unread.rgba()[center..center+4],&[220,38,58,255]);}
  }
 }
 #[cfg(target_os="windows")]
 #[test]fn windows_tray_uses_shared_artwork_and_preserves_unread(){
  let main=windows_app_icon();let base=windows_tray_base();
  let idle=tray_icon(false);let unread=tray_icon(true);
  assert_eq!((main.width(),main.height()),(256,256));
  assert_eq!((idle.width(),idle.height()),(32,32));
  assert_eq!(idle.rgba(),base.rgba());
  assert_eq!(&idle.rgba()[..4],&[0,0,0,0]);
  for y in 0..32usize{for x in 0..32usize{
   if x<20||y<20{let p=(y*32+x)*4;assert_eq!(&idle.rgba()[p..p+4],&unread.rgba()[p..p+4]);}
  }}
  let p=(26*32+26)*4;assert_eq!(&unread.rgba()[p..p+4],&[220,38,58,255]);
 }
 #[cfg(target_os="macos")]
 #[test]fn native_template_assets_decode_and_preserve_alpha(){
  let idle=tray_icon(false);let unread=tray_icon(true);
  assert_eq!((idle.width(),idle.height()),(36,36));
  assert_eq!((unread.width(),unread.height()),(36,36));
  assert_ne!(idle.rgba(),unread.rgba());
  for image in [idle,unread]{
   assert!(image.rgba().chunks_exact(4).any(|p|p[3]==0));
   assert!(image.rgba().chunks_exact(4).any(|p|p[3]==255));
   assert!(image.rgba().chunks_exact(4).all(|p|p[3]==0||p[..3]==[0,0,0]));
  }
 }
 #[test]fn desktop_link_scope(){
 let id="123e4567-e89b-12d3-a456-426614174000";
 let valid=Url::parse(&format!("talk-desktop-rs://room/{id}/abc#message_42")).unwrap();
 assert_eq!(parse_link(&valid).unwrap().message_id,Some(42));
 for link in [format!("talk-desktop-rs://room/{id}/abc/extra"),format!("talk-desktop-rs://room/{id}/abc?password=x"),format!("talk-desktop-rs://room/{id}/abc#message_0"),"https://room/x/abc".into(),"talk-desktop-rs://room/invalid/abc".into()]{assert!(parse_link(&Url::parse(&link).unwrap()).is_none());}
 }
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

