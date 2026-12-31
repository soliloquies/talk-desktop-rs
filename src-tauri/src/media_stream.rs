// Loopback-only, ephemeral, account-scoped original media streaming.
// No credentials or WebDAV URLs cross IPC. No on-disk cache of streamed media.
use super::*;
use axum::{body::Body,extract::{Path as RoutePath,State as AxumState},http::{header,HeaderMap,Request,Response},routing::get,Router};
use std::{net::Ipv4Addr,sync::Arc};
use tokio::sync::{watch,Semaphore};
use futures_util::stream;
use tokio::io::AsyncWriteExt;

const MAX_SESSIONS:usize=16;
const IDLE_TTL:Duration=Duration::from_secs(1800);
struct Session{owner:String,account:String,url:Url,mime:&'static str,used:Instant,cancel:watch::Sender<bool>}
pub struct Media{port:u16,client:Client,sessions:Mutex<HashMap<String,Session>>,slots:Arc<Semaphore>,downloads:Semaphore}
#[derive(Serialize)]
pub struct Ticket{url:String,token:String}

fn client()->Result<Client,reqwest::Error>{
 Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(15))
  .read_timeout(Duration::from_secs(60)).user_agent(concat!("TalkDesktopRS/",env!("CARGO_PKG_VERSION"))).build()
}
pub fn init(app:&tauri::AppHandle)->Result<(),Box<dyn std::error::Error>>{
 let listener=std::net::TcpListener::bind((Ipv4Addr::LOCALHOST,0)).and_then(|l|{l.set_nonblocking(true)?;Ok(l)}).ok();
 let port=listener.as_ref().and_then(|l|l.local_addr().ok()).map(|a|a.port()).unwrap_or(0);
 app.manage(Media{port,client:client()?,sessions:Mutex::new(HashMap::new()),slots:Arc::new(Semaphore::new(8)),downloads:Semaphore::new(2)});
 let Some(listener)=listener else{return Ok(());};
 let handle=app.clone();
 tauri::async_runtime::spawn(async move{
  if let Ok(listener)=tokio::net::TcpListener::from_std(listener){
   let router=Router::new().route("/media/{token}",get(serve).head(serve)).with_state(handle.clone());
   let clean=handle.clone();
   tauri::async_runtime::spawn(async move{loop{tokio::time::sleep(Duration::from_secs(60)).await;let media=clean.state::<Media>();if let Ok(mut sessions)=media.sessions.lock(){expire(&mut sessions);};}});
   let _=axum::serve(listener,router).await;
  }
 });
 Ok(())
}
fn expire(sessions:&mut HashMap<String,Session>){
 sessions.retain(|_,s|{let alive=s.used.elapsed()<IDLE_TTL;if !alive{let _=s.cancel.send(true);}alive});
}
fn mime_for(url:&Url)->Res<&'static str>{
 let p=url.path().to_ascii_lowercase();
 if p.ends_with(".mp4")||p.ends_with(".m4v"){Ok("video/mp4")}
 else if p.ends_with(".mov"){Ok("video/quicktime")}
 else if p.ends_with(".webm"){Ok("video/webm")}
 else if p.ends_with(".mkv"){Ok("video/x-matroska")}
 else if p.ends_with(".avi"){Ok("video/x-msvideo")}
 else{Err("Unsupported video container; open the original.".into())}
}
pub async fn issue(window:&tauri::WebviewWindow,core:&Core,id:&str,file_id:u64)->Res<Ticket>{
 let url=resolve_file(core,id,file_id).await?;
 let mime=mime_for(&url)?;
 local_only(window)?;account(core,id)?;
 let media=window.app_handle().state::<Media>();
 if media.port==0{return Err("Local media streaming unavailable. Download the original.".into());}
 let mut sessions=media.sessions.lock().map_err(|_|"Media service unavailable")?;
 expire(&mut sessions);
 if sessions.len()>=MAX_SESSIONS{return Err("Close another media player and retry.".into());}
 let token=Uuid::new_v4().simple().to_string();
 let (cancel,_)=watch::channel(false);
 sessions.insert(token.clone(),Session{owner:window.label().to_owned(),account:id.to_owned(),url,mime,used:Instant::now(),cancel});
 Ok(Ticket{url:format!("http://127.0.0.1:{}/media/{}",media.port,token),token})
}
fn revoke_if(app:&tauri::AppHandle,predicate:impl Fn(&str,&Session)->bool){
 let media=app.state::<Media>();
 if let Ok(mut sessions)=media.sessions.lock(){sessions.retain(|token,s|{if predicate(token,s){let _=s.cancel.send(true);false}else{true}});};
}
pub fn revoke_account(app:&tauri::AppHandle,id:&str){revoke_if(app,|_,s|s.account==id);}
pub fn revoke_window(app:&tauri::AppHandle,label:&str){revoke_if(app,|_,s|s.owner==label);}
#[tauri::command]
pub fn release_video_stream(window:tauri::WebviewWindow,token:String)->Res<()>{
 local_only(&window)?;revoke_if(window.app_handle(),|t,s|t==token&&s.owner==window.label());Ok(())
}
fn response(status:StatusCode)->Response<Body>{
 Response::builder().status(status).header(header::CACHE_CONTROL,"no-store").body(Body::empty()).unwrap()
}
fn allowed_origin(headers:&HeaderMap)->bool{
 headers.get(header::ORIGIN).map_or(true,|v|matches!(v.to_str().ok(),Some("null"|"tauri://localhost"|"http://tauri.localhost"|"https://tauri.localhost")))
}
fn valid_range(v:&str)->bool{
 let Some(r)=v.strip_prefix("bytes=")else{return false;};
 let Some((a,b))=r.split_once('-')else{return false;};
 let parse=|s:&str|if !s.is_empty()&&s.bytes().all(|c|c.is_ascii_digit()){s.parse::<u64>().ok()}else{None};
 match (a,b){("","")=>false,("",b)=>parse(b).is_some_and(|n|n>0),(a,"")=>parse(a).is_some(),(a,b)=>parse(a).zip(parse(b)).is_some_and(|(a,b)|a<=b)}
}
fn valid_content_range(v:&str)->bool{
 let Some((span,total))=v.strip_prefix("bytes ").and_then(|s|s.split_once('/'))else{return false;};
 let Some((a,b))=span.split_once('-')else{return false;};
 let Ok(a)=a.parse::<u64>()else{return false;};let Ok(b)=b.parse::<u64>()else{return false;};
 a<=b&& (total=="*"||total.parse::<u64>().is_ok_and(|n|b<n))
}
async fn serve(AxumState(app):AxumState<tauri::AppHandle>,RoutePath(token):RoutePath<String>,req:Request<Body>)->Response<Body>{
 let media=app.state::<Media>();
 if req.headers().get(header::HOST).and_then(|v|v.to_str().ok())!=Some(format!("127.0.0.1:{}",media.port).as_str())||!allowed_origin(req.headers())||req.uri().query().is_some(){return response(StatusCode::FORBIDDEN);}
 if token.len()!=32||!token.bytes().all(|c|c.is_ascii_hexdigit()){return response(StatusCode::NOT_FOUND);}
 let range=match req.headers().get(header::RANGE){Some(v)=>match v.to_str(){Ok(s) if valid_range(s)=>Some(v.clone()),_=>return response(StatusCode::BAD_REQUEST)},None=>None};
 let (id,url,mime,mut cancel)={
  let Ok(mut sessions)=media.sessions.lock()else{return response(StatusCode::SERVICE_UNAVAILABLE);};
  expire(&mut sessions);
  let Some(s)=sessions.get_mut(&token)else{return response(StatusCode::NOT_FOUND);};
  s.used=Instant::now();(s.account.clone(),s.url.clone(),s.mime,s.cancel.subscribe())
 };
 let Ok(permit)=media.slots.clone().try_acquire_owned()else{return response(StatusCode::TOO_MANY_REQUESTS);};
 let core=app.state::<Core>();
 let Ok((a,pwd))=credentials(&core,&id)else{return response(StatusCode::UNAUTHORIZED);};
 if !base(&a.server).is_ok_and(|b|same_origin(&b,&url)){return response(StatusCode::FORBIDDEN);}
 let head=req.method()==Method::HEAD;
 let mut upstream=media.client.request(if head{Method::HEAD}else{Method::GET},url).basic_auth(&a.username,Some(pwd.as_str())).header(header::ACCEPT_ENCODING,"identity");
 drop(pwd);if let Some(r)=range{upstream=upstream.header(header::RANGE,r);}
 if *cancel.borrow(){return response(StatusCode::NOT_FOUND);}
 let upstream=tokio::select!{r=upstream.send()=>r,_=cancel.changed()=>return response(StatusCode::NOT_FOUND)};
 let Ok(upstream)=upstream else{return response(StatusCode::BAD_GATEWAY);};
 let status=upstream.status();
 if !matches!(status,StatusCode::OK|StatusCode::PARTIAL_CONTENT|StatusCode::RANGE_NOT_SATISFIABLE){return response(if status==StatusCode::UNAUTHORIZED||status==StatusCode::FORBIDDEN{status}else{StatusCode::BAD_GATEWAY});}
 if status==StatusCode::PARTIAL_CONTENT && !upstream.headers().get(header::CONTENT_RANGE).and_then(|v|v.to_str().ok()).is_some_and(valid_content_range){return response(StatusCode::BAD_GATEWAY);}
 if upstream.headers().get(header::CONTENT_ENCODING).is_some_and(|v|v!="identity"){return response(StatusCode::BAD_GATEWAY);}
 if upstream.headers().get(header::CONTENT_TYPE).and_then(|v|v.to_str().ok()).is_some_and(|v|v.starts_with("text/")||v.contains("html")||v.contains("xml")){return response(StatusCode::BAD_GATEWAY);}
 let mut builder=Response::builder().status(status).header(header::CONTENT_TYPE,mime)
  .header(header::CACHE_CONTROL,"no-store").header(header::X_CONTENT_TYPE_OPTIONS,"nosniff");
 for h in [header::CONTENT_LENGTH,header::CONTENT_RANGE,header::ACCEPT_RANGES]{
  if let Some(v)=upstream.headers().get(&h){if status!=StatusCode::RANGE_NOT_SATISFIABLE||h!=header::CONTENT_LENGTH{builder=builder.header(h,v.clone());}}
 }
 if head||status==StatusCode::RANGE_NOT_SATISFIABLE{return builder.body(Body::empty()).unwrap_or_else(|_|response(StatusCode::BAD_GATEWAY));}
 // Only a single network chunk is held per active request; backpressure
 // from the player controls the upstream response. Cancellation interrupts reads.
 let body=stream::unfold((upstream,cancel,permit,app.clone(),token,Instant::now()),|(mut r,mut cancel,permit,app,token,mut touched)|async move{
  if *cancel.borrow(){return None;}
  tokio::select!{
   _=cancel.changed()=>None,
   result=r.chunk()=>match result{
    Ok(Some(bytes))=>{
      if touched.elapsed()>Duration::from_secs(30){let media=app.state::<Media>();if let Ok(mut sessions)=media.sessions.lock(){if let Some(s)=sessions.get_mut(&token){s.used=Instant::now();}};touched=Instant::now();}
      Some((Ok::<_,std::io::Error>(bytes),(r,cancel,permit,app,token,touched)))
    },
    Ok(None)=>None,
    Err(_)=>Some((Err(std::io::Error::new(std::io::ErrorKind::Other,"Media transfer interrupted")),(r,cancel,permit,app,token,touched)))
   }
  }
 });
 builder.body(Body::from_stream(body)).unwrap_or_else(|_|response(StatusCode::BAD_GATEWAY))
}
struct Partial(PathBuf);
impl Drop for Partial{fn drop(&mut self){let _=fs::remove_file(&self.0);}}
pub async fn download(window:&tauri::WebviewWindow,core:&Core,id:&str,file_id:u64,name:Option<&str>,video_only:bool)->Res<PathBuf>{
 let media=window.app_handle().state::<Media>();
 let _permit=media.downloads.try_acquire().map_err(|_|"Two downloads are already active.")?;
 let url=resolve_file(core,id,file_id).await?;
 let (a,pwd)=credentials(core,id)?;
 let request=media.client.get(url).basic_auth(&a.username,Some(pwd.as_str())).header(header::ACCEPT_ENCODING,"identity");drop(pwd);
 let mut response=request.send().await.map_err(|_|"Download failed")?;
 if response.status()!=StatusCode::OK{return Err("Download failed".into());}
 let expected=response.content_length();
 // Collect only enough bytes for container identification, then stream to disk.
 let mut prefix=Vec::new();
 if video_only{while prefix.len()<12{let Some(c)=response.chunk().await.map_err(|_|"Download interrupted")?else{break};prefix.extend_from_slice(&c);}}
 let name=if video_only{
  let (container,mime)=video::format(&prefix)?;
  match (container,mime){("mov","video/quicktime")=>"video.mov",("mov",_)=>"video.mp4",("matroska",_)=>"video.webm",("avi",_)=>"video.avi",_=>return Err("Unsupported video container".into())}.to_owned()
 }else{safe_filename(name.ok_or("Missing filename")?)?};
 let dir=window.app_handle().path().download_dir().map_err(|_|"Downloads folder unavailable")?;
 fs::create_dir_all(&dir).map_err(|_|"Cannot create Downloads folder")?;
 let path=dir.join(format!("Talk-{}-{name}",Uuid::new_v4()));
 let partial=Partial(path.with_extension(format!("{}.part",Uuid::new_v4())));
 let mut options=fs::OpenOptions::new();options.write(true).create_new(true);
 #[cfg(unix)]{use std::os::unix::fs::OpenOptionsExt;options.mode(0o600);}
 let mut out=tokio::fs::File::from_std(options.open(&partial.0).map_err(|_|"Cannot create download")?);
 let mut written=prefix.len() as u64;
 out.write_all(&prefix).await.map_err(|_|"Cannot write download")?;drop(prefix);
 while let Some(c)=response.chunk().await.map_err(|_|"Download interrupted")?{
  account(core,id)?;out.write_all(&c).await.map_err(|_|"Cannot write download (check free disk space)")?;
  written=written.checked_add(c.len() as u64).ok_or("Download too large")?;
 }
 if expected.is_some_and(|n|n!=written){return Err("Incomplete download".into());}
 out.flush().await.map_err(|_|"Cannot finish download")?;drop(out);
 account(core,id)?;fs::rename(&partial.0,&path).map_err(|_|"Cannot finish download")?;Ok(path)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn ranges(){for r in ["bytes=0-","bytes=1-99","bytes=-500","bytes=4294967296-4294967399"]{assert!(valid_range(r));}for r in ["bytes=8-2","bytes=-0","bytes=0-1,3-5","bytes=--","bytes= 0-","items=0-1","bytes=18446744073709551616-"]{assert!(!valid_range(r));}}
 #[test]fn content_ranges(){assert!(valid_content_range("bytes 4294967296-4294967399/5368709120"));for v in ["bytes 5-2/10","bytes 0-9/9","bytes 0-0/-1","bytes */100","bytes 1-3"]{assert!(!valid_content_range(v));}}
 #[test]fn safe_media(){assert_eq!(mime_for(&Url::parse("https://example.org/file.MOV").unwrap()).unwrap(),"video/quicktime");assert!(mime_for(&Url::parse("https://example.org/file.html").unwrap()).is_err());}
}
