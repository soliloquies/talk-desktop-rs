"use strict";
const $=id=>document.getElementById(id),M=window.TalkModel;
const timings=new M.TimingSamples(),timedCommands=new Set(["accounts","list_rooms","get_messages","messages_since","send_message","history_search","indexed_history_search","shared_page","message_context","image_data"]);
const invoke=(name,args={})=>{
 if(!timedCommands.has(name))return window.__TAURI__.core.invoke(name,args);
 const start=performance.now();return window.__TAURI__.core.invoke(name,args).then(result=>{timings.add(name,performance.now()-start);return result;});
};
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
const button=(text,action,cls,title)=>{const b=make("button",text,cls);b.type="button";if(title)b.title=title;b.onclick=action;return b};
const fail=e=>typeof e==='string'?e:String(e?.message||e), notice=s=>{$("notice").textContent=s||""};
let accounts=[],selected=null,token=null,generation=0,loginId=null,loginRun=0,filter="all",context=null,signature="",oldest=null,canOlder=true;
let offlineRoom=false,historyWindow=false,followLatest=true,manualScrollUntil=0,historyJump=null,deleteRequest=null;
const offlineError=e=>fail(e)==="Network or TLS connection failed";
function setOfflineRoom(value){offlineRoom=value;document.documentElement.dataset.offlineRoom=String(value);$("message").disabled=value;$("attachment").disabled=value;renderPending();}
const roomSyncTimes=new Map();
let allMessages=new Map(),busyByGeneration=new Set(),roomsByAccount=new Map(),errors=new Map(),caps=new Map(),drafts=new Map(),pendingSends=new Map();
const currentAccount=()=>accounts.find(a=>a.id===selected),room=()=> (roomsByAccount.get(selected)||[]).find(r=>r.token===token),roomName=r=>r?.displayName||r?.name||"Conversation";
const nowRoom=()=>({id:selected,token,g:generation});
const current=c=>c.g===generation&&c.id===selected&&c.token===token;
const roomKey=(a,t)=>a+"|"+t;
const enabled=feature=>!caps.has(selected)||caps.get(selected).includes(feature);
function storeSetting(k,v){try{localStorage.setItem("talkrs."+k,v)}catch{}}
function setting(k,defaultValue){try{return localStorage.getItem("talkrs."+k)??defaultValue}catch{return defaultValue}}
let nativeTheme;
const darkQuery=matchMedia("(prefers-color-scheme: dark)");
function applyTheme(){const t=setting("theme","system");if(nativeTheme!==t){nativeTheme=t;void invoke("set_ui_theme",{theme:["light","dark"].includes(t)?t:"system"}).catch(()=>{});}document.documentElement.dataset.theme=t==="system"?(darkQuery.matches?"dark":"light"):t;document.documentElement.dataset.density=setting("density","comfortable")==="compact"?"compact":"comfortable";document.documentElement.dataset.bubbles=setting("bubbles","true")==="false"?"false":"true";const size=setting("chatTextSize","14");document.documentElement.dataset.chatSize=["13","14","16","18"].includes(size)?size:"14";const wallpaper=setting("chatWallpaper","meadow");document.documentElement.dataset.wallpaper=["meadow","ocean","night","plain","gradient","sand","carbon","custom"].includes(wallpaper)?wallpaper:"meadow";window.RSFullHeight?.applyWallpaper();}
darkQuery.addEventListener?.("change",applyTheme);applyTheme();
const avatarCache=new M.MediaCache(),imageFailures=new Map(),pendingImages=new Map(),imageQueue=[];let activeImages=0,roomObserver=null,messageObserver=null;
function imageRequest(key,args){
 const cached=avatarCache.get(key);if(cached!==undefined)return Promise.resolve(cached);
 if((imageFailures.get(key)||0)>Date.now())return Promise.resolve(null);
 if(pendingImages.has(key))return pendingImages.get(key).promise;
 if(!accounts.some(a=>a.id===args.id)||imageQueue.length>=128)return Promise.resolve(null);
 let resolve;const promise=new Promise(r=>{resolve=r;});const job={key,args,resolve,promise,cancelled:false};pendingImages.set(key,job);imageQueue.push(job);pumpImages();return promise;
}
function cancelImageJob(job){job.cancelled=true;job.resolve(null);if(pendingImages.get(job.key)===job)pendingImages.delete(job.key);}
function cancelQueuedMedia(){for(let i=imageQueue.length-1;i>=0;i--){const job=imageQueue[i];if(job.args.kind==="preview"||job.args.kind==="user_avatar"){cancelImageJob(job);imageQueue.splice(i,1);}}}
function clearMedia(id){
 if(id===selected)window.RSVideo?.stop();
 const belongs=k=>k==="p:"+id||k.startsWith("u:"+id+"|")||k.startsWith("a:"+id+"|")||k.startsWith("f:"+id+":");
 for(const key of avatarCache.keys())if(belongs(key))avatarCache.delete(key);
 for(const key of imageFailures.keys())if(belongs(key))imageFailures.delete(key);
 for(const job of pendingImages.values())if(job.args.id===id)cancelImageJob(job);
 for(let i=imageQueue.length-1;i>=0;i--)if(imageQueue[i].cancelled)imageQueue.splice(i,1);
}
function pumpImages(){while(activeImages<4&&imageQueue.length){const job=imageQueue.shift();if(job.cancelled||!accounts.some(a=>a.id===job.args.id)){if(pendingImages.get(job.key)===job)pendingImages.delete(job.key);job.resolve(null);continue;}activeImages++;invoke("image_data",job.args).catch(()=>null).then(v=>{
 const valid=!job.cancelled&&accounts.some(a=>a.id===job.args.id);
 if(valid&&v)avatarCache.set(job.key,v);
 else if(valid){imageFailures.set(job.key,Date.now()+60000);if(imageFailures.size>150)imageFailures.delete(imageFailures.keys().next().value);}
 if(pendingImages.get(job.key)===job)pendingImages.delete(job.key);job.resolve(valid?v:null);
 }).finally(()=>{activeImages--;pumpImages();});}}
