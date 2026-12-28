"use strict";
(()=>{
 const root=document.documentElement;
 const platform=navigator.userAgentData?.platform||navigator.platform||"";
 root.dataset.platform=/mac/i.test(platform)?"mac":/win/i.test(platform)?"windows":"other";
 const nativeWindow=window.__TAURI__?.window?.getCurrentWindow?.();
 const windows=root.dataset.platform==="windows"&&!!nativeWindow;
 if(windows)root.dataset.customFrame="true";
 // Controls are present inside each full-window surface, including modal workspaces.
 if(windows){
  let maximized=false;
  const slots=[...document.querySelectorAll(".windowControlSlot")];
  const maximizeButtons=[];
  async function syncMaximized(){try{maximized=await nativeWindow.isMaximized();for(const b of maximizeButtons){b.textContent=maximized?"❐":"□";b.title=maximized?"Restore window":"Maximize";b.setAttribute("aria-label",b.title);}}catch{}}
  const run=fn=>()=>{Promise.resolve().then(fn).catch(()=>{});};
  for(const slot of slots){
   const drag=make("div",null,"windowDrag");drag.setAttribute("data-tauri-drag-region","");drag.setAttribute("aria-hidden","true");
   const min=button("−",run(()=>nativeWindow.minimize()),"windowButton","Minimize");
   const max=button("□",run(async()=>{await nativeWindow.toggleMaximize();await syncMaximized();}),"windowButton","Maximize");
   const close=button("×",run(()=>nativeWindow.close()),"windowButton windowClose","Close window");
   for(const b of [min,max,close])b.setAttribute("aria-label",b.title);
   maximizeButtons.push(max);slot.append(drag,min,max,close);slot.hidden=false;
  }
  void syncMaximized();window.addEventListener("resize",()=>void syncMaximized());
  // Native resize operation, not JavaScript window sizing. Disable while maximized.
  function edge(e){const n=5,x=e.clientX,y=e.clientY;const v=y<n?"North":y>=innerHeight-n?"South":"",h=x<n?"West":x>=innerWidth-n?"East":"";return v+h;}
  document.addEventListener("pointermove",e=>{root.dataset.resizeEdge=maximized?"":edge(e);},true);
  document.addEventListener("pointerleave",()=>{root.dataset.resizeEdge="";});
  document.addEventListener("pointerdown",e=>{
   if(maximized||e.button!==0)return;
   const direction=edge(e);if(!direction)return;
   e.preventDefault();e.stopImmediatePropagation();
   void nativeWindow.startResizeDragging(direction).catch(()=>{});
  },true);
 }
 // Preview uses the same theme and wallpaper variables as chat. Older presets keep their keys.
 const select=$("chatWallpaper"),strength=$("wallpaperStrength"),status=$("wallpaperStatus"),file=$("wallpaperFile");
 const choices=document.querySelector(".wallpaperChoices");
 const presets=[["meadow","Meadow"],["ocean","Ocean"],["night","Orbit"],["sand","Soft Sand"],["carbon","Carbon"],["plain","Plain"],["gradient","Gradient"]];
 let custom=setting("customWallpaper","");
 const allowed=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
 if(!allowed.test(custom))custom="";
 function applyWallpaper(){
  const raw=Number(setting("wallpaperStrength","100"));const value=Number.isFinite(raw)?Math.min(100,Math.max(0,raw)):100;
  root.style.setProperty("--wallpaper-strength",String(value)+"%");
  root.style.setProperty("--custom-wallpaper",custom?'url("'+custom+'")':"none");
  strength.value=String(value);
  for(const b of choices.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.preset===root.dataset.wallpaper));
  if(root.dataset.wallpaper==="custom"&&!custom)status.textContent="Choose a local PNG, JPEG or WebP image.";
 }
 for(const [key,label] of presets){
  const b=button(null,()=>{select.value=key;select.dispatchEvent(new Event("change",{bubbles:true}));},"wallpaperChoice");
  b.dataset.preset=key;b.setAttribute("aria-pressed","false");const swatch=make("span",null,"wallpaperSwatch");swatch.setAttribute("aria-hidden","true");b.append(swatch,make("span",label));choices.append(b);
 }
 strength.addEventListener("input",()=>{storeSetting("wallpaperStrength",strength.value);applyWallpaper();});
 let fileRevision=0;
 file.addEventListener("change",async()=>{
  const r=++fileRevision,f=file.files?.[0];if(!f)return;
  if(!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>1500000){status.textContent="Choose a PNG, JPEG or WebP under 1.5 MB.";file.value="";return;}
  try{
   const image=await createImageBitmap(f);if(image.width*image.height>16000000){image.close();throw Error("Image too large");}image.close();
   const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f);});
   if(r!==fileRevision)return;
   if(typeof data!=="string"||!allowed.test(data))throw Error("Invalid image");
   // Handle quota failures explicitly; never upload the local image.
   localStorage.setItem("talkrs.customWallpaper",data);custom=data;
   select.value="custom";select.dispatchEvent(new Event("change",{bubbles:true}));status.textContent="Custom wallpaper saved locally.";
  }catch{if(r===fileRevision)status.textContent="Could not save the image. Try a smaller supported image.";}
  finally{if(r===fileRevision)file.value="";}
 });
 select.addEventListener("change",()=>{if(select.value!=="custom")status.textContent="";applyWallpaper();});
 window.RSFullHeight={applyWallpaper};applyWallpaper();
})();
