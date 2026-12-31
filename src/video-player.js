"use strict";
// Shared player for the timeline and the bound, local secondary window.
let activePlayer=null;
new MutationObserver(()=>{if(activePlayer&&!activePlayer.alive())activePlayer.dispose();}).observe(document.documentElement,{childList:true,subtree:true});
window.RSVideo={stop(){activePlayer?.dispose();},mount(host,{load,alive=()=>host.isConnected,poster,openWindow}) {
 const status=document.createElement("div");status.className="videoStatus";status.setAttribute("role","status");
 const stage=document.createElement("div");stage.className="videoStage";
 const controls=document.createElement("div");controls.className="videoActions";
 const action=(label,fn,cls)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.className=cls||"";b.onclick=fn;return b;};
 let video=null,loading=false,serial=0,attemptedCompatible=false,thumbnail=null,timer=null;
 const play=action("▶ Play video",()=>start(false),"playVideo");
 const compatible=action("Compatible playback",()=>start(true),"compatibleVideo");
 stage.append(play);controls.append(compatible);
 if(openWindow)controls.append(action("Open player ↗",()=>{video?.pause();openWindow();},"openVideoWindow"));
 host.append(stage,status,controls);
 if(poster){
  thumbnail=document.createElement("img");thumbnail.alt="Video thumbnail";thumbnail.hidden=true;thumbnail.className="videoPoster";
  play.prepend(thumbnail);poster().then(data=>{if(data&&alive()&&thumbnail.isConnected){thumbnail.src=data;thumbnail.hidden=false;}}).catch(()=>{});
 }
 const valid=n=>n===serial&&alive();
 function detach(){clearTimeout(timer);if(video){video.onerror=null;video.onloadedmetadata=null;video.pause();video.removeAttribute("src");video.load();video=null;}}
 async function start(useCompatible){
  if(loading||!alive())return;
  if(activePlayer!==controller){activePlayer?.dispose();activePlayer=controller;}
  attemptedCompatible=useCompatible;const n=++serial;loading=true;play.disabled=compatible.disabled=true;
  detach();stage.replaceChildren(play);status.textContent=useCompatible?"Converting locally…":"Loading video…";
  try{
   const data=await load(useCompatible);if(!valid(n))return;
   video=document.createElement("video");video.controls=true;video.playsInline=true;video.preload="metadata";
   if(thumbnail?.src)video.poster=thumbnail.src;
   const fallback=()=>{if(!valid(n))return;clearTimeout(timer);if(!attemptedCompatible){loading=false;void start(true);}else{detach();stage.replaceChildren(play);status.textContent="Compatible video could not be decoded. Open or download the original.";}};
   video.onerror=fallback;
   video.onloadedmetadata=()=>{if(!valid(n))return;clearTimeout(timer);const seconds=video.duration;
    const duration=Number.isFinite(seconds)?Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0"):"";
    status.textContent=[useCompatible?"Compatible MP4":"Original video",duration].filter(Boolean).join(" · ");
    if(video.videoWidth&&video.videoHeight)stage.style.aspectRatio=String(video.videoWidth)+" / "+String(video.videoHeight);
   };
   stage.replaceChildren(video);video.src=data;timer=setTimeout(()=>{if(video&&video.readyState===0)fallback();},15000);void video.play().catch(()=>{});
  }catch(e){if(valid(n)){status.textContent=String(e);stage.replaceChildren(play);}}
  finally{if(valid(n)){loading=false;play.disabled=compatible.disabled=false;}}
 }
 const controller={start,alive,dispose(){serial++;detach();loading=false;play.disabled=compatible.disabled=false;if(activePlayer===controller)activePlayer=null;if(alive()){stage.replaceChildren(play);status.textContent="";stage.style.removeProperty("aspect-ratio");}}};
 return controller;
}};
