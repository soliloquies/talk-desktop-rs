// Signed updates only; build-time trust root and HTTPS feed, no arbitrary runtime URL.
use super::*;
use tauri::Emitter;
use tauri_plugin_updater::{UpdaterExt,Updater};
use std::sync::atomic::{AtomicBool,Ordering};
const PUBLIC_KEY:Option<&str>=option_env!("TALK_UPDATE_PUBKEY");
const BASE_URL:Option<&str>=option_env!("TALK_UPDATE_BASE_URL");
const RELEASES:&str="https://github.com/soliloquies/talk-desktop-rs/releases";
struct UpdateLock(AtomicBool);
pub fn configured()->bool{
    PUBLIC_KEY.is_some_and(|v|!v.trim().is_empty()) && BASE_URL.is_some_and(|v|!v.trim().is_empty())
}
#[derive(Clone,Serialize)]
pub struct UpdateStatus {status:String,message:String,version:Option<String>}
fn channel(app:&tauri::AppHandle)->Res<Option<Updater>>{
 let (Some(key),Some(base))=(PUBLIC_KEY,BASE_URL)else{return Ok(None)};
 if key.trim().is_empty()||base.trim().is_empty(){return Ok(None);}
 let endpoint=Url::parse(&format!("{}/latest.json",base.trim_end_matches('/'))).map_err(|_|"Invalid signed-update feed")?;
 if endpoint.scheme()!="https"||endpoint.host_str().is_none()||!endpoint.username().is_empty()||endpoint.password().is_some()||endpoint.query().is_some()||endpoint.fragment().is_some(){return Err("Insecure update feed refused".into());}
 let u=app.updater_builder().pubkey(key).endpoints(vec![endpoint]).map_err(|_|"Invalid update feed")?.timeout(Duration::from_secs(120)).build().map_err(|_|"Updater setup failed")?;
 Ok(Some(u))
}
pub fn init(app:&tauri::AppHandle){
 app.manage(UpdateLock(AtomicBool::new(false)));
 if configured(){let app=app.clone();tauri::async_runtime::spawn(async move{loop{
  tokio::time::sleep(Duration::from_secs(6*60*60)).await;
  if !app.state::<UpdateLock>().0.load(Ordering::SeqCst){if let Ok(status)=check(&app).await{let _=app.emit_to("main","signed-update-status",status);}}
 }});}
}
#[tauri::command]
pub async fn check_update(window:tauri::WebviewWindow)->Res<UpdateStatus>{
 main_only(&window)?;check(window.app_handle()).await
}
async fn check(app:&tauri::AppHandle)->Res<UpdateStatus>{
 let Some(updater)=channel(app)?else{return Ok(UpdateStatus{status:"unconfigured".into(),message:"Signed update channel is not configured. Download the new installer from Releases and upgrade without uninstalling.".into(),version:None})};
 match updater.check().await.map_err(|_|"Update check unavailable")?{
  Some(update)=>Ok(UpdateStatus{status:"available".into(),message:format!("Version {} available",update.version),version:Some(update.version)}),
  None=>Ok(UpdateStatus{status:"current".into(),message:"You have the latest available signed version.".into(),version:None})
 }
}
#[tauri::command]
pub async fn install_update(window:tauri::WebviewWindow,version:String)->Res<()>{
 main_only(&window)?;let app=window.app_handle();let lock=app.state::<UpdateLock>();
 if lock.0.swap(true,Ordering::SeqCst){return Err("Update already running".into());}
 let result=async{
 let updater=channel(app)?.ok_or("Signed update channel not configured")?;
 let update=updater.check().await.map_err(|_|"Update check failed")?.ok_or("No newer update")?;
 if update.version!=version{return Err("Update version changed; check again".into());}
 let mut received=0usize;let mut last=Instant::now().checked_sub(Duration::from_secs(1)).unwrap_or_else(Instant::now);
 update.download_and_install(|chunk,total|{
  received=received.saturating_add(chunk);
  if last.elapsed()>=Duration::from_millis(250){last=Instant::now();let _=app.emit_to("main","signed-update-progress",serde_json::json!({"received":received,"total":total}));}
 },||{let _=app.emit_to("main","signed-update-verifying",());}).await.map_err(|_|"Update download, signature validation or installation failed")?;
 Ok::<(),String>(())
 }.await;
 lock.0.store(false,Ordering::SeqCst);
 result?;app.restart();
}
#[tauri::command]
pub fn open_releases(window:tauri::WebviewWindow)->Res<()>{main_only(&window)?;open::that(RELEASES).map_err(|_|"Unable to open releases".into())}