function avatarTone(element,key){let h=0;for(const ch of String(key||""))h=(Math.imul(h,31)+ch.codePointAt(0))>>>0;element.dataset.avatarTone=String(h%6);}
function avatar(element,id,t,name){
 avatarTone(element,t||name);
 element.dataset.avatarKey=roomKey(id,t);element.replaceChildren(document.createTextNode(name.slice(0,2).toUpperCase()));
 if(!id||!t)return;
 imageRequest("a:"+roomKey(id,t),{id,kind:"avatar",token:t,fileId:null}).then(data=>{
  if(!data||!element.isConnected||element.dataset.avatarKey!==roomKey(id,t))return;const img=make("img");img.alt="";img.src=data;element.replaceChildren(img);
 });
}
function profileAvatar(element,a){
 const key="p:"+a.id;avatarTone(element,a.id);element.replaceChildren(document.createTextNode(a.username.slice(0,2).toUpperCase()));
 const cached=avatarCache.get(key);if(cached!==undefined){const img=make("img");img.alt="";img.src=cached;element.replaceChildren(img);return;}
 imageRequest(key,{id:a.id,kind:"profile",token:null,fileId:null}).then(data=>{if(!data||!element.isConnected)return;const img=make("img");img.alt="";img.src=data;element.replaceChildren(img);});
}
function hostLabel(a){try{return new URL(a.server).host;}catch{return a.server;}}
function renderRail(){
 window.RSWorkspace?.hideAccountHint();
 const rail=$("accountRail"),scroll=rail.scrollTop; const focused=rail.contains(document.activeElement)?document.activeElement.dataset.accountId:null;
 $("accountRail").replaceChildren(...accounts.map(a=>{
   const b=button(null,()=>selectAccount(a.id),"avatarAccount"+(a.id===selected?" active":""));
   const av=make("span",null,"profileAvatar");profileAvatar(av,a);b.append(av);
   b.dataset.accountId=a.id;
   b.setAttribute("aria-pressed",String(a.id===selected));
   const count=(roomsByAccount.get(a.id)||[]).reduce((v,r)=>v+Number(r.unreadMessages||0),0);
   if(count)b.append(make("span",count>99?"99+":count,"badge"));
   const status=errors.has(a.id)?"Connection unavailable":roomsByAccount.has(a.id)?"Synced":"Waiting for sync";
   b.setAttribute("aria-label",a.username+" · "+hostLabel(a)+" · "+status);
   b.setAttribute("aria-describedby","accountHint");
   window.RSWorkspace?.bindAccountHint(b,a,status);
   b.addEventListener("contextmenu",e=>{e.preventDefault();window.RSWorkspace?.hideAccountHint();$("manage").click();window.RSWorkspace?.settingsPage("accounts");});
   return b;
 }));
 rail.scrollTop=scroll;if(focused)Array.from(rail.children).find(b=>b.dataset.accountId===focused)?.focus({preventScroll:true});
}
const dateOf=x=>new Date(Number(x||0)*1000);
function shortTime(x){if(!x)return "";const d=dateOf(x);return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):d.toLocaleDateString([],{month:"short",day:"numeric"});}
function renderRooms(){
 const accountId=selected;roomObserver?.disconnect();const callbacks=new WeakMap();roomObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){roomObserver.unobserve(entry.target);callbacks.get(entry.target)?.();}}},{root:$("rooms"),rootMargin:"200px"}):null;const query=$("search").value;const items=M.visible(roomsByAccount.get(selected)||[],filter,query);
 const content=[];let section="";for(const r of items){
   const group=r.isFavorite?"Favorites":"Other conversations";if(filter==="all"&&group!==section){section=group;content.push(make("div",group,"roomSection"));}
   const b=button(null,()=>selectRoom(r.token),"room"+(r.token===token?" active":"")+(Number(r.unreadMessages)>0?" unseen":""));b.setAttribute("aria-current",r.token===token?"true":"false");
   const av=make("span",roomName(r).slice(0,2).toUpperCase(),"avatar");avatarTone(av,r.token||roomName(r));b.append(av);
   const body=make("span",null,"roomBody"),line=make("span",null,"roomLine");
   
   line.append(make("span",roomName(r),"roomName"),make("span",shortTime(r.lastActivity),"stamp"));
   body.append(line,make("span",M.preview(r.lastMessage)||"No messages","preview"));b.append(body);
   if(Number(r.unreadMessages)>0)b.append(make("span",r.unreadMessages>99?"99+":r.unreadMessages,"unread"));
   // Only request avatars for visible rows, in bounded batches.
   if(roomObserver){callbacks.set(b,()=>avatar(av,accountId,r.token,roomName(r)));roomObserver.observe(b);}
   else avatar(av,accountId,r.token,roomName(r));
   content.push(b);
 }
 const scroll=$("rooms").scrollTop;
 $("rooms").replaceChildren(...(content.length?content:[make("p",selected?"No matching conversations":"No connected accounts","noRooms")]));$("rooms").scrollTop=scroll;
 if(!token)renderHome();
 const a=currentAccount();$("accountTitle").textContent=a?.username||"No account";$("accountTitle").title=a?.server||"";$("accountHost").textContent=a?hostLabel(a):"";$("accountHost").title=a?.server||"";
 $("connection").textContent=selected?(errors.get(selected)||"Connected · syncing"):"Not connected";
 $("statusDot").className="dot"+(selected?(errors.has(selected)?" error":" online"):"");$("newRoom").disabled=!a;$("fullTalk").disabled=!a;
 if(room()){ $("star").replaceChildren(window.RSIcon("star"),document.createTextNode(room().isFavorite?"Remove from favorites":"Add to favorites"));$("star").classList.toggle("active",!!room().isFavorite); }
}
function renderHome(){
 if(token)return;const a=currentAccount(),pane=$("messages"),app=document.querySelector(".app");if(!a){app.dataset.workspace="empty";return;}
 if($("home").getAttribute("aria-current")!=="page"){app.dataset.workspace="empty";pane.replaceChildren(make("div","Select a conversation","empty emptyConversation"));return;}
 app.dataset.workspace="home";
 const rows=M.visible(roomsByAccount.get(a.id)||[],"all","");
 const panel=make("section",null,"homePanel");panel.append(make("h2","Home"),make("p",a.username+" · "+hostLabel(a),"homeAccount"));
 const unread=rows.reduce((n,r)=>n+Number(r.unreadMessages||0),0);const summary=make("div",null,"homeSummary");summary.append(make("strong",String(unread)),make("span","Unread messages"));panel.append(summary);const quick=make("div",null,"homeQuick");for(const [label,id] of [["Calendar","calendarNav"],["Archived","archiveNav"],["Settings","workspaceSettings"]])quick.append(button(label,()=>$(id).click()));panel.append(quick);
 const recent=rows.slice().sort((a,b)=>Number(b.lastActivity||0)-Number(a.lastActivity||0)).slice(0,7);
 if(recent.length){panel.append(make("h3","Recent conversations"));const list=make("div",null,"homeRecent");
 for(const r of recent){const b=button(null,()=>{if(selected===a.id)selectRoom(r.token);},"homeRoom");const av=make("span",roomName(r).slice(0,2).toUpperCase(),"avatar");avatarTone(av,r.token||roomName(r));b.append(av);const desc=make("span",null,"homeRoomText");desc.append(make("strong",roomName(r)),make("small",M.preview(r.lastMessage)||"No messages"));b.append(desc);if(Number(r.unreadMessages)>0)b.append(make("span",r.unreadMessages>99?"99+":r.unreadMessages,"unread"));list.append(b);}
 panel.append(list);}else panel.append(make("p","No conversations yet."));
 pane.replaceChildren(panel);
}
async function loadCaps(id){try{const c=await invoke("server_capabilities",{id});const f=c?.capabilities?.spreed?.features;if(Array.isArray(f))caps.set(id,f);if(selected===id){window.TalkExtras?.refresh();if(token)renderMessages();updateReceipts();}}catch{}}
let roomRefresh=null,roomRefreshAgain=false;
async function refreshRooms(fresh=true){
 if(roomRefresh){if(fresh)roomRefreshAgain=true;return roomRefresh;}
 roomRefresh=(async()=>{do{roomRefreshAgain=false;await fetchRooms(fresh);fresh=true;}while(roomRefreshAgain);})();
 try{await roomRefresh;}finally{roomRefresh=null;}
}
async function fetchRooms(fresh){
 const order=[...accounts].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected));
 await M.boundedEach(order,4,async a=>{
   if(!accounts.some(x=>x.id===a.id))return;
   const previous=roomsByAccount.get(a.id),previousError=errors.get(a.id);
   const unread=rows=>(rows||[]).reduce((n,r)=>n+Number(r.unreadMessages||0),0);
   try{
    const data=await invoke("list_rooms",{id:a.id,fresh});if(!accounts.some(x=>x.id===a.id)||!Array.isArray(data))return;
    roomsByAccount.set(a.id,data);errors.delete(a.id);if(fresh)roomSyncTimes.set(a.id,Date.now());if(selected===a.id&&token&&!data.some(r=>r.token===token)){saveDraft();resetRoom();}
   }catch(e){if(!accounts.some(x=>x.id===a.id))return;errors.set(a.id,offlineError(e)&&previousError?.startsWith("Offline · saved ")?previousError:fail(e));if(offlineError(e)){if(!roomsByAccount.has(a.id))try{const snap=await invoke("cached_rooms",{id:a.id});if(accounts.some(x=>x.id===a.id)&&Array.isArray(snap?.data)&&!roomsByAccount.has(a.id)){roomsByAccount.set(a.id,snap.data);errors.set(a.id,"Offline · saved "+new Date(snap.at*1000).toLocaleString());}}catch{}}else{if(/HTTP (401|403|404)|API error (401|403|404)/.test(fail(e))){clearMedia(a.id);void invoke("clear_cache",{id:a.id}).catch(()=>{});}roomsByAccount.delete(a.id);if(selected===a.id){saveDraft();resetRoom();}}}
   if(!accounts.some(x=>x.id===a.id))return;
   const updated=roomsByAccount.get(a.id),error=errors.get(a.id);
   if(unread(previous)!==unread(updated)||previousError!==error)renderRail();
   if(selected===a.id&&(previousError!==error||JSON.stringify(previous)!==JSON.stringify(updated))){renderRooms();updateReceipts();if(token)renderMessages();}
 });

}
function markActiveRoom(){window.TalkExtras?.refresh();const r=room();if(r){document.querySelector(".app").dataset.workspace="chat";window.RSWorkspace?.updateNav(filter);$("roomTitle").textContent=roomName(r);$("threadStatus").textContent=(r.hasCall?"Call in progress · ":"")+(r.type===1?"Direct message":"Conversation");$("star").replaceChildren(window.RSIcon("star"),document.createTextNode(r.isFavorite?"Remove from favorites":"Add to favorites"));avatar($("headerAvatar"),selected,token,roomName(r));$("infoHeading").textContent=roomName(r);$("infoName").textContent=roomName(r);$("infoDescription").textContent=r.description||"";$("roomNotify").value=String(r.notificationLevel??0);$("notifySetting").hidden=!enabled("notification-levels");}}
function saveDraft(){if(selected&&token&&!context)drafts.set(roomKey(selected,token),$("message").value);}
function clearContext(){context=null;$("composeContext").hidden=true;updateComposeAction();}
function updateComposeAction(){const label=context?.mode==="edit"?"Save edit":"Send message";$("sendButton").title=label;$("sendButton").setAttribute("aria-label",label);}
function editableMessage(m){return !offlineRoom&&!historyWindow&&enabled("edit-messages")&&M.canEdit(m,currentAccount(),room());}
function restoreEditDraft(){const input=$("message");input.value=drafts.get(roomKey(selected,token))||"";input.dataset.multiline=String(input.value.includes("\n"));}
const editSaves=new Set();
function resetRoom(stopSignal=true){cancelQueuedMedia();messageObserver?.disconnect();window.TalkCalendar?.close();historyJump=null;deleteRequest=null;if($("deleteDialog").open)$("deleteDialog").close();window.RSWorkspace?.closeMenus();stopTyping();clearTyping();window.TalkExtras?.close();reportReading(null,null,false);syncTicks=0;hideEmoji();generation++;token=null;document.querySelector(".app").dataset.workspace="empty";followLatest=true;manualScrollUntil=0;timelineResize?.disconnect();if(stopSignal)invoke("select_signal_room",{id:null,token:null,g:generation}).catch(()=>{});offlineRoom=false;document.documentElement.dataset.offlineRoom="false";$("message").disabled=false;$("message").readOnly=false;$("cancelContext").disabled=false;$("attachment").disabled=false;allMessages=new Map();oldest=null;canOlder=true;historyWindow=false;signature="";clearContext();$("infoPanel").hidden=true;resetDetail();$("chatSearch").hidden=true;$("messageSearch").value="";notice("");$("composer").hidden=true;clearDraftPreviews();$("attachmentQueue").replaceChildren();$("attachmentQueue").hidden=true;$("dropTarget").hidden=true;$("headerActions").hidden=true;$("headerAvatar").dataset.avatarKey="";$("headerAvatar").textContent="RS";$("roomTitle").textContent="Conversations";$("threadStatus").textContent="Select a conversation";$("messages").replaceChildren(make("div",selected?"Choose a conversation to begin.":"Add an account to get started.","empty"));$("jumpBottom").hidden=true;}
function selectAccount(id){if(selected===id)return;saveDraft();selected=id;resetRoom();renderRail();renderRooms();loadCaps(id);refreshRooms();}
function selectRoom(t){if(token===t){followLatest=true;manualScrollUntil=0;if(historyWindow)$("jumpBottom").click();else pinLatest();return;}saveDraft();resetRoom(false);token=t;markActiveRoom();invoke("select_signal_room",nowRoom()).catch(()=>{});$("composer").hidden=false;$("headerActions").hidden=false;$("message").value=drafts.get(roomKey(selected,t))||"";$("message").dataset.multiline=$("message").value.includes("\n")?"true":"false";$("messages").replaceChildren(make("p","Loading messages…","empty"));renderRooms();refreshMessages({force:true});renderAttachments();renderPending();reportReading();$("message").focus();}
function contextMessage(m,mode){
 if(editSaves.has(roomKey(selected,token)))return;
 if(mode==="edit"){
  if(!editableMessage(m))return;
  if(!context||context.mode!=="edit")drafts.set(roomKey(selected,token),$("message").value);
 }else if(context?.mode==="edit")restoreEditDraft();
 context={mode,id:Number(m.id),message:M.text(m)};$("composeContext").hidden=false;$("contextText").textContent=(mode==="edit"?"Editing: ":"Reply to "+(m.actorDisplayName||"message")+": ")+M.text(m);
 if(mode==="edit"){$("message").value=M.editText(m);$("message").dataset.multiline=String($("message").value.includes("\n"));}updateComposeAction();$("message").focus({preventScroll:true});
}
const previewCallbacks=new WeakMap();
function previewImage(a,file){return imageRequest("f:"+a+":"+file.id,{id:a,kind:"preview",token:null,fileId:file.id});}
function showViewer(a,file){invoke("open_image_window",{id:a,fileId:file.id,name:file.name}).catch(e=>notice(fail(e)));}
function isVideo(file){return /^video\//.test(file.mime)||(!/^audio\//.test(file.mime)&&/\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(file.name));}
function renderAttachment(file,a){
 const card=make("div",null,"attachmentCard");
 const image=/^image\//.test(file.mime)||/\.(png|jpe?g|webp|gif|heic|heif|avif)$/i.test(file.name);
 if(image){
  card.classList.add("imageAttachment");
  const thumb=button(null,()=>showViewer(a,file),"imageThumb","View "+file.name);thumb.setAttribute("aria-label","View "+file.name);
  const img=make("img");img.alt="Thumbnail of "+file.name;img.hidden=true;const placeholder=make("span","View image","thumbPlaceholder");
  thumb.append(img,placeholder);card.append(thumb);
  // Keep the reserved 210px timeline height stable, but fit the card width to
  // decoded portrait/square media instead of surrounding it with panel-colored bars.
  img.addEventListener("load",()=>{
   if(!img.isConnected||!img.naturalWidth||!img.naturalHeight)return;
   const width=Math.max(96,Math.min(320,Math.round(210*img.naturalWidth/img.naturalHeight)));
   card.style.setProperty("--image-preview-width",width+"px");
   card.dataset.previewReady="true";
   img.hidden=false;placeholder.hidden=true;
  });
  const load=()=>previewImage(a,file).then(data=>{if(data&&img.isConnected)img.src=data;});
  if(messageObserver){previewCallbacks.set(card,load);messageObserver.observe(card);}else load();
 }
 if(isVideo(file)){
  card.classList.add("videoAttachment");
  const c=nowRoom();
  window.RSVideo.mount(card,{
   load:compatible=>compatible?invoke("video_file",{id:a,fileId:file.id,compatible:true}):invoke("video_stream",{id:a,fileId:file.id}),
   release:token=>invoke("release_video_stream",{token}),
   alive:()=>current(c)&&card.isConnected,
   poster:()=>new Promise(resolve=>{const load=()=>previewImage(a,file).then(resolve);if(messageObserver){previewCallbacks.set(card,load);messageObserver.observe(card);}else load();}),
   openSystem:()=>invoke("open_system_video",{id:a,fileId:file.id}).then(()=>{if(current(c))notice("Video saved in Downloads and opened in system player.");}),
   openWindow:()=>invoke("open_video_window",{id:a,fileId:file.id,name:file.name}).catch(e=>notice(fail(e)))
  });
 }
 if(!isVideo(file)&&(/^audio\//.test(file.mime)||/\.(m4a|ogg|webm|mp3|wav)$/i.test(file.name))){const play=button("▶",async()=>{const c=nowRoom();play.disabled=true;try{const data=await invoke("audio_file",{id:a,fileId:file.id});if(!current(c)||!card.isConnected)return;const audio=make("audio");audio.controls=true;audio.src=data;play.replaceWith(audio);void audio.play().catch(()=>{});}catch(e){if(current(c))notice(fail(e));play.disabled=false;}},"playAudio","Play audio");play.setAttribute("aria-label","Play audio");const voice=make("div",null,"voiceRow");voice.append(play,make("span","Voice / audio","voiceCaption"));card.append(voice);}
 const tools=make("div",null,"attachmentTools");const download=button(null,()=>{const c=nowRoom();invoke("download_file",{id:a,fileId:file.id,name:file.name}).then(path=>{if(current(c))notice("Saved: "+path)}).catch(e=>{if(current(c))notice(fail(e))})}, "downloadAttachment", "Download "+file.name);download.setAttribute("aria-label","Download "+file.name);download.append(window.RSIcon("download"));const open=button(null,()=>invoke("open_file",{id:a,fileId:file.id}).catch(e=>notice(fail(e))),"fileOpen","Open "+file.name+" in browser");open.setAttribute("aria-label","Open "+file.name+" in browser");open.append(window.RSIcon("file"),make("span",file.name),window.RSIcon("external"));tools.append(open,download);card.append(tools);return card;
}
const emojis=["👍","❤️","😂","🎉","😮","😢","👎"];
async function messageAction(m,action,value){
 const c=nowRoom();try{const result=await invoke("chat_action",{id:c.id,token:c.token,messageId:Number(m.id),action,value:value??null});if(!current(c))return;
 if(action==="delete")allMessages.delete(Number(m.id));else if(result?.id)allMessages.set(Number(result.id),result);
 signature="";renderMessages({force:false});await refreshMessages({force:true});
 }catch(e){if(current(c))notice(fail(e))}
}
// Native WebViews can suppress window.confirm; a real in-app dialog has
// explicit cancellation, server acknowledgement and retryable errors.
function requestDelete(m){
 if(!token||offlineRoom||$("deleteDialog").open)return;
 deleteRequest={c:nowRoom(),m};$("deletePreview").textContent=M.preview(m).slice(0,400);
 $("deleteStatus").textContent="";$("confirmDelete").disabled=false;$("cancelDelete").disabled=false;$("deleteDialog").showModal();
}
$("cancelDelete").onclick=()=>{$("deleteDialog").close();deleteRequest=null;};
$("deleteDialog").addEventListener("cancel",e=>{if($("confirmDelete").disabled)e.preventDefault();else deleteRequest=null;});
async function acquireTimeline(c,valid){
 while(current(c)&&valid()&&busyByGeneration.has(c.g))await new Promise(r=>setTimeout(r,50));
 if(!current(c)||!valid())return false;busyByGeneration.add(c.g);return true;
}
function mergeMessage(m){M.mergeMessage(allMessages,m);}
$("confirmDelete").onclick=async()=>{
 const req=deleteRequest;if(!req||!current(req.c))return;const {c,m}=req;
 $("confirmDelete").disabled=true;$("cancelDelete").disabled=true;$("deleteStatus").textContent="Deleting…";
 if(!await acquireTimeline(c,()=>deleteRequest===req))return;
 try{
  const result=await invoke("chat_action",{id:c.id,token:c.token,messageId:Number(m.id),action:"delete",value:null});
  if(!current(c)||deleteRequest!==req)return;
  allMessages.set(Number(m.id),{id:Number(m.id),timestamp:m.timestamp,messageType:"comment_deleted",message:"Message deleted"});
  if(result?.id&&!historyWindow)mergeMessage(result);
  signature="";renderMessages({force:true});$("deleteDialog").close();deleteRequest=null;notice("Message deleted.");
 }catch(e){if(current(c)&&deleteRequest===req){const error=fail(e);$("deleteStatus").textContent=/HTTP 400|API error 400/.test(error)?"Server refused deletion (the message may be outside its deletion time limit). "+error:/HTTP 403|API error 403/.test(error)?"Deletion not permitted by server. "+error:error;$("confirmDelete").disabled=false;$("cancelDelete").disabled=false;}}
 finally{releaseTimeline(c);}
};
function openMessageLink(url){invoke("open_message_link",{url}).catch(e=>notice(fail(e)));}
function setReceipt(el,m){const state=M.receipt(m,room(),caps.get(selected)?.includes("chat-read-status")===true&&!offlineRoom);el.textContent=state==="read"?"✓✓":"✓";el.classList.toggle("read",state==="read");el.title=state==="read"?"Read by participants sharing read status":"Sent to server · read status not confirmed";el.setAttribute("aria-label",el.title);}
function updateReceipts(){if(!token)return;for(const el of $("messages").querySelectorAll(".receipt"))setReceipt(el,{id:Number(el.dataset.messageId)});}
function makeMessage(m,prev){
 const mine=M.own(m,currentAccount(),room()),system=M.isSystem(m);
 if(system||m.messageType==="comment_deleted"){const n=make("div",M.text(m)||"Message deleted","message system");n.dataset.mid=String(m.id);return n;}
 const grouped=prev&&!M.isSystem(prev)&&prev.actorId===m.actorId&&prev.actorType===m.actorType&&Number(m.timestamp)-Number(prev.timestamp)<300;
 const el=make("article",null,"message"+(mine?" mine":"")+(grouped?" grouped":""));el.dataset.mid=String(m.id);
 if(!grouped){const meta=make("div",null,"meta");if(!mine)meta.append(make("strong",m.actorDisplayName||m.actorId||"Participant"));el.append(meta);
 const av=make("span",(m.actorDisplayName||m.actorId||"?").slice(0,2).toUpperCase(),"messageAvatar");avatarTone(av,m.actorId||m.actorDisplayName);el.append(av);
 const a=currentAccount(),c=nowRoom();const load=()=>{if(!current(c)||!av.isConnected)return;if(mine&&a)profileAvatar(av,a);else if(m.actorType==="users"&&m.actorId){imageRequest("u:"+c.id+"|"+m.actorId,{id:c.id,kind:"user_avatar",token:m.actorId,fileId:null}).then(data=>{if(data&&av.isConnected&&current(c)){const image=make("img");image.src=data;image.alt="";av.replaceChildren(image);}});}else if(Number(room()?.type)===1)avatar(av,c.id,c.token,m.actorDisplayName||"?");};
 if(messageObserver){previewCallbacks.set(av,load);messageObserver.observe(av);}else queueMicrotask(load);
 }
 const bubble=make("div",null,"bubble");
 if(m.parent){const p=m.parent;const pid=Number(p.id),available=Number.isSafeInteger(pid)&&pid>0&&!p.deleted;const q=available?button(null,()=>openHistoryMessage(pid),"quote quoteJump","Show original message"):make("div",null,"quote");if(available)q.setAttribute("aria-label","Show original message");q.append(make("strong",p.actorDisplayName||"Reply"),make("div",M.preview(p)||"Message"));bubble.append(q);}
 const files=M.files(m);let text=M.text(m);
 if(files.length)for(const f of files){if(text.trim()===f.name)text="";}
 if(text)window.TalkRich.render(text,bubble,m.markdown!==false,openMessageLink);for(const file of files)bubble.append(renderAttachment(file,selected));const location=locationCard(m,nowRoom());if(location)bubble.append(location);
 const threadId=M.threadRoot(m);if(caps.get(selected)?.includes("threads")&&threadId){const thread=button((m.threadTitle||m.metaData?.threadTitle||"Thread")+(Number(m.threadReplies)>0?" · "+m.threadReplies+" replies":""),()=>window.TalkExtras?.viewThread(threadId),"threadBadge");bubble.append(thread);}
 const poll=M.pollId(m);if(poll)bubble.append(button("View poll",()=>window.TalkExtras?.viewPoll(poll)));
 if(!text&&!files.length&&!poll&&!location)bubble.append(document.createTextNode("[Unsupported message type]"));el.append(bubble);
 if(text&&text.length<=80&&!text.includes("\n")&&!files.length&&!m.parent&&!threadId&&!poll&&!location&&!bubble.querySelector("pre"))bubble.classList.add("shortBubble");
 const time=make("div",dateOf(m.timestamp).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})+(m.lastEditTimestamp?" · edited":"")+(m.silent?" · silent":""),"messageTime");if(mine){const receipt=make("span",null,"receipt");receipt.dataset.messageId=String(m.id);setReceipt(receipt,m);time.append(receipt);}bubble.append(time);
 const actions=make("div",null,"messageActions");
 
 const actionIcon=(name,icon,fn,cls)=>{const b=button(null,fn,cls,name);b.setAttribute("aria-label",name);b.append(window.RSIcon(icon));return b;};
 actions.append(actionIcon("Reply","reply",()=>contextMessage(m,"reply")));
 if(!offlineRoom&&enabled("reactions"))actions.append(actionIcon("React","smile",()=>window.TalkExtras?.reactionPanel(m)));
 if(editableMessage(m))actions.append(actionIcon("Edit","edit",()=>contextMessage(m,"edit")));
 actions.append(actionIcon("Message options","more",()=>window.TalkExtras?.messageOptions(m)));
 if(mine&&enabled("delete-messages"))actions.append(actionIcon("Delete","trash",()=>requestDelete(m), "danger"));
 const reactions=make("div",null,"reactions");for(const [emoji,count] of Object.entries(m.reactions||{})){if(typeof count!=="number"||count<=0)continue;const own=(m.reactionsSelf||[]).includes(emoji);const b=button(emoji+" "+count,()=>window.TalkExtras?.reactionPanel(m,emoji),"reaction"+(own?" own":""));b.title="View reactions";b.disabled=offlineRoom;reactions.append(b);}if(reactions.childElementCount)el.append(reactions);
 el.append(actions);return el;
}
function nearBottom(){const p=$("messages");return p.scrollHeight-p.scrollTop-p.clientHeight<90}
function pinLatest(){if(!token||historyWindow||!followLatest)return;const p=$("messages");p.scrollTop=p.scrollHeight;$("jumpBottom").hidden=true;}
const timelineResize=typeof ResizeObserver==="function"?new ResizeObserver(()=>{if(followLatest&&!historyWindow){pinLatest();reportReading();}}):null;
function observeTimeline(){if(!timelineResize)return;timelineResize.disconnect();const pane=$("messages");timelineResize.observe(pane);for(const n of pane.children)timelineResize.observe(n);}
function userScroll(){followLatest=false;manualScrollUntil=Date.now()+1200;}

function renderMessages({force=false,prepend=false}={}){
 const renderStart=performance.now(),pane=$("messages");
 const query=$("messageSearch").value.trim().toLowerCase(),now=Date.now()/1000;
 const list=[...allMessages.values()].sort((a,b)=>Number(a.id)-Number(b.id)).filter(m=>!M.isTimelineMutation(m)&&!(Number(m.expirationTimestamp)>0&&Number(m.expirationTimestamp)<=now)&&(!query||M.preview(m).toLowerCase().includes(query)));
 // Compare before reading layout. A reconciliation fetch is not a request to rebuild identical DOM.
 const nextSig=JSON.stringify([query,canOlder,historyWindow,offlineRoom,caps.get(selected),room()?.actorType,room()?.actorId,room()?.readOnly,allMessages.size>0,list]);if(signature===nextSig&&!force)return;signature=nextSig;
 const wasBottom=followLatest&&!historyWindow,oldHeight=pane.scrollHeight,oldTop=pane.scrollTop;
 const paneTop=pane.getBoundingClientRect().top,anchor=(prepend||!wasBottom)?[...pane.querySelectorAll("[data-mid]")].find(n=>n.getBoundingClientRect().bottom>paneTop):null,anchorId=anchor?.dataset.mid,anchorOffset=anchor?anchor.getBoundingClientRect().top-paneTop:0;
 messageObserver?.disconnect();messageObserver=window.IntersectionObserver?new IntersectionObserver((entries,observer)=>{for(const entry of entries){if(entry.isIntersecting&&entry.target.isConnected){observer.unobserve(entry.target);previewCallbacks.get(entry.target)?.();}}},{root:$("messages"),rootMargin:"120px"}):null;const nodes=[];if(historyWindow)nodes.push(make("div","Browsing older history · return to latest to send or resume live chat","historyBanner"));if(canOlder&&allMessages.size)nodes.push(button("Load earlier messages",()=>{followLatest=false;refreshMessages({older:true});},"older"));
 let prev=null,day="";for(const m of list){const date=dateOf(m.timestamp).toDateString();if(date!==day){nodes.push(make("div",dateOf(m.timestamp).toLocaleDateString([],{year:"numeric",month:"short",day:"numeric"}),"dateDivider"));day=date;prev=null;}nodes.push(makeMessage(m,prev));prev=m;}
 if(!list.length)nodes.push(make("div",query?"No matches in loaded messages.":"No messages yet.","empty"));pane.replaceChildren(...nodes);renderPending(false);
 if(prepend||!wasBottom){const retained=anchorId?pane.querySelector('[data-mid="'+anchorId+'"]'):null;if(retained)pane.scrollTop+=retained.getBoundingClientRect().top-paneTop-anchorOffset;else pane.scrollTop=prepend?Math.max(0,oldTop+pane.scrollHeight-oldHeight):oldTop;}
 else pinLatest();observeTimeline();
 $("jumpBottom").hidden=!historyWindow&&followLatest&&nearBottom();timings.add("timeline_render",performance.now()-renderStart);
}
let syncTicks=0;
const queuedSync=new Map(),queuedOlder=new Set();
function releaseTimeline(c){
 busyByGeneration.delete(c.g);
 const next=queuedSync.get(c.g);queuedSync.delete(c.g);
 const older=queuedOlder.delete(c.g);
 if(older&&current(c)&&!historyJump&&!offlineRoom&&oldest&&canOlder){if(next!==undefined)queuedSync.set(c.g,next);queueMicrotask(()=>{if(current(c))void refreshMessages({older:true});});return;}
 if(next!==undefined&&current(c)&&!historyJump&&!historyWindow)queueMicrotask(()=>{if(current(c))void refreshMessages({force:next,urgent:true});});
}
async function refreshMessages({older=false,force=false,urgent=false}={}){
 if(!selected||!token||historyJump||(historyWindow&&!older)||(older&&(offlineRoom||!oldest||!canOlder)))return;
 const c=nowRoom();if(busyByGeneration.has(c.g)){
  if(older)queuedOlder.add(c.g);else if(force||urgent)queuedSync.set(c.g,Boolean(force||queuedSync.get(c.g)));
  return;
 }busyByGeneration.add(c.g);
 try{
  const markRead=!older&&document.hasFocus()&&nearBottom();const last=allMessages.size?Math.max(...allMessages.keys()):0;const incremental=!offlineRoom&&!older&&!force&&last>0&&++syncTicks%5!==0;
  const response=incremental?await invoke("messages_since",{id:c.id,token:c.token,after:last,markRead}):await invoke("get_messages",{id:c.id,token:c.token,before:older?oldest:null,markRead});if(!current(c))return;const data=incremental?response:response?.items;if(!Array.isArray(data))throw Error("Unexpected message response");
  if(offlineRoom){allMessages.clear();signature="";notice("");setOfflineRoom(false);}if(!incremental&&(older||!allMessages.size)){oldest=response.next??null;canOlder=oldest!==null;}
  // Reconcile newest page, including server-side deletes, while preserving loaded older history.
  if(!incremental&&!older&&data.length){const min=Math.min(...data.map(x=>Number(x.id)));const max=Math.max(...data.map(x=>Number(x.id)));const ids=new Set(data.map(x=>Number(x.id)));for(const k of allMessages.keys())if(k>=min&&k<=max&&!ids.has(k))allMessages.delete(k);}
  for(const m of [...data].sort((a,b)=>Number(a.id)-Number(b.id)))mergeMessage(m);
  if(incremental&&data.length>=50&&data.some(m=>Number(m.id)>last)){syncTicks=0;if(!queuedSync.has(c.g))queuedSync.set(c.g,false);}
  // Retain a bounded viewport without discarding the older page just fetched.
  if(allMessages.size>1000){const sorted=[...allMessages.keys()].sort((a,b)=>a-b);if(older){historyWindow=true;for(const k of sorted.slice(1000))allMessages.delete(k);}else{for(const k of sorted.slice(0,allMessages.size-1000))allMessages.delete(k);oldest=Math.min(...allMessages.keys());canOlder=true;}}
  renderMessages({prepend:older});reportReading();
 }catch(e){if(current(c)){if(offlineError(e)){setOfflineRoom(true);canOlder=false;try{if(!allMessages.size){const snap=await invoke("cached_messages",{id:c.id,token:c.token});if(!current(c))return;if(Array.isArray(snap?.data)){for(const m of [...snap.data].sort((a,b)=>Number(a.id)-Number(b.id)))mergeMessage(m);notice("Offline · saved "+new Date(snap.at*1000).toLocaleString());}else notice("Offline · no saved history");}else notice("Offline · showing last loaded messages");signature="";renderMessages({force:true});}catch{if(current(c))notice("Offline · saved history unavailable");}}else if(/HTTP (401|403|404)|API error (401|403|404)/.test(fail(e))){clearMedia(c.id);void invoke("clear_cache",{id:c.id}).catch(()=>{});allMessages.clear();signature="";setOfflineRoom(true);canOlder=false;renderMessages({force:true});notice(fail(e));}else notice(fail(e));}}
 finally{releaseTimeline(c);}
}
function highlightMessage(id){const target=$("messages").querySelector('[data-mid="'+id+'"]');if(!target)return false;followLatest=false;manualScrollUntil=0;target.scrollIntoView({block:"center"});$("jumpBottom").hidden=false;target.classList.add("highlightMessage");setTimeout(()=>target.classList.remove("highlightMessage"),1800);return true;}
async function openHistoryMessage(id){
 if(!token||!Number.isSafeInteger(id)||id<=0)return;
 const c=nowRoom(),job={c,id};historyJump=job;notice("Locating message…");
 const active=()=>historyJump===job&&current(c);
 if(!await acquireTimeline(c,active))return;
 try{
  // Even a loaded target may be hidden by the local search filter.
  if(allMessages.has(id)){$("messageSearch").value="";signature="";renderMessages({force:true});if(highlightMessage(id)){notice("");return;}}
  const d=await invoke("message_context",{id:c.id,token:c.token,messageId:id});if(!active())return;
  if(!Array.isArray(d?.items)||!d.items.some(m=>Number(m.id)===id))throw Error("Message is no longer available on this server.");
  historyWindow=true;followLatest=false;manualScrollUntil=0;allMessages=new Map();for(const m of [...d.items].sort((a,b)=>Number(a.id)-Number(b.id)))mergeMessage(m);
  oldest=d.next??null;canOlder=oldest!==null;$("messageSearch").value="";signature="";renderMessages({force:true});
  if(!highlightMessage(id))throw Error("Message is no longer visible (deleted or expired).");
  reportReading();notice("");
 }catch(e){if(active())notice("Could not locate message: "+fail(e));}finally{if(historyJump===job)historyJump=null;releaseTimeline(c);}
}
async function reloadAccounts(id,reportReady=false){
 accounts=await invoke("accounts");if(id)selected=id;else if(!accounts.some(a=>a.id===selected))selected=accounts[0]?.id||null;resetRoom();renderRail();renderRooms();if(reportReady){const native=await invoke("ui_ready");if(Number.isFinite(native)&&native>0)timings.add("process_ui_ready",native);timings.add("webview_ui_ready",performance.now());}if(selected)loadCaps(selected);await refreshRooms();
}
async function changeRoom(action,value=null){
 if(!token)return;const c=nowRoom();try{await invoke("room_action",{id:c.id,token:c.token,action,value});if(current(c)){if(action==="unread"){saveDraft();resetRoom();}await refreshRooms();markActiveRoom();}}
 catch(e){if(current(c))notice(fail(e))}
}
let detailMode="shared",detailSerial=0,historySerial=0,sharedObserver=null;
function disconnectShared(){sharedObserver?.disconnect();sharedObserver=null;}
function lazyShared(node,fn){if(!window.IntersectionObserver){fn();return;}if(!sharedObserver)sharedObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){sharedObserver?.unobserve(entry.target);previewCallbacks.get(entry.target)?.();}},{root:document.querySelector(".infoBody"),rootMargin:"160px"});previewCallbacks.set(node,fn);sharedObserver.observe(node);}
function resetDetail(){disconnectShared();detailMode="shared";detailSerial++;historySerial++;$("sharedContent").replaceChildren();$("sideHistoryResults").replaceChildren();$("sideHistoryQuery").value="";historyDates.clear();$("members").replaceChildren();}
function detailActive(c,seq){return current(c)&&seq===detailSerial&&!$("infoPanel").hidden;}
function detailTab(mode){detailSerial++;if(mode!==detailMode){historySerial++;if(mode==="history")$("sideHistoryResults").replaceChildren();}disconnectShared();detailMode=mode;for(const [m,b,p] of [["shared","detailShared","sharedPane"],["history","detailHistory","historyPane"],["members","detailMembers","membersPane"]]){$(b).setAttribute("aria-pressed",String(m===mode));$(p).hidden=m!==mode;}}
const shareTypes=[["media","Media"],["file","Files"],["voice","Voice messages"],["audio","Audio"],["link","Links"],["recording","Call recordings"],["location","Locations"],["deckcard","Deck cards"],["other","Other shared items"]];
function sizeLabel(size){return size>0?(size>=1048576?(size/1048576).toFixed(1)+" MB":Math.max(1,Math.round(size/1024))+" KB"):"";}
function dateControls(root){return RSHistory.dateControls(root);}
function locationCard(m,c){
 const p=M.location(m);if(!p)return null;
 const box=make("div",null,"locationCard"),map=make("div",null,"mapPreview");map.hidden=true;
 const link=button("Open map ↗",()=>openMessageLink(M.mapLink(p)),"sideMore");
 const load=button("Load map preview",async()=>{if(!current(c))return;load.disabled=true;load.textContent="Loading map…";try{
   const v=await invoke("map_preview",{id:c.id,latitude:p.lat,longitude:p.lon});if(!current(c)||!box.isConnected)return;
   const img=make("img");img.alt="Map of shared location";img.src=v.image;const pin=make("span","●","mapPin");pin.style.left=v.x+"%";pin.style.top=v.y+"%";map.replaceChildren(img,pin);map.hidden=false;load.hidden=true;
 }catch(e){if(current(c)&&box.isConnected){load.textContent="Retry map preview";notice(fail(e));}}finally{load.disabled=false;}},"sideMore","Load a map tile from OpenStreetMap (shares approximate area with the map provider)");
 const attribution=button("© OpenStreetMap contributors",()=>openMessageLink("https://www.openstreetmap.org/copyright"),"mapAttribution");
 box.append(make("strong",p.name),map,make("div",p.lat.toFixed(5)+", "+p.lon.toFixed(5),"locationCoordinates"),load,link,attribution);return box;
}
function attachSharedJump(row,m,c){
 const id=Number(m.id);if(!Number.isSafeInteger(id)||id<=0)return;
 const jump=()=>{if(current(c))void openHistoryMessage(id);};
 const menu=make("div",null,"sharedContext");menu.hidden=true;menu.append(button("Show in chat",()=>{menu.hidden=true;jump();},"sideMore"));
 const action=button("⋯",()=>{menu.hidden=!menu.hidden;},"sharedMenu","Show in chat actions");action.setAttribute("aria-label","Shared item actions");
 row.addEventListener("contextmenu",e=>{e.preventDefault();menu.hidden=false;menu.querySelector("button").focus();});
 row.addEventListener("keydown",e=>{if(e.key==="Escape")menu.hidden=true;});
 row.addEventListener("focusout",e=>{if(!row.contains(e.relatedTarget))menu.hidden=true;});
 row.append(action,menu);
}
function sharedRow(m,type,c){const files=M.files(m),row=make("div",null,"sharedRow");const location=locationCard(m,c);if(location){row.append(location,make("small",shortTime(m.timestamp)));attachSharedJump(row,m,c);return row;}if(!files.length){const summary=make("div",null,"sharedText");window.TalkRich.render(M.text(m),summary,m.markdown!==false,openMessageLink);row.append(summary,make("small",shortTime(m.timestamp)));attachSharedJump(row,m,c);return row;}
 for(const f of files){const image=/^image\//.test(f.mime)||/\.(png|jpe?g|webp|gif|heic|heif|avif)$/i.test(f.name);
  if(type==="media"&&image){const b=button(null,()=>showViewer(c.id,f),"sharedThumb",f.name);b.setAttribute("aria-label","View "+f.name);const img=make("img");img.alt=f.name;img.loading="lazy";b.append(img);lazyShared(b,()=>previewImage(c.id,f).then(data=>{if(data&&current(c)&&img.isConnected)img.src=data;}));row.append(b);}
  else if(type==="media"&&isVideo(f)){const b=button(null,()=>{if(!current(c))return;const player=renderAttachment(f,c.id);row.classList.add("mediaExpanded");b.replaceWith(player);player.querySelector(".playVideo")?.click();},"sharedThumb videoThumb",f.name);b.setAttribute("aria-label","Open video "+f.name);const img=make("img");img.alt="";img.hidden=true;b.append(img,make("span","▶","videoPlay"),make("span",f.name,"videoName"));lazyShared(b,()=>previewImage(c.id,f).then(data=>{if(data&&current(c)&&img.isConnected){img.src=data;img.hidden=false;}}));row.append(b);}
  else{const file=button(null,()=>{if(type==="voice"||type==="audio"||type==="recording"){const node=renderAttachment(f,c.id);row.prepend(node);file.remove();}else invoke("open_file",{id:c.id,fileId:f.id}).catch(e=>notice(fail(e)));},"sharedFile",f.name);const description=make("span",null,"sharedFileLabel");description.append(make("strong",f.name),make("small",[f.mime||f.name.split(".").pop().toUpperCase(),sizeLabel(f.size)].filter(Boolean).join(" · ")));file.append(make("span",type==="voice"||type==="audio"?"♪":type==="media"?"▶":"▤","fileGlyph"),description);row.append(file);}
 }attachSharedJump(row,m,c);return row;
}
async function showSharedType(type,label){
 disconnectShared();const c=nowRoom(),seq=++detailSerial,root=$("sharedContent");root.replaceChildren(button("‹ All shared items",()=>loadShared(),"sideBack"),make("h3",label));
 const filterForm=make("form",null,"sharedFilter"),dates=make("div",null,"dateRange"),controls=dateControls(dates),query=make("input");query.placeholder="Search names or text";query.setAttribute("aria-label","Search shared items");query.maxLength=200;
 const apply=make("button","Search all","primary");apply.type="submit";const filterActions=make("div",null,"filterActions");filterActions.append(apply,button("Reset",()=>{query.value="";controls.clear();start(false);},"sideMore"));filterForm.append(query,dates,filterActions);root.append(filterForm);
 const status=make("p","Loading…","pagingStatus"),list=make("div",null,type==="media"?"sharedMediaGrid":"sharedRows"),empty=make("p",null,"historyEmpty");empty.hidden=true;
 let next=null,loading=false,ended=false,auto=false,searchMode=false,serial=0,scanned=0,range={fromTs:null,untilTs:null},needle="",error="";const seen=new Set();
 const more=button("Load earlier",()=>load(serial),"sideMore"),pause=button("Pause",()=>{auto=!auto;error="";paint();if(auto&&!loading)void load(serial);},"sideMore");
 const progress=RSHistory.progress(status,more,pause);root.append(progress.box,list,empty);
 function paint(){const filtered=needle||range.fromTs!==null||range.untilTs!==null;const counts=seen.size+" shared messages loaded"+(filtered||searchMode?" · "+scanned+" checked":"")+(ended?" · End of available history":"");
  progress.update(error?"error":ended?"done":auto?"searching":loading?"loading":searchMode?"paused":"idle",error||counts);
  more.hidden=ended||auto;more.disabled=loading;more.textContent=error?"Retry":"Load earlier";pause.hidden=ended||!searchMode;pause.textContent=auto?"Pause":"Resume search";empty.hidden=!(ended&&!seen.size);empty.textContent="No shared items match this search.";
 }
 function start(runAll){try{range=controls.read();}catch(e){progress.update("error",fail(e));return;}serial++;disconnectShared();loading=false;ended=false;next=null;scanned=0;seen.clear();list.replaceChildren();needle=query.value.trim().toLowerCase();auto=runAll;searchMode=runAll;error="";paint();void load(serial);}
 filterForm.onsubmit=e=>{e.preventDefault();start(true);};
 async function load(run){if(loading||ended||run!==serial||!detailActive(c,seq))return;loading=true;error="";paint();try{
 const before=next,d=await invoke("shared_page",{id:c.id,token:c.token,objectType:type,before});if(run!==serial||!detailActive(c,seq))return;if(!Array.isArray(d?.items))throw Error("Unexpected shared items response");scanned+=d.items.length;const fragment=document.createDocumentFragment();
 for(const m of d.items){const mid=Number(m.id);if(!Number.isSafeInteger(mid)||mid<=0||seen.has(mid)||!M.inRange(m,range)||needle&&!([M.text(m),...M.files(m).map(f=>f.name),M.location(m)?.name||""].join(" ").toLowerCase().includes(needle)))continue;seen.add(mid);fragment.append(sharedRow(m,type,c));}list.append(fragment);
 const cursor=M.nextCursor(d.next,before);if(d.next!=null&&cursor===null)throw Error("Shared history cursor did not advance");next=cursor;ended=next===null;
 }catch(e){if(run===serial&&detailActive(c,seq)){auto=false;error="Could not load earlier items: "+fail(e);}}finally{if(run===serial&&detailActive(c,seq)){loading=false;paint();if(auto&&!ended)setTimeout(()=>{if(auto)void load(run);},0);}}}
 const pane=document.querySelector(".infoBody");pane.scrollTop=0;pane.onscroll=()=>{if(detailActive(c,seq)&&!ended&&!searchMode&&!error&&pane.scrollHeight-pane.scrollTop-pane.clientHeight<180)void load(serial);};await load(serial);
}
async function loadShared(){disconnectShared();document.querySelector(".infoBody").onscroll=null;const c=nowRoom(),seq=++detailSerial,root=$("sharedContent");root.replaceChildren(make("p","Loading shared items…"));if(caps.has(c.id)&&!caps.get(c.id).includes("rich-object-list-media")){root.replaceChildren(make("p","Shared history is not supported by this server."));return;}
 try{const data=await invoke("shared_items",{id:c.id,token:c.token});if(!detailActive(c,seq))return;root.replaceChildren();let count=0;for(const [type,label] of shareTypes){const rows=data?.[type];if(!Array.isArray(rows)||!rows.length)continue;count+=rows.length;const section=make("section",null,"sharedSection");section.append(make("h3",label));const list=make("div",null,type==="media"?"sharedMediaGrid":"sharedRows");for(const m of rows.slice(0,type==="media"?6:4))list.append(sharedRow(m,type,c));section.append(list,button("Show all "+label.toLowerCase(),()=>showSharedType(type,label),"sideMore"));root.append(section);}if(!count)root.append(make("p","No shared items yet."));}catch(e){if(detailActive(c,seq))root.replaceChildren(make("p",fail(e)),button("Retry",loadShared));}}
