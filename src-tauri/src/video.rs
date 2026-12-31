// Local attachment playback only. No URLs, credentials or remote transcoding.
use super::*;
use std::{path::{Path,PathBuf},process::{Command,Stdio},sync::atomic::{AtomicBool,Ordering}};
const MAX_VIDEO:usize=64*1024*1024;
static CONVERTING:AtomicBool=AtomicBool::new(false);
static VIDEO_LOADS:tokio::sync::Semaphore=tokio::sync::Semaphore::const_new(2);
struct Slot;
impl Drop for Slot{fn drop(&mut self){CONVERTING.store(false,Ordering::Release);}}
struct Temporary(PathBuf);
impl Drop for Temporary{fn drop(&mut self){let _=fs::remove_dir_all(&self.0);}}
fn format(data:&[u8])->Res<(&'static str,&'static str)>{
 if data.starts_with(b"\x1a\x45\xdf\xa3"){Ok(("matroska","video/webm"))}
 else if data.get(4..8)==Some(b"ftyp")||data.get(4..8)==Some(b"moov")||data.get(4..8)==Some(b"mdat")||data.get(4..8)==Some(b"wide"){
  Ok(("mov",if data.get(8..12)==Some(b"qt  ")||data.get(4..8)!=Some(b"ftyp"){"video/quicktime"}else{"video/mp4"}))
 }else if data.starts_with(b"RIFF")&&data.get(8..12)==Some(b"AVI "){Ok(("avi","video/x-msvideo"))}
 else{Err("Unsupported video container. Open or download the original.".into())}
}
#[derive(Clone)]
struct Converter{path:PathBuf,openh264:bool}
fn converter()->Option<Converter>{
 // The former bundled sidecar is deliberately not auto-discovered. Optional
 // codecs must come from an explicit absolute path or a known package install.
 // Never search the working directory or arbitrary PATH entries.
 #[cfg(test)]
 if let Some(path)=std::env::var_os("TALK_RS_TEST_BUNDLED_FFMPEG").map(PathBuf::from).filter(|p|p.is_absolute()&&p.is_file()){
  return Some(Converter{path,openh264:true});
 }
 let mut paths=Vec::new();
 if let Some(v)=std::env::var_os("TALK_RS_FFMPEG"){paths.push(PathBuf::from(v));}
 #[cfg(target_os="windows")]
 {
  if let Some(p)=std::env::var_os("LOCALAPPDATA"){paths.push(PathBuf::from(p).join("Microsoft/WinGet/Links/ffmpeg.exe"));}
  if let Some(p)=std::env::var_os("ProgramFiles"){paths.push(PathBuf::from(p).join("ffmpeg/bin/ffmpeg.exe"));}
  if let Some(p)=std::env::var_os("ProgramData"){paths.push(PathBuf::from(p).join("chocolatey/bin/ffmpeg.exe"));}
 }
 #[cfg(not(target_os="windows"))]
 for p in ["/opt/homebrew/bin/ffmpeg","/usr/local/bin/ffmpeg","/usr/bin/ffmpeg","/opt/local/bin/ffmpeg"]{paths.push(PathBuf::from(p));}
 paths.into_iter().find(|p|p.is_absolute()&&p.is_file()).map(|path|{let openh264=path.file_name().and_then(|n|n.to_str()).is_some_and(|n|n=="talk-ffmpeg"||n=="talk-ffmpeg.exe");Converter{path,openh264}})
}
fn command(executable:&Path)->Command{
 let mut c=Command::new(executable);
 c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).env_remove("FFREPORT");
 #[cfg(target_os="windows")]
 {use std::os::windows::process::CommandExt;c.creation_flags(0x08000000);}
 c
}
fn transcode(data:Vec<u8>,demuxer:&str,root:&Path,codec:&Converter)->Res<Vec<u8>>{
 let tmp=root.join(format!("talk-video-{}",Uuid::new_v4()));
 let mut builder=fs::DirBuilder::new();
 #[cfg(unix)]
 {use std::os::unix::fs::DirBuilderExt;builder.mode(0o700);}
 builder.create(&tmp).map_err(|_|"Cannot create private video workspace")?;
 let temporary=Temporary(tmp);let input=temporary.0.join("input");let output=temporary.0.join("output.mp4");
 fs::write(&input,data).map_err(|_|"Cannot stage video")?;
 let mut process=command(&codec.path);process.current_dir(&temporary.0).args(["-nostdin","-v","error","-max_alloc","134217728","-protocol_whitelist","file,pipe","-f",demuxer,"-threads","2"]);
 if demuxer=="mov"{process.args(["-enable_drefs","0","-use_absolute_path","0"]);}
 process.arg("-i").arg(&input).args(["-map","0:v:0","-map","0:a:0?","-sn","-dn","-vf","scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2","-pix_fmt","yuv420p","-threads","2"]);
 if codec.openh264{
  process.args(["-c:v","libopenh264","-profile:v","constrained_baseline","-b:v","1800k","-maxrate","2600k","-rc_mode","bitrate"]);
 }else{process.args(["-c:v","libx264","-preset","veryfast","-crf","24"]);}
 let mut child=process.args(["-c:a","aac","-b:a","128k","-movflags","+faststart","-fs","67108864","-f","mp4"])
  .arg(&output).spawn().map_err(|_|"Could not start local FFmpeg")?;
 let started=Instant::now();
 let status=loop{
  match child.try_wait(){Ok(Some(s))=>break s,Ok(None)=>{},Err(_)=>{let _=child.kill();let _=child.wait();return Err("Local FFmpeg failed".into());}}
  if started.elapsed()>Duration::from_secs(180){let _=child.kill();let _=child.wait();return Err("Local conversion timed out. Open the original.".into());}
  std::thread::sleep(Duration::from_millis(100));
 };
 let size=fs::metadata(&output).map(|m|m.len()).unwrap_or(0);
 // The size limit is not a substitute for a complete playable file.
 if !status.success()||size==0||size>=MAX_VIDEO as u64-1024*1024{return Err("Local conversion failed or exceeds the preview limit. Open the original.".into());}
 fs::read(output).map_err(|_|"Cannot read compatible video".into())
}
pub async fn load(core:&Core,id:&str,file_id:u64,compatible:bool)->Res<String>{
 let _load=VIDEO_LOADS.try_acquire().map_err(|_|"Two videos are already loading. Try again shortly.")?;
 let _slot=if compatible{
  if CONVERTING.compare_exchange(false,true,Ordering::AcqRel,Ordering::Acquire).is_err(){return Err("Another video is being converted. Try again shortly.".into());}
  Some(Slot)
 }else{None};
 let executable=if compatible{Some(converter().ok_or("Optional local video codec is unavailable. Use Video options to save and open in the system player, or install a trusted FFmpeg build.")?)}else{None};
 let data=bounded_body(fetch_file(core,id,file_id).await?,MAX_VIDEO).await?;
 let (demuxer,mime)=format(&data)?;
 let (data,mime)=if let Some(exe)=executable{
  let dir=std::env::temp_dir();
  let bytes=tauri::async_runtime::spawn_blocking(move||transcode(data,demuxer,&dir,&exe)).await.map_err(|_|"Local conversion interrupted")??;
  (bytes,"video/mp4")
 }else{(data,mime)};
 account(core,id)?;
 Ok(format!("data:{mime};base64,{}",STANDARD.encode(data)))
}
// Explicit user action: save a validated media file to Downloads, then let the
// operating system choose its registered player. No remote URL or credentials
// are passed to another process and no arbitrary filename/extension is accepted.
pub async fn save_for_system_player(window:&tauri::WebviewWindow,core:&Core,id:&str,file_id:u64)->Res<PathBuf>{
 let _load=VIDEO_LOADS.try_acquire().map_err(|_|"Two videos are already loading. Try again shortly.")?;
 let data=bounded_body(fetch_file(core,id,file_id).await?,MAX_VIDEO).await?;
 let (container,mime)=format(&data)?;
 let ext=match (container,mime){("mov","video/quicktime")=>"mov",("mov",_)=>"mp4",("matroska",_)=>"mkv",("avi",_)=>"avi",_=>return Err("Unsupported video container".into())};
 account(core,id)?;
 let dir=window.app_handle().path().download_dir().map_err(|_|"Downloads folder unavailable")?;
 fs::create_dir_all(&dir).map_err(|_|"Cannot create Downloads folder")?;
 let path=dir.join(format!("Talk-video-{}.{}",Uuid::new_v4(),ext));
 let mut options=fs::OpenOptions::new();options.write(true).create_new(true);
 #[cfg(unix)]
 {use std::os::unix::fs::OpenOptionsExt;options.mode(0o600);}
 use std::io::Write;
 let mut output=options.open(&path).map_err(|_|"Cannot create video download")?;
 if output.write_all(&data).is_err(){drop(output);let _=fs::remove_file(&path);return Err("Cannot save video".into());}
 Ok(path)
}
pub fn open_saved(path:&Path)->Res<()>{
 open::that(path).map_err(|_|"Video saved in Downloads; no system player could open it".into())
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn containers_are_restricted(){
  assert_eq!(format(b"\0\0\0\x18ftypqt  ").unwrap(),("mov","video/quicktime"));
  assert_eq!(format(b"\0\0\0\x18ftypisom").unwrap().1,"video/mp4");
  assert_eq!(format(b"RIFFxxxxAVI ").unwrap().0,"avi");
  assert!(format(b"#EXTM3U\nhttps://example.invalid").is_err());
 }
 #[test]fn compatible_fixture(){
  let Some(exe)=converter()else{assert!(std::env::var_os("TALK_RS_REQUIRE_FFMPEG").is_none(),"FFmpeg required for fixture");return;};
  let root=std::env::temp_dir();let dir=root.join(format!("talk-video-test-{}",Uuid::new_v4()));fs::create_dir(&dir).unwrap();let temp=Temporary(dir);
  let source=temp.0.join("hevc.mov");
  let fixture=std::env::var_os("TALK_RS_FIXTURE_FFMPEG").map(PathBuf::from).unwrap_or_else(||exe.path.clone());
  if std::env::var_os("TALK_RS_REQUIRE_BUNDLED_FFMPEG").is_some(){assert!(exe.openh264,"Optional codec CI must test the bundled build");}
  let result=command(&fixture).args(["-nostdin","-v","error","-f","lavfi","-i","color=c=blue:s=96x160:r=12:d=1","-c:v","libx265","-x265-params","pools=1:frame-threads=1","-tag:v","hvc1"]).arg(&source).status().unwrap();
  assert!(result.success(),"HEVC fixture generation failed");
  let output=transcode(fs::read(source).unwrap(),"mov",&temp.0,&exe).unwrap();
  assert_eq!(format(&output).unwrap().1,"video/mp4");
  assert!(output.windows(4).any(|v|v==b"avc1"));
  assert_eq!(fs::read_dir(&temp.0).unwrap().count(),1,"temporary files must be cleaned");
 }
}
