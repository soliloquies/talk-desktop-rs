"use strict";
// One shared control surface. Playback adapter is currently the OS WebView;
// independent AVFoundation/Media Foundation rendering is a future adapter.
let activePlayer=null;
new MutationObserver(()=>{if(activePlayer&&!activePlayer.alive())activePlayer.dispose();}).observe(document.documentElement,{childList:true,subtree:true});
const svgNS="http://www.w3.org/2000/svg";
const glyphs={
 play:"M8 5l12 7-12 7z",pause:"M9 5v14M15 5v14",
 volume:"M3 9v6h4l5 4V5L7 9H3M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12",
 mute:"M3 9v6h4l5 4V5L7 9H3m13 1 5 5m0-5-5 5",
 full:"M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
 exit:"M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4",
 more:"M5 12h.01m7 0h.01m7 0h.01"
};
function icon(name){
 const s=document.createElementNS(svgNS,"svg");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");
 const p=document.createElementNS(svgNS,"path");p.setAttribute("d",glyphs[name]);p.setAttribute("stroke","currentColor");p.setAttribute("stroke-width","1.8");p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");p.setAttribute("fill",name==="play"?"currentColor":"none");s.append(p);return s;
}
function time(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return "—";
 const sec=Math.floor(seconds),h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=String(sec%60).padStart(2,"0");
 return h?h+":"+String(m).padStart(2,"0")+":"+s:m+":"+s;
}
window.RSVideo={stop(){activePlayer?.dispose();},mount(host,{load,alive=()=>host.isConnected,poster,openWindow,openSystem,release=()=>{}}) {
 const status=document.createElement("div");status.className="videoStatus";status.setAttribute("role","status");
 const stage=document.createElement("div");stage.className="videoStage";stage.tabIndex=0;stage.setAttribute("aria-label","Video player");
 const action=(label,fn,cls)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.className=cls||"";b.onclick=fn;return b;};
 const iconButton=(label,name,fn)=>{const b=action("",fn,"videoIcon");setIcon(b,label,name);return b;};
 function setIcon(b,label,name){if(b.dataset.glyph===name&&b.getAttribute("aria-label")===label)return;b.dataset.glyph=name;b.title=label;b.setAttribute("aria-label",label);b.replaceChildren(icon(name));}
 let video=null,loading=false,serial=0,attemptedCompatible=false,thumbnail=null,timer=null,mediaUrl=null,streamToken=null,hideTimer=null,posterRatio=16/9;
 const play=action("",()=>start(false),"playVideo");
 play.title="Play video";play.setAttribute("aria-label","Play video");
 const playGlyph=document.createElement("span");playGlyph.className="videoPlayGlyph";playGlyph.append(icon("play"));play.append(playGlyph);
 const durationBadge=document.createElement("span");durationBadge.className="videoDuration";durationBadge.hidden=true;play.append(durationBadge);
 function ratio(value){if(Number.isFinite(value)&&value>0){stage.style.setProperty("--video-ratio",String(value));stage.style.aspectRatio=String(value);}}
 ratio(posterRatio);
 const menu=document.createElement("div");menu.className="videoMenu";menu.hidden=true;
 const more=iconButton("Video options","more",()=>{menu.hidden=!menu.hidden;more.setAttribute("aria-expanded",String(!menu.hidden));reveal();});more.classList.add("videoMore");more.setAttribute("aria-expanded","false");
 const compatible=action("Compatible playback (optional codec)",()=>{closeMenu();void start(true);},"compatibleVideo");
 menu.append(compatible);
 if(openWindow)menu.append(action("Open separate player",()=>{closeMenu();video?.pause();openWindow();}));
 if(openSystem)menu.append(action("Save and open in system player",async()=>{closeMenu();video?.pause();try{await openSystem();}catch(e){if(alive())status.textContent=String(e);}}));
 function closeMenu(){menu.hidden=true;more.setAttribute("aria-expanded","false");}
 const bar=document.createElement("div");bar.className="videoControlBar";bar.hidden=true;
 const timeline=document.createElement("input");timeline.type="range";timeline.min="0";timeline.max="1000";timeline.step="1";timeline.value="0";timeline.disabled=true;timeline.className="videoTimeline";timeline.setAttribute("aria-label","Playback position");
 timeline.oninput=()=>{if(video&&Number.isFinite(video.duration)&&video.duration>0){video.currentTime=Number(timeline.value)*video.duration/1000;update();}};
 const line=document.createElement("div");line.className="videoControlRow";
 function toggle(){if(!video)return;if(video.paused){void video.play().catch(()=>{status.textContent="Press play to retry.";});}else video.pause();}
 const toggleBtn=iconButton("Play","play",toggle);
 const timerText=document.createElement("span");timerText.className="videoTime";timerText.textContent="— / —";
 const mute=iconButton("Mute","volume",()=>{if(video){video.muted=!video.muted;update();}});
 const volume=document.createElement("input");volume.type="range";volume.min="0";volume.max="1";volume.step=".05";volume.value="1";volume.className="videoVolume";volume.setAttribute("aria-label","Volume");
 volume.oninput=()=>{if(video){video.volume=Number(volume.value);video.muted=false;update();}};
 const speed=document.createElement("select");speed.className="videoSpeed";speed.setAttribute("aria-label","Playback speed");
 for(const rate of [.5,.75,1,1.25,1.5,2]){const option=document.createElement("option");option.value=String(rate);option.textContent=rate+"×";speed.append(option);}speed.value="1";speed.onchange=()=>{if(video)video.playbackRate=Number(speed.value);};
 async function fullscreen(){
  try{if(document.fullscreenElement===stage)await document.exitFullscreen();else if(stage.requestFullscreen)await stage.requestFullscreen();else throw Error("Fullscreen unavailable");}
  catch{if(openWindow){video?.pause();openWindow();}else status.textContent="Fullscreen is not available on this system.";}
 }
 const full=iconButton("Fullscreen","full",()=>void fullscreen());
 line.append(toggleBtn,timerText,mute,volume,speed,full);bar.append(timeline,line);
 function showPoster(){stage.replaceChildren(play,more,menu);bar.hidden=true;closeMenu();stage.classList.remove("videoPlaying","videoHideControls");}
 function reveal(){stage.classList.remove("videoHideControls");clearTimeout(hideTimer);if(video&&!video.paused)hideTimer=setTimeout(()=>{if(!menu.hidden||bar.contains(document.activeElement)||menu.contains(document.activeElement)||document.activeElement===more)return;stage.classList.add("videoHideControls");},2500);}
 function update(){
  if(!video)return;
  const duration=video.duration;
  if(Number.isFinite(duration)&&duration>0){durationBadge.textContent=time(duration);durationBadge.hidden=false;timeline.disabled=false;timeline.value=String(Math.round(1000*video.currentTime/duration));}
  else{timeline.disabled=true;timeline.value="0";}
  const pct=Number(timeline.value)/10;timeline.style.setProperty("--video-progress",pct+"%");
  timeline.setAttribute("aria-valuetext",time(video.currentTime)+" of "+time(duration));
  timerText.textContent=time(video.currentTime)+" / "+time(duration);
  setIcon(toggleBtn,video.paused?"Play":"Pause",video.paused?"play":"pause");
  setIcon(mute,video.muted||video.volume===0?"Unmute":"Mute",video.muted||video.volume===0?"mute":"volume");
  volume.value=String(video.volume);speed.value=String(video.playbackRate);
  setIcon(full,document.fullscreenElement===stage?"Exit fullscreen":"Fullscreen",document.fullscreenElement===stage?"exit":"full");
  stage.classList.toggle("videoPlaying",!video.paused);
 }
 stage.addEventListener("pointermove",reveal);stage.addEventListener("focusin",reveal);
 stage.addEventListener("focusout",()=>setTimeout(reveal,0));stage.addEventListener("fullscreenchange",update);
 stage.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!menu.hidden){closeMenu();more.focus();e.stopPropagation();return;}
  if(!video||e.target!==stage&&e.target!==video)return;
  if(e.key===" "){e.preventDefault();toggle();}
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();if(Number.isFinite(video.duration))video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+(e.key==="ArrowRight"?5:-5)));}
  reveal();
 });
 showPoster();host.append(stage,status);
 if(poster){
  thumbnail=document.createElement("img");thumbnail.alt="";thumbnail.hidden=true;thumbnail.className="videoPoster";
  play.prepend(thumbnail);poster().then(data=>{if(data&&alive()&&thumbnail.isConnected){thumbnail.onload=()=>{if(thumbnail.naturalWidth&&thumbnail.naturalHeight){posterRatio=thumbnail.naturalWidth/thumbnail.naturalHeight;if(!video)ratio(posterRatio);}};thumbnail.src=data;thumbnail.hidden=false;}}).catch(()=>{});
 }
 const valid=n=>n===serial&&alive();
 function releaseTicket(token){if(typeof token==="string"&&/^[a-f0-9]{32}$/.test(token))Promise.resolve(release(token)).catch(()=>{});}
 function mediaSource(data){
  if(data&&typeof data==="object"){
   const {url,token}=data;
   if(typeof token!=="string"||!(/^[a-f0-9]{32}$/).test(token)||typeof url!=="string"||!(/^http:\/\/127\.0\.0\.1:[0-9]{1,5}\/media\/[a-f0-9]{32}$/).test(url)||!url.endsWith("/"+token)){releaseTicket(token);throw Error("Invalid media stream");}
   streamToken=token;return url;
  }
  const match=/^data:(video\/[a-z0-9.+-]+);base64,/i.exec(data);
  if(!match)throw Error("Invalid video data");
  const encoded=data.slice(match[0].length),parts=[];
  for(let i=0;i<encoded.length;i+=32768){
   const raw=atob(encoded.slice(i,i+32768)),bytes=new Uint8Array(raw.length);
   for(let j=0;j<raw.length;j++)bytes[j]=raw.charCodeAt(j);
   parts.push(bytes);
  }
  return URL.createObjectURL(new Blob(parts,{type:match[1]}));
 }
 function detach(){
  clearTimeout(timer);clearTimeout(hideTimer);
  if(video){const old=video;video=null;old.onerror=old.onloadedmetadata=old.onloadeddata=old.oncanplay=old.ontimeupdate=old.onplay=old.onpause=old.onended=old.onvolumechange=old.onratechange=null;old.pause();old.removeAttribute("src");old.load();}
  if(mediaUrl){if(mediaUrl.startsWith("blob:"))URL.revokeObjectURL(mediaUrl);mediaUrl=null;}
  if(streamToken){releaseTicket(streamToken);streamToken=null;}
 }
 async function start(useCompatible){
  if(loading||!alive())return;
  if(activePlayer!==controller){activePlayer?.dispose();activePlayer=controller;}
  attemptedCompatible=useCompatible;const n=++serial;loading=true;play.disabled=compatible.disabled=true;
  detach();ratio(posterRatio);showPoster();play.setAttribute("aria-busy","true");status.textContent=useCompatible?"Converting locally…":"Loading video…";
  try{
   const data=await load(useCompatible);if(!valid(n)){releaseTicket(data?.token);return;}
   video=document.createElement("video");video.controls=false;video.playsInline=true;video.preload="metadata";video.tabIndex=0;video.setAttribute("aria-label","Video");
   if(thumbnail?.src)video.poster=thumbnail.src;
   let failed=false;
   const fallback=()=>{if(failed||!valid(n))return;failed=true;clearTimeout(timer);if(!attemptedCompatible){loading=false;void start(true);}else{detach();showPoster();status.textContent="Video cannot be decoded. Use video options to open or download the original.";play.removeAttribute("aria-busy");}};
   video.onerror=()=>{if(video?.error?.code===2){detach();showPoster();status.textContent="Stream interrupted. Retry or download the original.";return;}fallback();};
   video.onloadedmetadata=()=>{if(!valid(n)||!video)return;if(video.videoWidth&&video.videoHeight)ratio(video.videoWidth/video.videoHeight);update();};
   video.onloadeddata=video.oncanplay=()=>{if(!valid(n)||!video)return;clearTimeout(timer);status.textContent="";video.onloadedmetadata?.();};
   video.ontimeupdate=video.onvolumechange=video.onratechange=update;
   video.onplay=video.onpause=video.onended=()=>{update();reveal();};
   video.onclick=toggle;
   bar.hidden=false;stage.replaceChildren(video,bar,more,menu);closeMenu();reveal();update();play.removeAttribute("aria-busy");mediaUrl=mediaSource(data);video.src=mediaUrl;
   timer=setTimeout(()=>{if(valid(n)&&video&&video.readyState<2){detach();showPoster();status.textContent="Video loading timed out. Retry or download the original.";}},60000);
   void video.play().catch(e=>{if(!valid(n))return;if(e?.name==="NotSupportedError")fallback();else if(e?.name==="NotAllowedError"){status.textContent="Press play to start the video.";update();}});
  }catch(e){if(valid(n)){detach();status.textContent=String(e);showPoster();}}
  finally{if(valid(n)){loading=false;play.disabled=compatible.disabled=false;play.removeAttribute("aria-busy");}}
 }
 const controller={start,alive,dispose(){serial++;detach();loading=false;play.disabled=compatible.disabled=false;if(activePlayer===controller)activePlayer=null;if(alive()){showPoster();status.textContent="";ratio(posterRatio);play.removeAttribute("aria-busy");}}};
 return controller;
}};
