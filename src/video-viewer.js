"use strict";
const invoke=(cmd,args={})=>window.__TAURI__.core.invoke(cmd,args);
const player=document.getElementById("player");let closed=false;
const controller=window.RSVideo.mount(player,{load:compatible=>invoke("viewer_video",{compatible}),openSystem:()=>invoke("viewer_system_video").then(()=>{if(!closed)player.querySelector(".videoStatus").textContent="Video saved in Downloads and opened in system player.";}),alive:()=>!closed});
document.getElementById("file").onclick=()=>invoke("viewer_file").catch(e=>player.querySelector(".videoStatus").textContent=String(e));
document.getElementById("close").onclick=()=>invoke("viewer_close");
document.addEventListener("keydown",e=>{if(e.key==="Escape")void invoke("viewer_close");});
window.addEventListener("beforeunload",()=>{closed=true;controller.dispose();});
invoke("viewer_info").then(info=>{document.title=info.name;if(!closed)void controller.start(false);}).catch(e=>player.querySelector(".videoStatus").textContent=String(e));