async function loadMembers(){const c=nowRoom(),seq=++detailSerial;$("members").replaceChildren(make("p","Loading members…"));try{const data=await invoke("participants",{id:c.id,token:c.token});if(!detailActive(c,seq))return;const list=Array.isArray(data)?data:[];$("members").replaceChildren(...list.map(p=>{const name=p.displayName||p.actorDisplayName||p.actorId||"Participant",row=make("div",null,"memberRow");row.append(make("span",name.slice(0,2).toUpperCase(),"avatar"),make("span",name));window.TalkExtras?.memberControls(row,p,c);return row;}));}catch(e){if(detailActive(c,seq))$("members").replaceChildren(make("p",fail(e)));}}
async function showDetails(mode=detailMode){if(!token)return;markActiveRoom();$("infoPanel").hidden=false;detailTab(mode);if(mode==="members")await loadMembers();else if(mode==="shared")await loadShared();else{$("sideHistoryQuery").focus();if(!$("sideHistoryResults").childElementCount) $("sideHistoryResults").append(make("p","Search conversation history and filenames, then continue into older messages."));}}
const historyDates=dateControls($("historyDates"));
$("sideHistoryForm").onsubmit=e=>{e.preventDefault();startHistorySearch(false);};
function startHistorySearch(forceScan=false){const c=nowRoom(),seq=++historySerial,root=$("sideHistoryResults"),q=$("sideHistoryQuery").value.trim();let range;try{range=historyDates.read();if(!q&&range.fromTs===null&&range.untilTs===null)throw Error("Enter a keyword or date range");}catch(e){root.replaceChildren(make("p",fail(e),"historyEmpty"));return;}
 if(!forceScan&&q&&range.fromTs===null&&range.untilTs===null){void indexedSearch(c,seq,root,q);return;}
 const status=make("p","Searching…","pagingStatus"),list=make("div"),empty=make("p","No messages match this search.","historyEmpty"),more=button("Search earlier messages",load,"sideMore"),pause=button("Pause",()=>{auto=!auto;error="";paint();if(auto&&!loading)void load();},"sideMore");
 const progress=RSHistory.progress(status,more,pause);root.replaceChildren(progress.box,list,empty);let cursor=null,scanned=0,loading=false,ended=false,auto=true,error="";const seen=new Set();
 function active(){return current(c)&&seq===historySerial&&detailMode==="history"&&!$("infoPanel").hidden;}
 function paint(){progress.update(error?"error":ended?"done":auto?"searching":"paused",error||seen.size+" matches · "+scanned+" messages checked"+(ended?" · End of available history":""));more.hidden=ended||auto;more.disabled=loading;more.textContent=error?"Retry search":"Search earlier messages";pause.hidden=ended;pause.textContent=auto?"Pause":"Resume search";empty.hidden=!(ended&&!seen.size);}
 async function load(){if(loading||ended||!active())return;loading=true;error="";paint();try{const before=cursor,d=await invoke("history_search",{id:c.id,token:c.token,search:q,before,...range});if(!active())return;if(!Array.isArray(d?.matches))throw Error("Unexpected search response");scanned+=Number(d.scanned)||0;const fragment=document.createDocumentFragment();for(const m of d.matches){const id=Number(m.id);if(!Number.isSafeInteger(id)||id<=0||seen.has(id)||M.isTimelineMutation(m)||!M.inRange(m,range))continue;seen.add(id);const row=make("div",null,"historyResult");row.append(make("strong",m.actorDisplayName||"Participant"),make("small",dateOf(m.timestamp).toLocaleDateString([],{year:"numeric",month:"short",day:"numeric"})));const body=make("div");window.TalkRich.render(M.text(m),body,m.markdown!==false,openMessageLink);row.append(body);if(M.files(m).length||M.location(m))row.append(sharedRow(m,"file",c));row.append(button("Show in chat",()=>openHistoryMessage(id),"sideMore"));fragment.append(row);}list.append(fragment);
 const next=M.nextCursor(d.next,before);if(d.next!=null&&next===null)throw Error("Search cursor did not advance");cursor=next;ended=cursor===null;
 }catch(e){if(active()){auto=false;error=fail(e);}}finally{loading=false;if(active()){paint();if(auto&&!ended)setTimeout(()=>{if(auto)void load();},0);}}}void load();}
