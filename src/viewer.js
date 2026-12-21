"use strict";
const $=id=>document.getElementById(id),invoke=(cmd,args={})=>window.__TAURI__.core.invoke(cmd,args);
let zoom=1,loading=false,original=false,fit=true,drag=null,closed=false,baseWidth=0,baseHeight=0;
const img=$("image"),canvas=$("canvas");
function resize(){
 if(!baseWidth||!baseHeight)return;
 const ratio=Math.min(canvas.clientWidth/baseWidth,canvas.clientHeight/baseHeight,1);
 const factor=ratio*(fit?1:zoom);
 img.style.width=Math.round(baseWidth*factor)+"px";img.style.height=Math.round(baseHeight*factor)+"px";
 $("scale").textContent=fit?"Fit":Math.round(factor*100)+"%";
 $("minus").disabled=!fit&&zoom<=.1;$("plus").disabled=!fit&&zoom>=8;
}
img.onload=()=>{baseWidth=img.naturalWidth;baseHeight=img.naturalHeight;resize();};
function setImage(data){if(!closed&&data)img.src=data;}
async function originalImage(){
 if(loading||original)return;loading=true;$("original").disabled=true;$("status").textContent="Downloading original…";
 try{const data=await invoke("viewer_image",{original:true});if(closed)return;
 original=true;setImage(data);$("status").textContent="Original image · full resolution";}
 catch(e){$("status").textContent=String(e)+" — open in Nextcloud if needed."; }
 finally{loading=false;$("original").disabled=original;}
}
function changeZoom(delta){
 const ratio=baseWidth?Math.min(canvas.clientWidth/baseWidth,canvas.clientHeight/baseHeight,1):1;
 const old=fit?1:zoom;fit=false;zoom=Math.max(.1,Math.min(8,old*delta));resize();if(delta>1)originalImage();
}
$("plus").onclick=()=>changeZoom(1.25);$("minus").onclick=()=>changeZoom(.8);$("fit").onclick=()=>{fit=true;resize();};$("original").onclick=originalImage;
$("file").onclick=()=>invoke("viewer_file").catch(e=>$("status").textContent=String(e));$("close").onclick=()=>{closed=true;invoke("viewer_close").catch(()=>{});};
canvas.addEventListener("wheel",e=>{e.preventDefault();changeZoom(e.deltaY<0?1.25:.8);},{passive:false});
canvas.addEventListener("pointerdown",e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,left:canvas.scrollLeft,top:canvas.scrollTop};canvas.setPointerCapture(e.pointerId);canvas.classList.add("drag");});
canvas.addEventListener("pointermove",e=>{if(drag){canvas.scrollLeft=drag.left+drag.x-e.clientX;canvas.scrollTop=drag.top+drag.y-e.clientY;}});
for(const name of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(name,()=>{drag=null;canvas.classList.remove("drag");});
document.addEventListener("keydown",e=>{if(e.key==="Escape")$("close").click();if(e.key==="+"||e.key==="="){e.preventDefault();changeZoom(1.25);}if(e.key==="-"){e.preventDefault();changeZoom(.8);}if(e.key==="0"){fit=true;resize();}});
new ResizeObserver(resize).observe(canvas);
(async()=>{try{const m=await invoke("viewer_info");$("title").textContent=m.name;document.title=m.name;const data=await invoke("viewer_image",{original:false});if(!original&&!loading){setImage(data);$("status").textContent="Thumbnail · zoom in for original";}}catch(e){$("status").textContent=String(e)+" — try Original.";}})();
window.addEventListener("beforeunload",()=>{closed=true;img.removeAttribute("src");});
