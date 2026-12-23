// Startup diagnostics must never contain credentials, account metadata, paths from
// account files, error text from remote servers or arbitrary panic payloads.
use super::*;
use std::{io::Write,sync::atomic::{AtomicBool,Ordering}};
static STARTED:std::sync::OnceLock<Instant>=std::sync::OnceLock::new();
static READY:AtomicBool=AtomicBool::new(false);
static FATAL_SHOWN:AtomicBool=AtomicBool::new(false);
pub fn panic_hook(){
    record("panic");
    if !READY.load(Ordering::Relaxed){show_fatal();}
}
fn log_path()->PathBuf{
    std::env::temp_dir().join(format!("TalkDesktopRS-startup-{}.log",std::process::id()))
}
pub fn record(stage:&'static str){
    if stage=="process-start"{let _=STARTED.set(Instant::now());}
    if let Ok(mut file)=fs::OpenOptions::new().create(true).append(true).open(log_path()){
        let _=writeln!(file,"{} {}",env!("CARGO_PKG_VERSION"),stage);
    }
}
#[tauri::command]
pub fn ui_ready(window:tauri::WebviewWindow)->Res<u64>{
    main_only(&window)?;
    record("ui-ready");
    READY.store(true,Ordering::Relaxed);
    Ok(STARTED.get().map(|t|t.elapsed().as_millis().min(u64::MAX as u128) as u64).unwrap_or(0))
}
pub fn show_fatal(){
    if FATAL_SHOWN.swap(true,Ordering::Relaxed){return;}
    #[cfg(target_os="windows")]
    {
        // Native error reporting also works when WebView2 could not initialize.
        #[link(name="user32")]
        extern "system" {
            fn MessageBoxW(hwnd:isize,text:*const u16,caption:*const u16,flags:u32)->i32;
        }
        let text:Vec<u16>=format!("Talk Desktop RS could not start. Existing account data has not been reset.\nStartup diagnostic: {}",log_path().display()).encode_utf16().chain(Some(0)).collect();
        let caption:Vec<u16>="Talk Desktop RS".encode_utf16().chain(Some(0)).collect();
        unsafe { MessageBoxW(0,text.as_ptr(),caption.as_ptr(),0x10); }
    }
    #[cfg(not(target_os="windows"))]
    eprintln!("Talk Desktop RS could not start; see {}",log_path().display());
}
