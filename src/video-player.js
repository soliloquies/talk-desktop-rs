"use strict";
// Shared player for the timeline and the bound, local secondary window.
let activePlayer=null;
new MutationObserver(()=>{if(activePlayer&&!activePlayer.alive())activePlayer.dispose();}).observe(document.documentElement,{childList:true,subtree:true});
window.RSVideo={stop(){activePlayer?.dispose();},mount(host,{load,alive=()=>host.isConnected,poster,openWindow}) {
 const status=document.createElement("div");status.className="videoStatus";status.setAttribute("role","status");
 const stage=document.createElement("div");stage.className="videoStage";
 const controls=document.createElement("div");controls.className="videoActions";
 const action=(label,fn,cls)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.className=cls||"";b.onclick=fn;return b;};
 let video=null,loading=false,serial=0,attemptedCompatible=false,thumbnail=null,timer=null,mediaUrl=null;
 const play=action("",()=>start(false),"playVideo");
 play.title="Play video";play.setAttribute("aria-label","Play video");
 const playGlyph=document.createElement("span");playGlyph.className="videoPlayGlyph";playGlyph.textContent="▶";playGlyph.setAttribute("aria-hidden","true");play.append(playGlyph);
 let posterRatio=16/9;
 function ratio(value){if(Number.isFinite(value)&&value>0){stage.style.setProperty("--video-ratio",String(value));stage.style.aspectRatio=String(value);}}
 ratio(posterRatio);
 const compatible=action("Compatible playback",()=>start(true),"compatibleVideo");
 stage.append(play);controls.append(compatible);
 if(openWindow)controls.append(action("Open player ↗",()=>{video?.pause();openWindow();},"openVideoWindow"));
 host.append(stage,status,controls);
 if(poster){
  thumbnail=document.createElement("img");thumbnail.alt="Video thumbnail";thumbnail.hidden=true;thumbnail.className="videoPoster";
  play.prepend(thumbnail);poster().then(data=>{if(data&&alive()&&thumbnail.isConnected){thumbnail.onload=()=>{if(thumbnail.naturalWidth&&thumbnail.naturalHeight){posterRatio=thumbnail.naturalWidth/thumbnail.naturalHeight;if(!video)ratio(posterRatio);}};thumbnail.src=data;thumbnail.hidden=false;}}).catch(()=>{});
 }
 const valid=n=>n===serial&&alive();
 function mediaSource(data){
  const match=/^data:(video\/[a-z0-9.+-]+);base64,/i.exec(data);
  if(!match)throw Error("Invalid video data");
  const encoded=data.slice(match[0].length),parts=[];
  // Bounded IPC payload; decode in small pieces rather than one large binary string.
  for(let i=0;i<encoded.length;i+=32768){
   const raw=atob(encoded.slice(i,i+32768)),bytes=new Uint8Array(raw.length);
   for(let j=0;j<raw.length;j++)bytes[j]=raw.charCodeAt(j);
   parts.push(bytes);
  }
  return URL.createObjectURL(new Blob(parts,{type:match[1]}));
 }
 function detach(){clearTimeout(timer);if(video){video.onerror=null;video.onloadedmetadata=null;video.onloadeddata=null;video.oncanplay=null;video.pause();video.removeAttribute("src");video.load();video=null;}if(mediaUrl){URL.revokeObjectURL(mediaUrl);mediaUrl=null;}}
 async function start(useCompatible){
  if(loading||!alive())return;
  if(activePlayer!==controller){activePlayer?.dispose();activePlayer=controller;}
  attemptedCompatible=useCompatible;const n=++serial;loading=true;play.disabled=compatible.disabled=true;
  detach();ratio(posterRatio);stage.replaceChildren(play);play.setAttribute("aria-busy","true");status.textContent=useCompatible?"Converting locally…":"Loading video…";
  try{
   const data=await load(useCompatible);if(!valid(n))return;
   video=document.createElement("video");video.controls=true;video.playsInline=true;video.preload="metadata";
   if(thumbnail?.src)video.poster=thumbnail.src;
   let failed=false;const fallback=()=>{if(failed||!valid(n))return;failed=true;clearTimeout(timer);if(!attemptedCompatible){loading=false;void start(true);}else{detach();stage.replaceChildren(play);status.textContent="Compatible video could not be decoded. Open or download the original.";play.removeAttribute("aria-busy");}};
   video.onerror=fallback;
   video.onloadedmetadata=()=>{if(!valid(n)||!video)return;const seconds=video.duration;
    const duration=Number.isFinite(seconds)?Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0"):"";
    if(video.readyState>=2)status.textContent=[useCompatible?"Compatible MP4":"Original video",duration].filter(Boolean).join(" · ");
    if(video.videoWidth&&video.videoHeight)ratio(video.videoWidth/video.videoHeight);
   };
   video.onloadeddata=video.oncanplay=()=>{if(!valid(n)||!video)return;clearTimeout(timer);video.onloadedmetadata?.();};
   stage.replaceChildren(video);play.removeAttribute("aria-busy");mediaUrl=mediaSource(data);video.src=mediaUrl;
   timer=setTimeout(()=>{if(video&&video.readyState<2)fallback();},15000);
   void video.play().catch(e=>{if(!valid(n))return;if(e?.name==="NotSupportedError")fallback();else if(e?.name==="NotAllowedError")status.textContent="Press play to start the video.";});
  }catch(e){if(valid(n)){detach();status.textContent=String(e);stage.replaceChildren(play);}}
  finally{if(valid(n)){loading=false;play.disabled=compatible.disabled=false;play.removeAttribute("aria-busy");}}
 }
 const controller={start,alive,dispose(){serial++;detach();loading=false;play.disabled=compatible.disabled=false;if(activePlayer===controller)activePlayer=null;if(alive()){stage.replaceChildren(play);status.textContent="";ratio(posterRatio);play.removeAttribute("aria-busy");}}};
 return controller;
}};