// Snippets are deliberately plain text. The server's URL never reaches the WebView.
async function indexedSearch(c,seq,root,q){
 const status=make("p","Searching server…","pagingStatus"),list=make("div"),more=button("More server results",load,"sideMore"),scan=button("Scan full history instead",()=>startHistorySearch(true),"sideMore");
 status.setAttribute("role","status");root.replaceChildren(status,list,more,scan);
 let cursor=null,loading=false,ended=false;const seen=new Set(),cursors=new Set();
 const active=()=>current(c)&&seq===historySerial&&detailMode==="history"&&!$("infoPanel").hidden;
 async function load(){
  if(loading||ended||!active())return;loading=true;more.disabled=true;status.textContent="Searching server…";
  try{
   const d=await invoke("indexed_history_search",{id:c.id,token:c.token,search:q,cursor});
   if(!active())return;
   if(d?.unsupported){startHistorySearch(true);return;}
   if(!Array.isArray(d?.hits))throw Error("Unexpected server search response");
   const fragment=document.createDocumentFragment();
   for(const hit of d.hits){const id=Number(hit.id);if(!Number.isSafeInteger(id)||id<=0||seen.has(id))continue;seen.add(id);const row=make("div",null,"historyResult");row.append(make("strong",hit.title||"Message"),make("div",hit.snippet||""),button("Show in chat",()=>openHistoryMessage(id),"sideMore"));fragment.append(row);}
   list.append(fragment);const next=d.next;
   if(next!=null&&(typeof next!=="string"||!next||cursors.has(next)))throw Error("Server search cursor did not advance");
   if(next!=null)cursors.add(next);cursor=next??null;ended=cursor===null;
   status.textContent=seen.size+" server matches"+(ended?" · End of server results":"")+(ended&&!seen.size?" · Try full history scan if needed":"");
   more.hidden=ended;more.textContent="More server results";
  }catch(e){if(active()){status.textContent="Server search interrupted: "+fail(e);more.textContent="Retry server search";}}
  finally{loading=false;if(active())more.disabled=false;}
 }
 await load();
}
$("detailShared").onclick=()=>showDetails("shared");$("detailHistory").onclick=()=>showDetails("history");$("detailMembers").onclick=()=>showDetails("members");
function closeDetails(){$("infoPanel").hidden=true;detailSerial++;historySerial++;disconnectShared();if(detailMode==="history")$("sideHistoryResults").replaceChildren();}
$("details").onclick=()=>{$("infoPanel").hidden?showDetails():closeDetails();};$("closeInfo").onclick=closeDetails;
$("roomRename").onclick=()=>{window.TalkExtras?.renameRoom();};$("roomUnread").onclick=()=>changeRoom("unread");$("roomNotify").onchange=()=>changeRoom("notify",$("roomNotify").value);$("star").onclick=()=>changeRoom(room()?.isFavorite?"unfavorite":"favorite");
$("inviteForm").onsubmit=async e=>{e.preventDefault();const c=nowRoom();e.submitter.disabled=true;try{await invoke("add_participant",{id:c.id,token:c.token,username:$("inviteUser").value});if(current(c)){$("inviteUser").value="";showDetails();}}catch(e){notice(fail(e))}finally{e.submitter.disabled=false}};
$("findChat").onclick=()=>{$("chatSearch").hidden=!$("chatSearch").hidden;if(!$("chatSearch").hidden)$("messageSearch").focus();};$("closeSearch").onclick=()=>{$("chatSearch").hidden=true;$("messageSearch").value="";renderMessages({force:true});};$("messageSearch").oninput=()=>renderMessages({force:true});
const timeline=$("messages");timeline.addEventListener("wheel",e=>{userScroll();if(e.deltaY<0)followLatest=false;},{passive:true});timeline.addEventListener("touchstart",userScroll,{passive:true});timeline.addEventListener("touchmove",userScroll,{passive:true});timeline.addEventListener("pointerdown",e=>{if(e.target===timeline)userScroll();});timeline.addEventListener("pointermove",e=>{if(e.buttons===1&&e.target===timeline)userScroll();});timeline.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(e.key)){userScroll();if(["ArrowUp","PageUp","Home"].includes(e.key))followLatest=false;}});timeline.onscroll=()=>{if(token&&!historyWindow&&Date.now()<manualScrollUntil)followLatest=timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<=4;$("jumpBottom").hidden=(!historyWindow&&followLatest&&nearBottom())||!token;reportReading();};$("jumpBottom").onclick=()=>{followLatest=true;manualScrollUntil=0;if(historyWindow){if(busyByGeneration.has(generation))return;historyWindow=false;allMessages.clear();oldest=null;canOlder=true;signature="";$("messages").replaceChildren(make("p","Loading latest messages…","empty"));refreshMessages({force:true});}else $("messages").scrollTop=$("messages").scrollHeight;};
$("cancelContext").onclick=()=>{if(context?.mode==="edit")restoreEditDraft();clearContext();};
$("newRoom").onclick=()=>{$("roomInput").value="";$("roomError").textContent="";$("roomDialog").showModal()};
$("closeRoom").onclick=()=>$("roomDialog").close();
$("roomKind").onchange=()=>{$("roomInputLabel").firstChild.textContent=$("roomKind").value==="1"?"Nextcloud user ID":"Group name"};
$("roomForm").onsubmit=async e=>{e.preventDefault();const id=selected,kind=Number($("roomKind").value),v=$("roomInput").value;e.submitter.disabled=true;try{const r=await invoke("create_room",{id,kind,name:kind!==1?v:"",invite:kind===1?v:""});$("roomDialog").close();await refreshRooms();if(selected===id&&r?.token)selectRoom(r.token);}catch(e){$("roomError").textContent=fail(e)}finally{e.submitter.disabled=false}};
let composing=false,readingSignature="";
const messageInput=$("message"),sendButton=$("sendButton");
let typingTimer=null,lastTyping=0,signalStatus="",typingPeers=new Map(),typingExpiry=null;
function clearTyping(){clearTimeout(typingExpiry);typingPeers.clear();signalStatus="";$("typingStatus").textContent="";}
function renderTyping(){clearTimeout(typingExpiry);const now=Date.now();for(const [id,p] of typingPeers)if(p.until<=now)typingPeers.delete(id);const names=[...new Set([...typingPeers.values()].map(x=>x.name))];$("typingStatus").textContent=names.length?names.join(", ")+(names.length===1?" is typing…":" are typing…"):(signalStatus==="unavailable"?"Live typing unavailable · polling":signalStatus==="connecting"?"Connecting live chat…":"");if(typingPeers.size)typingExpiry=setTimeout(renderTyping,1000);}
function stopTyping(){clearTimeout(typingTimer);lastTyping=0;if(token)invoke("set_typing",{g:generation,typing:false}).catch(()=>{});}
function notifyTyping(){if(!token||offlineRoom||!messageInput.value.trim()){stopTyping();return;}if(Date.now()-lastTyping>900){lastTyping=Date.now();invoke("set_typing",{g:generation,typing:true}).catch(()=>{});}clearTimeout(typingTimer);typingTimer=setTimeout(stopTyping,4000);}
messageInput.addEventListener("blur",stopTyping);
window.__TAURI__.event?.listen?.("talk-signal",({payload:p})=>{if(!p||!current(p))return;if(p.status){signalStatus=p.status;if(p.status!=="connected")typingPeers.clear();}if(typeof p.typing==="boolean"&&typeof p.peer==="string"){if(p.typing&&typingPeers.size<500)typingPeers.set(p.peer,{name:String(p.name||"Participant").slice(0,128),until:Date.now()+7000});else typingPeers.delete(p.peer);}renderTyping();if(p.refresh){void refreshMessages({urgent:true});void refreshRooms(false);}}).catch(()=>{});
function reportReading(id=selected,t=token,bottom=!!t&&!historyWindow&&nearBottom()){
 const state=JSON.stringify([id,t,bottom]);if(state===readingSignature)return;readingSignature=state;
 invoke("reading_room",{id,token:t,atBottom:bottom}).catch(()=>{if(readingSignature===state)readingSignature="";});
}
function renderPending(pin=true){
 const pane=$("messages");pane.querySelectorAll(".pendingSend").forEach(n=>n.remove());if(!selected||!token)return;
 const list=pendingSends.get(roomKey(selected,token))||[];
 if(list.length)pane.querySelectorAll(".empty").forEach(n=>n.remove());
 for(const item of list){if([...allMessages.values()].some(m=>M.confirmedSend(item,m)))continue;const row=make("article",null,"message mine pendingSend");row.append(make("div",item.message,"bubble"),make("div",item.status==="sending"?(item.ctx?.mode==="edit"?"Saving edit…":"Sending…"):"Not confirmed — check conversation before resending","messageTime"));if(item.status==="failed"){
  row.append(button("Restore text",()=>{if(messageInput.value&&!confirm("Replace current draft?"))return;messageInput.value=item.message;if(item.ctx){context=item.ctx;$("composeContext").hidden=false;$("contextText").textContent=(context.mode==="edit"?"Editing: ":"Reply: ")+context.message;}messageInput.dispatchEvent(new Event("input"));messageInput.focus();}),button("Dismiss",()=>{pendingSends.set(item.key,(pendingSends.get(item.key)||[]).filter(x=>x!==item));renderPending();}));
 }pane.append(row);}
 const saving=editSaves.has(roomKey(selected,token));sendButton.disabled=historyWindow||offlineRoom||saving||uploading.has(roomKey(selected,token))||list.some(x=>x.status==="sending");messageInput.readOnly=saving;$("cancelContext").disabled=saving;if(pin&&followLatest&&!historyWindow)pinLatest();for(const n of pane.querySelectorAll(".pendingSend"))timelineResize?.observe(n);
}
async function saveEdit(c,ctx,message){
 const key=roomKey(c.id,c.token),original=allMessages.get(ctx.id);
 if(!editableMessage(original)){notice("This message can no longer be edited.");return;}
 editSaves.add(key);renderPending(false);notice("Saving edit…");
 let locked=false;
 try{
  locked=await acquireTimeline(c,()=>context===ctx);
  if(!locked)return;
  const result=await invoke("chat_action",{id:c.id,token:c.token,messageId:ctx.id,action:"edit",value:message});
  if(!current(c))return;
  const event=result?.systemMessage==="message_edited"&&Number(result.parent?.id)===ctx.id&&typeof result.parent.message==="string";
  const direct=Number(result?.id)===ctx.id&&typeof result.message==="string"&&!M.isSystem(result);
  if(!event&&!direct)throw Error("Edit not confirmed; refresh the conversation before retrying.");
  if(event)mergeMessage(result);else mergeMessage({...original,...result});
  if(context===ctx){restoreEditDraft();clearContext();}
  renderMessages({force:true});notice("Message edited.");void refreshMessages({force:true});void refreshRooms();
 }catch(e){if(current(c)){const error=fail(e);notice(/HTTP 400|API error 400/.test(error)?"Edit refused (the edit time limit or message type may not allow it). "+error:/HTTP 403|API error 403/.test(error)?"Editing not permitted by server. "+error:error);}}
 finally{editSaves.delete(key);if(locked)releaseTimeline(c);if(c.id===selected&&c.token===token)renderPending(false);}
}
async function sendCurrent(silent=false){
 const c=nowRoom(),message=messageInput.value,ctx=context;if(historyWindow||offlineRoom||!token||!selected)return;
 const key=roomKey(c.id,c.token),list=pendingSends.get(key)||[];if(editSaves.has(key)||uploading.has(key)||list.some(x=>x.status==="sending"))return;
 if(silent&&(!caps.get(c.id)?.includes("silent-send")||ctx?.mode==="edit"||!message.trim()||(attachmentDrafts.get(key)||[]).length)){notice("Silent send is available for text messages only.");return;}
 if(!message.trim()){if(!ctx){followLatest=true;manualScrollUntil=0;pinLatest();await sendAttachments(c);}return;}
 if(ctx?.mode==="edit"){if((attachmentDrafts.get(key)||[]).length){notice("Finish the edit before sending attachments.");return;}await saveEdit(c,ctx,message);return;}
 followLatest=true;manualScrollUntil=0;stopTyping();const referenceId=ctx?.mode!=="edit"&&caps.get(c.id)?.includes("chat-reference-id")&&globalThis.crypto?.getRandomValues?Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join(""):null;const item={key,message,status:"sending",ctx,referenceId,silent,actorId:room()?.actorType==="users"&&room()?.actorId?room().actorId:currentAccount()?.username};pendingSends.set(key,[...list,item]);hideEmoji();notice("");
 // Render a local pending bubble immediately; only server acknowledgement marks it sent.
 messageInput.value="";messageInput.dataset.multiline="false";drafts.delete(key);clearContext();renderPending();$("messages").scrollTop=$("messages").scrollHeight;messageInput.focus();
 try{
  const result=await invoke("send_message",{id:c.id,token:c.token,message,replyTo:ctx?.mode==="reply"?ctx.id:null,referenceId,silent:silent===true});
  if(!result?.id)throw Error("Server did not return a message ID; delivery not confirmed");
  if(pendingSends.has(key))pendingSends.set(key,(pendingSends.get(key)||[]).filter(x=>x!==item));
  if(current(c)){allMessages.set(Number(result.id),result);renderMessages({force:true});reportReading();void refreshMessages({force:true});void refreshRooms();if((attachmentDrafts.get(key)||[]).length)await sendAttachments(c);}
 }catch(e){item.status="failed";if(current(c)&&[...allMessages.values()].some(m=>M.confirmedSend(item,m))){pendingSends.set(key,(pendingSends.get(key)||[]).filter(x=>x!==item));}else if(c.id===selected&&c.token===token){renderPending();notice(fail(e));}}
 finally{if(c.id===selected&&c.token===token)renderPending();}
}
$("composer").onsubmit=e=>{e.preventDefault();sendCurrent();};
messageInput.addEventListener("compositionstart",()=>composing=true);
messageInput.addEventListener("compositionend",()=>composing=false);
messageInput.addEventListener("keydown",e=>{
 if(e.key!=="Enter"||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||composing||e.keyCode===229)return;
 e.preventDefault();if(!e.repeat)sendCurrent();
});
messageInput.addEventListener("input",()=>{saveDraft();notifyTyping();messageInput.dataset.multiline=messageInput.value.includes("\n")?"true":"false";});
function hideEmoji(){$("emojiPanel").hidden=true;$("emojiToggle").setAttribute("aria-expanded","false");}
function renderEmoji(){
 const q=$("emojiSearch").value.trim().toLowerCase();$("emojiGrid").replaceChildren(...window.TalkEmoji.filter(e=>!q||e[1].includes(q)||e[0]===q).map(([symbol,name])=>{
 const b=button(symbol,()=>{const start=messageInput.selectionStart,end=messageInput.selectionEnd;messageInput.setRangeText(symbol,start,end,"end");messageInput.dispatchEvent(new Event("input"));messageInput.focus();hideEmoji();},"emojiChoice",name);b.setAttribute("aria-label",name);return b;}));
}
$("emojiSearch").oninput=renderEmoji;$("emojiToggle").onclick=()=>{if(!$("emojiPanel").hidden){hideEmoji();return;}$("emojiPanel").hidden=false;$("emojiToggle").setAttribute("aria-expanded","true");$("emojiSearch").value="";renderEmoji();$("emojiSearch").focus();};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("emojiPanel").hidden){hideEmoji();messageInput.focus();}});
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#emojiPanel,#emojiToggle"))hideEmoji();});
function readBase64(file){return new Promise((res,rej)=>{const r=new FileReader();r.onerror=rej;r.onload=()=>res(String(r.result).split(",")[1]);r.readAsDataURL(file)})}
// Keep attachment drafts isolated to the selected account/conversation. Sending is explicit.
const attachmentDrafts=new Map(),uploading=new Set(),FILE_LIMIT=20*1024*1024,QUEUE_LIMIT=40*1024*1024;
function stagedFiles(){return attachmentDrafts.get(roomKey(selected,token))||[];}
let draftPreviewUrls=[];
function clearDraftPreviews(){for(const url of draftPreviewUrls)URL.revokeObjectURL(url);draftPreviewUrls=[];}
function draftPreview(file){
 const isImage=/^image\/(png|jpeg|gif|webp|bmp|avif|heic|heif)$/i.test(file.type)||/\.(png|jpe?g|gif|webp|bmp|avif|heic|heif)$/i.test(file.name),isVideo=/^video\//i.test(file.type)||/\.(mp4|mov|webm|m4v|mkv|avi)$/i.test(file.name);
 if(!isImage&&!isVideo)return null;
 const wrap=make("div",null,"draftPreview"),fallback=make("span",isVideo?"▶":"▧","draftPreviewFallback"),url=URL.createObjectURL(file);draftPreviewUrls.push(url);wrap.append(fallback);
 const media=make(isImage?"img":"video");media.hidden=true;media.onerror=()=>{media.hidden=true;fallback.hidden=false;};if(isImage){media.alt="Preview of "+file.name;media.onload=()=>{media.hidden=false;fallback.hidden=true;};}else{media.muted=true;media.playsInline=true;media.preload="auto";media.onloadeddata=()=>{media.hidden=false;fallback.hidden=true;};}media.src=url;wrap.append(media);return wrap;
}
function renderAttachments(){
 clearDraftPreviews();const q=$("attachmentQueue");q.replaceChildren();const list=stagedFiles();q.hidden=!token||!list.length;
 for(const item of list){const row=make("div",null,"attachmentDraft");const preview=draftPreview(item.file);if(preview){row.classList.add("hasPreview");row.append(preview);}row.append(make("span",item.file.name,"draftFileName"),make("small",item.failed?"Unconfirmed · check chat":item.sending?"Uploading…":(item.file.size/1048576).toFixed(2)+" MiB"));
 const remove=button(null,()=>{const key=roomKey(selected,token);attachmentDrafts.set(key,stagedFiles().filter(x=>x!==item));renderAttachments();},"removeAttachment","Remove "+item.file.name);remove.setAttribute("aria-label","Remove "+item.file.name);remove.append(window.RSIcon("close"));remove.disabled=!!item.sending;row.append(remove);q.append(row);}
}
function stageFiles(files){
 if(historyWindow||!selected||!token||offlineRoom){notice("Return to latest messages in an online conversation to attach files.");return;}
 const key=roomKey(selected,token),list=stagedFiles().slice();let total=[...attachmentDrafts.values()].flat().reduce((n,x)=>n+x.file.size,0),rejected=0;
 for(const file of files){if(!file||!file.size||file.size>FILE_LIMIT||list.length>=8||total+file.size>QUEUE_LIMIT){rejected++;continue;}list.push({file,sending:false,failed:false});total+=file.size;}
 attachmentDrafts.set(key,list);renderAttachments();if(rejected)notice("Some files were not attached: 20 MiB per file, 8 per chat, 40 MiB total.");else notice("");
 messageInput.focus();
}
async function sendAttachments(c){
 const key=roomKey(c.id,c.token);if(!current(c)||offlineRoom||uploading.has(key))return;
 const list=(attachmentDrafts.get(key)||[]).filter(x=>!x.failed&&!x.sending);if(!list.length)return;uploading.add(key);renderPending();
 try{for(const item of list){
  if(!current(c)||offlineRoom)break;
  if(!(attachmentDrafts.get(key)||[]).includes(item))continue;
  item.sending=true;renderAttachments();notice("Uploading "+item.file.name+"…");
  try{const data=await readBase64(item.file);if(!current(c)){item.sending=false;break;}
   await invoke("upload_file",{id:c.id,token:c.token,name:item.file.name,data,voice:false});
   if(attachmentDrafts.has(key))attachmentDrafts.set(key,(attachmentDrafts.get(key)||[]).filter(x=>x!==item));
   if(current(c)){notice("Attachment shared.");void refreshMessages({force:true});}
  }catch(e){item.failed=true;if(current(c))notice(fail(e)+" — check the conversation before attaching again.");break;}
  finally{item.sending=false;if(c.id===selected&&c.token===token)renderAttachments();}
 }}finally{uploading.delete(key);if(c.id===selected&&c.token===token){renderAttachments();renderPending();}}
}
$("attachment").onchange=e=>{const files=Array.from(e.target.files||[]);e.target.value="";stageFiles(files);};
function insertText(text){if(!text)return;messageInput.setRangeText(text,messageInput.selectionStart,messageInput.selectionEnd,"end");messageInput.dispatchEvent(new Event("input"));messageInput.focus();}
document.addEventListener("paste",e=>{
 if(!token||offlineRoom||$("composer").hidden||document.querySelector("dialog[open]"))return;
 if(e.target!==messageInput&&e.target.closest?.("input,textarea,[contenteditable=true]"))return;
 const data=e.clipboardData;if(!data)return;
 const files=Array.from(data.files||[]);if(!files.length)for(const item of data.items||[])if(item.kind==="file"){const f=item.getAsFile();if(f)files.push(f);}
 const html=data.getData("text/html");if(html&&!files.length)files.push(...window.TalkRich.embeddedImages(html));
 const text=html?(window.TalkRich.fromHTML(html)||(!files.length?data.getData("text/plain"):"")):files.length?"":data.getData("text/plain");
 if(files.length||html||e.target!==messageInput&&text){e.preventDefault();if(files.length)stageFiles(files);if(text.trim())insertText(text);}
});
let dragDepth=0;
const isFiles=e=>Array.from(e.dataTransfer?.types||[]).includes("Files");
document.addEventListener("dragenter",e=>{if(!isFiles(e))return;e.preventDefault();if(token&&!offlineRoom&&!document.querySelector("dialog[open]")){dragDepth++;$("dropTarget").hidden=false;}});
document.addEventListener("dragover",e=>{if(isFiles(e)){e.preventDefault();e.dataTransfer.dropEffect=token&&!offlineRoom?"copy":"none";}});
document.addEventListener("dragleave",e=>{if(isFiles(e)&&--dragDepth<=0){dragDepth=0;$("dropTarget").hidden=true;}});
document.addEventListener("drop",e=>{e.preventDefault();dragDepth=0;$("dropTarget").hidden=true;if(e.dataTransfer?.files?.length&&!document.querySelector("dialog[open]"))stageFiles(Array.from(e.dataTransfer.files));});
function openWorkspace(t){if(!selected)return;const a=currentAccount();if(!a)return;
 if(!confirm("Open the server's full Talk workspace for "+a.username+"? Sign in there with this same account. This isolated web session may need a new login when reopened."))return;
 invoke("open_workspace",{id:a.id,token:t}).catch(e=>notice(fail(e)));
}
$("fullTalk").onclick=()=>openWorkspace(null);
$("search").oninput=renderRooms;$("refresh").onclick=()=>{refreshRooms();refreshMessages({force:true});};
document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>{x.classList.toggle("active",x.dataset.filter===filter);x.setAttribute("aria-pressed",String(x.dataset.filter===filter));});$("activeFilter").hidden=filter==="all";$("activeFilter").textContent=b.textContent+" · Clear filter";$("filterToggle").classList.toggle("active",filter!=="all");window.RSWorkspace?.updateNav(filter);renderRooms()});
function showAdd(){$("server").value="";$("loginStatus").textContent="";$("accountDialog").showModal();}
function setLogin(s){$("loginStatus").textContent=s;}
async function finishLogin(a){loginId=null;$("password").value="";$("accountDialog").close();await reloadAccounts(a.id);}
function delay(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
// Preflight the server login flow independently of dispatching the default browser.
let prepared=null,prepareTimer=null;
function discardPrepared(){clearTimeout(prepareTimer);const old=prepared;prepared=null;if(old)old.promise.then(p=>invoke("cancel_login",{id:p.id})).catch(()=>{});}
function loginServer(){try{const u=new URL($("server").value.trim());return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null;}catch{return null;}}
function prepareFor(server){if(prepared?.server===server&&Date.now()-prepared.at<90000)return prepared.promise;discardPrepared();const promise=invoke("prepare_login",{server});const entry={server,at:Date.now(),promise};prepared=entry;promise.catch(()=>{if(prepared===entry)prepared=null;});return promise;}
$("server").addEventListener("input",()=>{discardPrepared();if($("browserLogin").disabled)return;const server=loginServer();if(server)prepareTimer=setTimeout(()=>{if($("accountDialog").open&&loginServer()===server&&!$("browserLogin").disabled)prepareFor(server).catch(()=>{});},1000);});
$("loginForm").onsubmit=async e=>{
 e.preventDefault();const server=loginServer();if(!server){setLogin("Enter a valid HTTPS server URL.");return;}const run=++loginRun;clearTimeout(prepareTimer);$("browserLogin").disabled=true;$("server").readOnly=true;setLogin("Preparing secure login…");
 try{const promise=prepareFor(server);prepared=null;const p=await promise;if(run!==loginRun){await invoke("cancel_login",{id:p.id});return;}const id=p.id;loginId=id;setLogin("Opening browser…");const launchMs=await invoke("launch_login",{id});if(run!==loginRun)return;setLogin("Approve access in your browser. Server preparation: "+p.prepareMs+" ms · browser dispatch: "+launchMs+" ms.");
  for(let i=0;i<115&&run===loginRun;i++){await delay(i===0?2000:5000);if(run!==loginRun)return;const a=await invoke("poll_login",{id});if(run!==loginRun)return;if(a){await finishLogin(a);return;}}if(run===loginRun)setLogin("Authorization expired. Please try again.");
 }catch(e){if(run===loginRun)setLogin(fail(e));}finally{if(run===loginRun){if(loginId)invoke("cancel_login",{id:loginId}).catch(()=>{});loginId=null;$("browserLogin").disabled=false;$("server").readOnly=false;}}
};
$("manualForm").onsubmit=async e=>{e.preventDefault();if($("browserLogin").disabled||!$("server").reportValidity())return;discardPrepared();const b=e.submitter;b.disabled=true;setLogin("Connecting…");try{const a=await invoke("add_account",{server:$("server").value,username:$("username").value,password:$("password").value});await finishLogin(a);}catch(e){setLogin(fail(e));}finally{b.disabled=false;$("password").value="";}};
$("accountDialog").addEventListener("close",()=>{discardPrepared();$("server").readOnly=false;loginRun++;if(loginId)invoke("cancel_login",{id:loginId}).catch(()=>{});loginId=null;$("browserLogin").disabled=false;$("password").value=""});
$("closeDialog").onclick=()=>$("accountDialog").close();$("add").onclick=showAdd;$("welcomeAdd").onclick=showAdd;$("home").onclick=()=>{if(!selected)showAdd();else{saveDraft();resetRoom();$("home").setAttribute("aria-current","page");$("workspaceHome").setAttribute("aria-current","false");$("archiveNav").setAttribute("aria-current","false");renderRooms();}};
$("performanceRefresh").onclick=()=>{$("performanceReport").value=JSON.stringify({units:"ms",timings:timings.summary(),media:{entries:avatarCache.size,estimatedBytes:avatarCache.bytes,queued:imageQueue.length,inFlight:activeImages}},null,2);};
$("closeManage").onclick=()=>$("manageDialog").close();$("manageAdd").onclick=()=>{$("manageDialog").close();showAdd()};

$("density").value=document.documentElement.dataset.density;$("density").onchange=()=>{storeSetting("density",$("density").value);applyTheme();};$("bubbleMode").checked=document.documentElement.dataset.bubbles!=="false";$("bubbleMode").onchange=()=>{storeSetting("bubbles",String($("bubbleMode").checked));applyTheme();};
$("chatTextSize").value=document.documentElement.dataset.chatSize;$("chatTextSize").onchange=()=>{storeSetting("chatTextSize",$("chatTextSize").value);applyTheme();};$("chatWallpaper").value=document.documentElement.dataset.wallpaper;$("chatWallpaper").onchange=()=>{storeSetting("chatWallpaper",$("chatWallpaper").value);applyTheme();};
$("theme").value=setting("theme","system");$("theme").onchange=()=>{storeSetting("theme",$("theme").value);applyTheme();};
$("manage").onclick=()=>{$("accountList").replaceChildren(...accounts.map(a=>{const row=make("div",null,"accountRow"),desc=make("div");desc.append(make("strong",a.username),make("p",a.server));row.append(desc,button("Clear cache",async()=>{if(!confirm("Delete saved conversations and messages for "+a.username+"?"))return;try{await invoke("clear_cache",{id:a.id});clearMedia(a.id);notice("Local snapshot cleared.");}catch(e){notice(fail(e));}}),button("Remove",async()=>{if(!confirm("Remove "+a.username+" from this device?"))return;try{await invoke("remove_account",{id:a.id});roomsByAccount.delete(a.id);roomSyncTimes.delete(a.id);for(const k of attachmentDrafts.keys())if(k.startsWith(a.id+"|"))attachmentDrafts.delete(k);for(const k of pendingSends.keys())if(k.startsWith(a.id+"|"))pendingSends.delete(k);caps.delete(a.id);for(const k of drafts.keys())if(k.startsWith(a.id+"|"))drafts.delete(k);clearMedia(a.id);await reloadAccounts();$("manageDialog").close();}catch(e){notice(fail(e))}}));return row;}));window.RSWorkspace?.settingsPage("appearance");$("manageDialog").showModal();void refreshIntegration();};
async function refreshIntegration(){
 try{const d=await invoke("desktop_integration");$("launchAtLogin").disabled=typeof d?.autostart!=="boolean";$("launchAtLogin").checked=d?.autostart===true;$("desktopIntegrationStatus").textContent=d?.shortcut?"Global shortcut: Ctrl/⌘ + Shift + J opens Talk.":"Global shortcut unavailable (possibly already in use).";}
 catch(e){$("desktopIntegrationStatus").textContent=fail(e);}
}
$("launchAtLogin").onchange=async()=>{const el=$("launchAtLogin");el.disabled=true;try{el.checked=await invoke("set_autostart",{enabled:el.checked});}catch(e){notice(fail(e));}finally{await refreshIntegration();}};
$("copyDesktopLink").onclick=async()=>{
 if(!selected||!token)return;
 try{await navigator.clipboard.writeText("talk-desktop-rs://room/"+encodeURIComponent(selected)+"/"+encodeURIComponent(token));notice("Desktop link copied (this device/account only).");}
 catch(e){notice("Clipboard unavailable. Could not copy desktop link.");}
};
document.addEventListener("keydown",e=>{
 if(e.defaultPrevented||e.repeat||!(e.ctrlKey||e.metaKey)||!e.shiftKey||e.altKey||document.querySelector("dialog[open]"))return;
 if(e.key.toLowerCase()==="f"&&token){e.preventDefault();void showDetails("history");}
 if(e.key.toLowerCase()==="k"){e.preventDefault();$("search").focus();}
});
let navigationBusy=false,accountsReady=false;
async function consumeNavigation(){
 if(navigationBusy||!accountsReady||document.hidden)return;navigationBusy=true;
 try{
  const d=await invoke("take_navigation");if(!d?.id||!d?.token)return;
  if(!accounts.some(a=>a.id===d.id)){notice("Desktop link account is not available.");return;}
  // Resolve only against the account's current room list before opening.
  const rows=await invoke("list_rooms",{id:d.id});
  if(!accounts.some(a=>a.id===d.id)||!Array.isArray(rows)||!rows.some(r=>r.token===d.token)){notice("Conversation is not available for this account.");return;}
  roomsByAccount.set(d.id,rows);selectAccount(d.id);selectRoom(d.token);
  if(Number.isSafeInteger(d.messageId)&&d.messageId>0)await openHistoryMessage(d.messageId);
 }catch(e){notice("Unable to open desktop destination: "+fail(e));}
 finally{navigationBusy=false;}
}
let desktopBusy=false,desktopAgain=false,callSignature="";
async function refreshDesktop(){
 if(desktopBusy){desktopAgain=true;return;}desktopBusy=true;
 try{const state=await invoke("desktop_state");if(!state||!Array.isArray(state.calls))return;
 const next=JSON.stringify(state.calls);if(next!==callSignature){callSignature=next; $("callAlerts").hidden=state.calls.length===0;$("callAlerts").replaceChildren(...state.calls.map(c=>{const row=make("div",null,"callAlert");row.append(make("span","☎ "+c.name+" · "+c.user+" — Call / meeting active"),button("Open conversation",()=>{if(!accounts.some(a=>a.id===c.id))return;selectAccount(c.id);selectRoom(c.token);},"primary"),button("Dismiss",()=>invoke("dismiss_call",{id:c.id,token:c.token}).then(refreshDesktop).catch(e=>notice(fail(e)))));return row;}));}
 $("notifications").checked=state.messageNotifications!==false;
 $("backgroundCalls").checked=state.callsEnabled;$("closeToTray").checked=state.trayEnabled;
 $("closeToTray").disabled=state.trayAvailable===false;
 $("trayStatus").hidden=state.trayAvailable!==false;
 }catch{}finally{desktopBusy=false;if(desktopAgain){desktopAgain=false;void refreshDesktop();}}
}
$("backgroundCalls").onchange=()=>invoke("desktop_settings",{callsEnabled:$("backgroundCalls").checked,trayEnabled:$("closeToTray").checked,messageNotifications:$("notifications").checked}).catch(e=>notice(fail(e)));
$("notifications").onchange=$("backgroundCalls").onchange;
$("testNotification").onclick=()=>invoke("test_notification").then(()=>{$("notificationResult").textContent="Test requested. Check your system notification center."}).catch(e=>{$("notificationResult").textContent=fail(e)});
$("closeToTray").onchange=$("backgroundCalls").onchange;
async function loadAppVersion(){
 try{const version=await invoke("app_version");if(typeof version==="string"){$("appVersion").textContent="v"+version;$("settingsVersion").textContent=version;}}
 catch{}
}
$("quitTalk").onclick=()=>{if(confirm("Quit Talk completely? Background notifications will stop."))invoke("quit_talk").catch(e=>notice(fail(e)));};
loadAppVersion();
setInterval(()=>{if(!document.hidden){void refreshDesktop();void consumeNavigation();}},3000);document.addEventListener("visibilitychange",()=>{if(!document.hidden){void refreshDesktop();void consumeNavigation();void refreshRooms(false);void refreshMessages({urgent:true});}});refreshDesktop();
window.__TAURI__.event?.listen?.("rooms-changed",()=>{if(!document.hidden)void refreshRooms(false);}).catch(()=>{});
setInterval(()=>{if(!document.hidden)void refreshRooms(false);},15000);setInterval(()=>refreshMessages(),3000);reloadAccounts(null,true).then(()=>{accountsReady=true;void consumeNavigation();}).catch(e=>notice(fail(e)));
window.__TAURI__.event?.listen?.("desktop-navigation",()=>void consumeNavigation()).catch(()=>{});

