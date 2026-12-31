// Only the assigned local attachment window may retrieve its bound file.
use super::*;
#[derive(Clone,Serialize)]
pub struct View { id:String, file_id:u64, name:String,video:bool }
struct Views(Mutex<HashMap<String,View>>);
pub fn init(app:&tauri::AppHandle){app.manage(Views(Mutex::new(HashMap::new())));}
fn view(window:&tauri::WebviewWindow)->Res<View>{
    local_only(window)?;
    window.app_handle().state::<Views>().0.lock().map_err(|_|"Viewer unavailable")?
        .get(window.label()).cloned().ok_or("Viewer expired".into())
}
pub fn close_account_viewers(app:&tauri::AppHandle,id:&str){
    let state=app.state::<Views>();
    let labels=if let Ok(mut m)=state.0.lock(){let keys:Vec<_>=m.iter().filter(|(_,v)|v.id==id).map(|(k,_)|k.clone()).collect();for k in &keys{m.remove(k);}keys}else{vec![]};
    for label in labels{if let Some(w)=app.get_webview_window(&label){let _=w.close();}}
}
#[tauri::command]
pub async fn open_image_window(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64,name:String)->Res<()>{
    open_window(window,core,id,file_id,name,false).await
}
#[tauri::command]
pub async fn open_video_window(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64,name:String)->Res<()>{
    open_window(window,core,id,file_id,name,true).await
}
async fn open_window(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,file_id:u64,name:String,video:bool)->Res<()>{
    main_only(&window)?;account(&core,&id)?;
    if file_id==0{return Err("Invalid file".into());}
    let name:String=name.chars().filter(|c|!c.is_control()).take(240).collect();
    let label=format!("image-{}",Uuid::new_v4());
    let app=window.app_handle();let state=app.state::<Views>();
    {let mut all=state.0.lock().map_err(|_|"Viewer unavailable")?;if all.len()>=8{return Err("Close a media window before opening more".into());}all.insert(label.clone(),View{id,file_id,name:name.clone(),video});}
    let result=tauri::WebviewWindowBuilder::new(app,&label,tauri::WebviewUrl::App((if video{"video-viewer.html"}else{"viewer.html"}).into()))
       .title(format!("{} — Talk RS",name)).inner_size(950.,720.).min_inner_size(380.,300.)
       .on_navigation(|u|(u.scheme()=="tauri"&&u.host_str()==Some("localhost"))||(u.scheme()=="http"&&u.host_str()==Some("tauri.localhost")))
       .on_new_window(|_,_|tauri::webview::NewWindowResponse::Deny).build();
    match result{Ok(w)=>{let app=app.clone();w.on_window_event(move |event|{if matches!(event,tauri::WindowEvent::Destroyed){media_stream::revoke_window(&app,&label);if let Ok(mut views)=app.state::<Views>().0.lock(){views.remove(&label);}}});Ok(())},
      Err(_)=>{if let Ok(mut views)=state.0.lock(){views.remove(&label);}Err("Could not open media window".into())}}
}
#[tauri::command]
pub fn viewer_info(window:tauri::WebviewWindow)->Res<View>{view(&window)}
#[tauri::command]
pub async fn viewer_image(window:tauri::WebviewWindow,core:State<'_,Core>,original:bool)->Res<String>{
    let v=view(&window)?;
    if v.video{return Err("Wrong viewer type".into());}
    if original{return fetch_original(&core,&v.id,v.file_id).await;}
    let (a,pwd)=credentials(&core,&v.id)?;
    let response=core.http.get(endpoint(&a,"index.php/core/preview")?).basic_auth(&a.username,Some(pwd.as_str())).header("OCS-APIRequest","true")
       .query(&[("fileId",v.file_id.to_string()),("x","640".into()),("y","400".into()),("a","true".into())]).send().await.map_err(|_|"Thumbnail unavailable")?;
    raster_data(response,2*1024*1024).await
}
#[tauri::command]
pub async fn viewer_video_stream(window:tauri::WebviewWindow,core:State<'_,Core>)->Res<media_stream::Ticket>{
    let v=view(&window)?;
    if !v.video{return Err("Wrong viewer type".into());}
    let ticket=media_stream::issue(&window,&core,&v.id,v.file_id).await?;
    if view(&window).is_err(){media_stream::revoke_window(window.app_handle(),window.label());return Err("Viewer expired".into());}
    Ok(ticket)
}
#[tauri::command]
pub async fn viewer_video(window:tauri::WebviewWindow,core:State<'_,Core>,compatible:bool)->Res<String>{
    let v=view(&window)?;
    if !v.video{return Err("Wrong viewer type".into());}
    if !compatible{return Err("Use the streaming player for the original video".into());}
    let data=video::load(&core,&v.id,v.file_id,true).await?;
    view(&window)?;
    Ok(data)
}
#[tauri::command]
pub async fn viewer_system_video(window:tauri::WebviewWindow,core:State<'_,Core>)->Res<()>{
    let v=view(&window)?;
    if !v.video{return Err("Wrong viewer type".into());}
    let path=video::save_for_system_player(&window,&core,&v.id,v.file_id).await?;
    if view(&window).is_err(){let _=fs::remove_file(path);return Err("Viewer expired".into());}
    video::open_saved(&path)
}
#[tauri::command]
pub fn viewer_file(window:tauri::WebviewWindow,core:State<'_,Core>)->Res<()>{
    let v=view(&window)?;let a=account(&core,&v.id)?;
    open::that(endpoint(&a,&format!("index.php/f/{}",v.file_id))?.as_str()).map_err(|_|"Cannot open browser".into())
}
#[tauri::command]
pub fn viewer_close(window:tauri::WebviewWindow)->Res<()>{view(&window)?;window.close().map_err(|_|"Cannot close viewer".into())}

