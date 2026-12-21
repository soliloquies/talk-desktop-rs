// Signed updates only; build-time trust root and HTTPS feed, no arbitrary runtime URL.
use super::*;
use tauri_plugin_updater::{UpdaterExt,Updater};
use std::sync::atomic::{AtomicBool,Ordering};
const PUBLIC_KEY:Option<&str>=option_env!("TALK_UPDATE_PUBKEY");
const BASE_URL:Option<&str>=option_env!("TALK_UPDATE_BASE_URL");
const RELEASES:&str="https://github.com/soliloquies/talk-desktop-rs/releases";
struct UpdateLock(AtomicBool);
pub fn configured()->bool{
    PUBLIC_KEY.is_some_and(|v|!v.trim().is_empty()) && BASE_URL.is_some_and(|v|!v.trim().is_empty())
}
#[derive(Serialize)]
pub struct UpdateStatus {status:String,message:String,version:Option<String>}
fn channel(app:&tauri::AppHandle)->Res<Option<Updater>>{
 let (Some(key),Some(base))=(PUBLIC_KEY,BASE_URL)else{return Ok(None)};
 if key.trim().is_empty()||base.trim().is_empty(){return Ok(None);}
 let endpoint=Url::parse(&format!("{}/latest.json",base.trim_end_matches('/'))).map_err(|_|"Invalid signed-update feed")?;
 if endpoint.scheme()!="https"||!endpoint.username().is_empty()||endpoint.password().is_some(){return Err("Insecure update feed refused".into());}
 let u=app.updater_builder().pubkey(key).endpoints(vec![endpoint]).map_err(|_|"Invalid update feed")?.timeout(Duration::from_secs(120)).build().map_err(|_|"Updater setup failed")?;
 Ok(Some(u))
}
pub fn init(app:&tauri::AppHandle){app.manage(UpdateLock(AtomicBool::new(false)));}
#[tauri::command]
pub async fn check_update(window:tauri::WebviewWindow)->Res<UpdateStatus>{
 main_only(&window)?;
 let Some(updater)=channel(window.app_handle())?else{return Ok(UpdateStatus{status:"unconfigured".into(),message:"Signed update channel is not configured. Download the new installer from Releases and upgrade without uninstalling.".into(),version:None})};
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
 update.download_and_install(|_,_|{},||{}).await.map_err(|_|"Update download, signature validation or installation failed")?;
 Ok::<(),String>(())
 }.await;
 lock.0.store(false,Ordering::SeqCst);
 result?;app.restart();
}
#[tauri::command]
pub fn open_releases(window:tauri::WebviewWindow)->Res<()>{main_only(&window)?;open::that(RELEASES).map_err(|_|"Unable to open releases".into())}
