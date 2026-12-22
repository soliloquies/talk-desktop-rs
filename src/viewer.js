"use strict";
const $=id=>document.getElementById(id),invoke=(cmd,args={})=>window.__TAURI__.core.invoke(cmd,args);
const img=$("image"),canvas=$("canvas");
let zoom=1,x=0,y=0,w=0,h=0,frame=0,loading=false,original=false,closed=false,drag=null,gestureScale=1;
function clamp(){const mx=Math.max(0,(w*zoom-canvas.clientWidth)/2),my=Math.max(0,(h*zoom-canvas.clientHeight)/2);x=Math.max(-mx,Math.min(mx,x));y=Math.max(-my,Math.min(my,y));}
function paint(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;clamp();img.style.transform="translate(-50%,-50%) translate("+x+"px,"+y+"px) scale("+zoom+")";$("scale").textContent=Math.abs(zoom-1)<.001?"Fit":Math.round(zoom*100)+"%";$("minus").disabled=zoom<=.25;$("plus").disabled=zoom>=8;});}
function resize(){if(!img.naturalWidth||!img.naturalHeight)return;const fit=Math.min(Math.max(1,canvas.clientWidth-28)/img.naturalWidth,Math.max(1,canvas.clientHeight-100)/img.naturalHeight);w=img.naturalWidth*fit;h=img.naturalHeight*fit;img.style.width=w+"px";img.style.height=h+"px";paint();}
img.onload=resize;
async function originalImage(){if(loading||original||closed)return;loading=true;$("original").disabled=true;$("status").textContent="Downloading original…";try{const data=await invoke("viewer_image",{original:true});if(closed)return;original=true;img.src=data;$("status").textContent="Original image · full resolution";}catch(e){$("status").textContent=String(e)+" — open in Nextcloud if needed.";}finally{loading=false;$("original").disabled=original;}}
function changeZoom(factor,cx,cy){const rect=canvas.getBoundingClientRect();const px=(cx??rect.left+rect.width/2)-rect.left-rect.width/2,py=(cy??rect.top+rect.height/2)-rect.top-rect.height/2;const next=Math.max(.25,Math.min(8,zoom*factor)),ratio=next/zoom;x=px-(px-x)*ratio;y=py-(py-y)*ratio;zoom=next;clamp();paint();if(zoom>1.04)void originalImage();}
function fit(){zoom=1;x=y=0;paint();}
$("plus").onclick=()=>changeZoom(1.2);$("minus").onclick=()=>changeZoom(1/1.2);$("fit").onclick=fit;$("original").onclick=originalImage;$("file").onclick=()=>invoke("viewer_file").catch(e=>$("status").textContent=String(e));
canvas.addEventListener("wheel",e=>{e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);changeZoom(Math.exp(-Math.max(-140,Math.min(140,delta))*(e.ctrlKey?.006:.0025)),e.clientX,e.clientY);},{passive:false});
canvas.addEventListener("gesturestart",e=>{e.preventDefault();gestureScale=1;},{passive:false});
canvas.addEventListener("gesturechange",e=>{e.preventDefault();if(e.scale>0){changeZoom(e.scale/gestureScale,e.clientX,e.clientY);gestureScale=e.scale;}},{passive:false});
canvas.addEventListener("gestureend",e=>e.preventDefault(),{passive:false});
canvas.addEventListener("dblclick",e=>{if(zoom>1.01)fit();else changeZoom(2,e.clientX,e.clientY);});
canvas.addEventListener("pointerdown",e=>{if(e.button!==0)return;drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,x,y};canvas.setPointerCapture(e.pointerId);canvas.classList.add("drag");});
canvas.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId){x=drag.x+e.clientX-drag.sx;y=drag.y+e.clientY-drag.sy;clamp();paint();}});
for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,()=>{drag=null;canvas.classList.remove("drag");});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!closed){closed=true;invoke("viewer_close").catch(()=>{});}else if(e.key==="+"||e.key==="="){e.preventDefault();changeZoom(1.2);}else if(e.key==="-"){e.preventDefault();changeZoom(1/1.2);}else if(e.key==="0"){fit();}});
new ResizeObserver(resize).observe(canvas);
(async()=>{try{const m=await invoke("viewer_info");document.title=m.name;img.alt=m.name;const data=await invoke("viewer_image",{original:false});if(!closed&&!original){img.src=data;if(!loading)$("status").textContent="Thumbnail · zoom in for original";}}catch(e){$("status").textContent=String(e)+" — try Original.";}})();
window.addEventListener("beforeunload",()=>{closed=true;img.removeAttribute("src");});
