"use strict";
const $=id=>document.getElementById(id),M=window.TalkModel;
const invoke=(name,args={})=>window.__TAURI__.core.invoke(name,args);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
const button=(text,action,cls,title)=>{const b=make("button",text,cls);b.type="button";if(title)b.title=title;b.onclick=action;return b};
const fail=e=>typeof e==='string'?e:String(e?.message||e), notice=s=>{$("notice").textContent=s||""};
let accounts=[],selected=null,token=null,generation=0,loginId=null,loginRun=0,filter="all",roomBusy=false,context=null,signature="",oldest=null,canOlder=true;
let offlineRoom=false;
const offlineError=e=>fail(e)==="Network or TLS connection failed";
function setOfflineRoom(value){offlineRoom=value;document.documentElement.dataset.offlineRoom=String(value);$("message").disabled=value;$("attachment").disabled=value;renderPending();}
let allMessages=new Map(),busyByGeneration=new Set(),roomsByAccount=new Map(),errors=new Map(),caps=new Map(),drafts=new Map(),pendingSends=new Map();
const currentAccount=()=>accounts.find(a=>a.id===selected),room=()=> (roomsByAccount.get(selected)||[]).find(r=>r.token===token),roomName=r=>r?.displayName||r?.name||"Conversation";
const nowRoom=()=>({id:selected,token,g:generation});
const current=c=>c.g===generation&&c.id===selected&&c.token===token;
const roomKey=(a,t)=>a+"|"+t;
const enabled=feature=>!caps.has(selected)||caps.get(selected).includes(feature);
function storeSetting(k,v){try{localStorage.setItem("talkrs."+k,v)}catch{}}
function setting(k,defaultValue){try{return localStorage.getItem("talkrs."+k)??defaultValue}catch{return defaultValue}}
const darkQuery=matchMedia("(prefers-color-scheme: dark)");
function applyTheme(){const t=setting("theme","system");document.documentElement.dataset.theme=t==="system"?(darkQuery.matches?"dark":"light"):t}
darkQuery.addEventListener?.("change",applyTheme);applyTheme();
const avatarCache=new Map(),imageFailures=new Map(),pendingImages=new Map(),imageQueue=[];let activeImages=0,roomObserver=null,messageObserver=null;
function imageRequest(key,args){
 if(avatarCache.has(key))return Promise.resolve(avatarCache.get(key));
 if((imageFailures.get(key)||0)>Date.now())return Promise.resolve(null);
 if(pendingImages.has(key))return pendingImages.get(key);
 const p=new Promise(resolve=>{imageQueue.push({key,args,resolve});});pendingImages.set(key,p);pumpImages();return p;
}
function pumpImages(){while(activeImages<4&&imageQueue.length){const job=imageQueue.shift();activeImages++;invoke("image_data",job.args).catch(()=>null).then(v=>{
 if(v&&accounts.some(a=>a.id===job.args.id)){
 avatarCache.set(job.key,v);let total=[...avatarCache.values()].reduce((n,x)=>n+x.length,0);
 while(avatarCache.size>150||total>24*1024*1024){const key=avatarCache.keys().next().value;total-=avatarCache.get(key).length;avatarCache.delete(key);}
 }else if(accounts.some(a=>a.id===job.args.id)){imageFailures.set(job.key,Date.now()+60000);if(imageFailures.size>150)imageFailures.delete(imageFailures.keys().next().value);}
 pendingImages.delete(job.key);job.resolve(v);
 }).finally(()=>{activeImages--;pumpImages();});}}
function avatar(element,id,t,name){
 element.dataset.avatarKey=roomKey(id,t);element.replaceChildren(document.createTextNode(name.slice(0,2).toUpperCase()));
 if(!id||!t)return;
 imageRequest("a:"+roomKey(id,t),{id,kind:"avatar",token:t,fileId:null}).then(data=>{
  if(!data||!element.isConnected||element.dataset.avatarKey!==roomKey(id,t))return;const img=make("img");img.alt="";img.src=data;element.replaceChildren(img);
 });
}
function renderRail(){
 $("accountRail").replaceChildren(...accounts.map(a=>{
   const b=button(a.username.slice(0,2).toUpperCase(),()=>selectAccount(a.id),"avatarAccount"+(a.id===selected?" active":""));
   const count=(roomsByAccount.get(a.id)||[]).reduce((v,r)=>v+Number(r.unreadMessages||0),0);
   if(count)b.append(make("span",count>99?"99+":count,"badge"));
   b.title=a.username+" · "+a.server+(errors.has(a.id)?" · disconnected":"");b.setAttribute("aria-label",b.title);return b;
 }));
}
const dateOf=x=>new Date(Number(x||0)*1000);
function shortTime(x){if(!x)return "";const d=dateOf(x);return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):d.toLocaleDateString([],{month:"short",day:"numeric"});}
function renderRooms(){
 const accountId=selected;roomObserver?.disconnect();const callbacks=new WeakMap();roomObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){roomObserver.unobserve(entry.target);callbacks.get(entry.target)?.();}}},{root:$("rooms"),rootMargin:"200px"}):null;const query=$("search").value;const items=M.visible(roomsByAccount.get(selected)||[],filter,query);
 const content=items.map(r=>{
   const b=button(null,()=>selectRoom(r.token),"room"+(r.token===token?" active":"")+(Number(r.unreadMessages)>0?" unseen":""));
   const av=make("span",roomName(r).slice(0,2).toUpperCase(),"avatar");b.append(av);
   const body=make("span",null,"roomBody"),line=make("span",null,"roomLine");
   if(r.isFavorite)line.append(make("span","★","fav"));
   line.append(make("span",roomName(r),"roomName"),make("span",shortTime(r.lastActivity),"stamp"));
   body.append(line,make("span",M.preview(r.lastMessage)||"No messages","preview"));b.append(body);
   if(Number(r.unreadMessages)>0)b.append(make("span",r.unreadMessages>99?"99+":r.unreadMessages,"unread"));
   // Only request avatars for visible rows, in bounded batches.
   if(roomObserver){callbacks.set(b,()=>avatar(av,accountId,r.token,roomName(r)));roomObserver.observe(b);}
   else avatar(av,accountId,r.token,roomName(r));
   return b;
 });
 $("rooms").replaceChildren(...(content.length?content:[make("p",selected?"No matching conversations":"No connected accounts","noRooms")]));
 const a=currentAccount();$("accountTitle").textContent=a?.username||"No account";$("accountTitle").title=a?.server||"";
 $("connection").textContent=selected?(errors.get(selected)||"Connected · syncing"):"Not connected";
 $("statusDot").className="dot"+(selected?(errors.has(selected)?" error":" online"):"");$("newRoom").disabled=!a;$("fullTalk").disabled=!a;
 if(room()){ $("star").textContent=room().isFavorite?"★":"☆";$("star").classList.toggle("active",!!room().isFavorite); }
}
async function loadCaps(id){try{const c=await invoke("server_capabilities",{id});const f=c?.capabilities?.spreed?.features;if(Array.isArray(f))caps.set(id,f);if(selected===id)window.TalkExtras?.refresh();}catch{}}
async function refreshRooms(){
 if(roomBusy)return;roomBusy=true;
 try{
  await Promise.all(accounts.map(async a=>{
   try{
    const data=await invoke("list_rooms",{id:a.id});if(!accounts.some(x=>x.id===a.id)||!Array.isArray(data))return;
    roomsByAccount.set(a.id,data);errors.delete(a.id);if(selected===a.id&&token&&!data.some(r=>r.token===token)){saveDraft();resetRoom();}
   }catch(e){if(!accounts.some(x=>x.id===a.id))return;errors.set(a.id,fail(e));if(offlineError(e)){try{const snap=await invoke("cached_rooms",{id:a.id});if(accounts.some(x=>x.id===a.id)&&Array.isArray(snap?.data)&&!roomsByAccount.has(a.id)){roomsByAccount.set(a.id,snap.data);errors.set(a.id,"Offline · saved "+new Date(snap.at*1000).toLocaleString());}}catch{}}else{if(/HTTP (401|403|404)|API error (401|403|404)/.test(fail(e)))void invoke("clear_cache",{id:a.id}).catch(()=>{});roomsByAccount.delete(a.id);if(selected===a.id){saveDraft();resetRoom();}}}
  }));
  renderRail();renderRooms();
 }finally{roomBusy=false;}
}
function markActiveRoom(){window.TalkExtras?.refresh();const r=room();if(r){$("roomTitle").textContent=roomName(r);$("threadStatus").textContent=(r.hasCall?"Call in progress · ":"")+(r.type===1?"Direct message":"Conversation");$("star").textContent=r.isFavorite?"★":"☆";avatar($("headerAvatar"),selected,token,roomName(r));$("infoName").textContent=roomName(r);$("infoDescription").textContent=r.description||"";$("roomNotify").value=String(r.notificationLevel??0);$("notifySetting").hidden=!enabled("notification-levels");}}
function saveDraft(){if(selected&&token&&!context)drafts.set(roomKey(selected,token),$("message").value);}
function clearContext(){context=null;$("composeContext").hidden=true;}
function resetRoom(stopSignal=true){stopTyping();clearTyping();window.TalkExtras?.close();reportReading(null,null,false);syncTicks=0;hideEmoji();generation++;token=null;if(stopSignal)invoke("select_signal_room",{id:null,token:null,g:generation}).catch(()=>{});offlineRoom=false;document.documentElement.dataset.offlineRoom="false";$("message").disabled=false;$("attachment").disabled=false;allMessages=new Map();oldest=null;canOlder=true;signature="";clearContext();$("infoPanel").hidden=true;$("chatSearch").hidden=true;$("messageSearch").value="";notice("");$("composer").hidden=true;$("headerActions").hidden=true;$("headerAvatar").dataset.avatarKey="";$("headerAvatar").textContent="RS";$("roomTitle").textContent="Conversations";$("threadStatus").textContent="Select a conversation";$("messages").replaceChildren(make("div",selected?"Choose a conversation to begin.":"Add an account to get started.","empty"));$("jumpBottom").hidden=true;}
function selectAccount(id){if(selected===id)return;saveDraft();selected=id;resetRoom();renderRail();renderRooms();loadCaps(id);refreshRooms();}
function selectRoom(t){if(token===t)return;saveDraft();resetRoom(false);token=t;markActiveRoom();invoke("select_signal_room",nowRoom()).catch(()=>{});$("composer").hidden=false;$("headerActions").hidden=false;$("message").value=drafts.get(roomKey(selected,t))||"";$("message").dataset.multiline=$("message").value.includes("\n")?"true":"false";$("messages").replaceChildren(make("p","Loading messages…","empty"));renderRooms();refreshMessages({force:true});renderPending();reportReading();$("message").focus();}
function contextMessage(m,mode){
 context={mode,id:Number(m.id),message:M.text(m)};$("composeContext").hidden=false;$("contextText").textContent=(mode==="edit"?"Editing: ":"Reply to "+(m.actorDisplayName||"message")+": ")+M.text(m);
 if(mode==="edit"){$("message").value=M.text(m);}$("message").focus();
}
const previewCallbacks=new WeakMap();
function previewImage(a,file){return imageRequest("f:"+a+":"+file.id,{id:a,kind:"preview",token:null,fileId:file.id});}
function showViewer(a,file){invoke("open_image_window",{id:a,fileId:file.id,name:file.name}).catch(e=>notice(fail(e)));}
function renderAttachment(file,a){
 const card=make("div",null,"attachmentCard");card.append(make("div","Attachment","fileLabel"));
 const image=/^image\//.test(file.mime)||/\.(png|jpe?g|webp|gif|heic|heif|avif)$/i.test(file.name);
 if(image){
  const thumb=button(null,()=>showViewer(a,file),"imageThumb","View "+file.name);thumb.setAttribute("aria-label","View "+file.name);
  const img=make("img");img.alt="Thumbnail of "+file.name;img.hidden=true;const placeholder=make("span","View image","thumbPlaceholder");
  thumb.append(img,placeholder);card.append(thumb);
  const load=()=>previewImage(a,file).then(data=>{if(data&&img.isConnected){img.src=data;img.hidden=false;placeholder.hidden=true;}});
  if(messageObserver){previewCallbacks.set(card,load);messageObserver.observe(card);}else load();
 }
 if(/^audio\//.test(file.mime)||/\.(m4a|ogg|webm|mp3|wav)$/i.test(file.name)){const play=button("Load audio",async()=>{const c=nowRoom();play.disabled=true;try{const data=await invoke("audio_file",{id:a,fileId:file.id});if(!current(c)||!card.isConnected)return;const audio=make("audio");audio.controls=true;audio.src=data;play.replaceWith(audio);}catch(e){if(current(c))notice(fail(e));play.disabled=false;}});card.append(play);}
 card.append(button("Download",()=>{const c=nowRoom();invoke("download_file",{id:a,fileId:file.id,name:file.name}).then(path=>{if(current(c))notice("Saved: "+path)}).catch(e=>{if(current(c))notice(fail(e))})}));card.append(button("📎 "+file.name+"  ↗",()=>invoke("open_file",{id:a,fileId:file.id}).catch(e=>notice(fail(e))),null,"Open file in browser"));return card;
}
const emojis=["👍","❤️","😂","🎉","😮","😢","👎"];
async function messageAction(m,action,value){
 const c=nowRoom();try{const result=await invoke("chat_action",{id:c.id,token:c.token,messageId:Number(m.id),action,value:value??null});if(!current(c))return;
 if(action==="delete")allMessages.delete(Number(m.id));else if(result?.id)allMessages.set(Number(result.id),result);
 signature="";renderMessages({force:false});await refreshMessages({force:true});
 }catch(e){if(current(c))notice(fail(e))}
}
function makeMessage(m,prev){
 const mine=M.own(m,currentAccount()),system=M.isSystem(m);
 if(system)return make("div",M.text(m)||"System event","message system");
 const grouped=prev&&!M.isSystem(prev)&&prev.actorId===m.actorId&&prev.actorType===m.actorType&&Number(m.timestamp)-Number(prev.timestamp)<300;
 const el=make("article",null,"message"+(mine?" mine":"")+(grouped?" grouped":""));el.dataset.mid=String(m.id);
 if(!grouped){const meta=make("div",null,"meta");meta.append(make("strong",mine?"You":m.actorDisplayName||m.actorId||"Participant"));el.append(meta);}
 const bubble=make("div",null,"bubble");
 if(m.parent){const p=m.parent;const q=make("div",null,"quote");q.append(make("strong",p.actorDisplayName||"Reply"),make("div",M.preview(p)||"Message"));bubble.append(q);}
 const files=M.files(m);let text=M.text(m);
 if(files.length)for(const f of files){if(text.trim()===f.name)text="";}
 if(text)bubble.append(document.createTextNode(text));for(const file of files)bubble.append(renderAttachment(file,selected));
 const threadId=Number(m.threadId||(m.isThread?m.id:0));if(caps.get(selected)?.includes("threads")&&Number.isSafeInteger(threadId)&&threadId>0)bubble.append(button(m.threadTitle?"Thread: "+m.threadTitle:"Open thread",()=>window.TalkExtras?.viewThread(threadId)));
 const poll=M.pollId(m);if(poll)bubble.append(button("View poll",()=>window.TalkExtras?.viewPoll(poll)));
 if(!text&&!files.length&&!poll)bubble.append(document.createTextNode("[Unsupported message type]"));el.append(bubble);
 const time=make("div",dateOf(m.timestamp).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})+(m.lastEditTimestamp?" · edited":""),"messageTime");el.append(time);
 const actions=make("div",null,"messageActions");
 
 actions.append(button("Reply",()=>contextMessage(m,"reply")));
 if(enabled("reactions")){const picker=make("div",null,"reactionPicker");picker.hidden=true;for(const emoji of emojis)picker.append(button(emoji,()=>{picker.hidden=true;messageAction(m,(m.reactionsSelf||[]).includes(emoji)?"unreact":"react",emoji)}));actions.append(button("React",()=>{picker.hidden=!picker.hidden}));el.append(picker);}
 if(mine&&enabled("edit-messages")&&!files.length)actions.append(button("Edit",()=>contextMessage(m,"edit")));
 if(mine&&enabled("delete-messages"))actions.append(button("Delete",()=>{if(confirm("Delete this message from the conversation?"))messageAction(m,"delete")}, "danger"));
 const reactions=make("div",null,"reactions");for(const [emoji,count] of Object.entries(m.reactions||{})){if(typeof count!=="number"||!count)continue;const own=(m.reactionsSelf||[]).includes(emoji);const b=button(emoji+" "+count,()=>{if(emojis.includes(emoji))messageAction(m,own?"unreact":"react",emoji)},"reaction"+(own?" own":""));if(!emojis.includes(emoji))b.disabled=true;reactions.append(b);}if(reactions.childElementCount)el.append(reactions);
 el.append(actions);return el;
}
function nearBottom(){const p=$("messages");return p.scrollHeight-p.scrollTop-p.clientHeight<90}
function renderMessages({force=false,prepend=false}={}){
 const pane=$("messages"),wasBottom=nearBottom(),oldHeight=pane.scrollHeight,oldTop=pane.scrollTop;
 const query=$("messageSearch").value.trim().toLowerCase();const list=[...allMessages.values()].sort((a,b)=>Number(a.id)-Number(b.id)).filter(m=>!(Number(m.expirationTimestamp)>0&&Number(m.expirationTimestamp)<=Date.now()/1000)&&(!query||M.preview(m).toLowerCase().includes(query)));
 const nextSig=JSON.stringify([query,canOlder,list]);if(signature===nextSig&&!force)return;signature=nextSig;
 messageObserver?.disconnect();messageObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){messageObserver.unobserve(entry.target);previewCallbacks.get(entry.target)?.();}}},{root:$("messages"),rootMargin:"120px"}):null;const nodes=[];if(canOlder&&allMessages.size)nodes.push(button("Load earlier messages",()=>refreshMessages({older:true}),"older"));
 let prev=null,day="";for(const m of list){const date=dateOf(m.timestamp).toDateString();if(date!==day){nodes.push(make("div",dateOf(m.timestamp).toLocaleDateString([],{year:"numeric",month:"short",day:"numeric"}),"dateDivider"));day=date;prev=null;}nodes.push(makeMessage(m,prev));prev=m;}
 if(!list.length)nodes.push(make("div",query?"No matches in loaded messages.":"No messages yet.","empty"));pane.replaceChildren(...nodes);renderPending();
 if(prepend)pane.scrollTop=Math.max(0,oldTop+pane.scrollHeight-oldHeight);
 else if(wasBottom||force)pane.scrollTop=pane.scrollHeight;else pane.scrollTop=oldTop;
 $("jumpBottom").hidden=nearBottom();
}
let syncTicks=0;
async function refreshMessages({older=false,force=false}={}){
 if(!selected||!token||(older&&(offlineRoom||!oldest||!canOlder)))return;
 const c=nowRoom();if(busyByGeneration.has(c.g))return;busyByGeneration.add(c.g);
 try{
  const markRead=!older&&document.hasFocus()&&nearBottom();const last=allMessages.size?Math.max(...allMessages.keys()):0;const incremental=!offlineRoom&&!older&&!force&&last>0&&++syncTicks%5!==0;
  const data=incremental?await invoke("messages_since",{id:c.id,token:c.token,after:last,markRead}):await invoke("get_messages",{id:c.id,token:c.token,before:older?oldest:null,markRead});if(!current(c))return;if(!Array.isArray(data))throw Error("Unexpected message response");
  if(offlineRoom){allMessages.clear();signature="";notice("");setOfflineRoom(false);}if(older||!allMessages.size)canOlder=data.length>=50;
  // Reconcile newest page, including server-side deletes, while preserving loaded older history.
  if(!incremental&&!older&&data.length){const min=Math.min(...data.map(x=>Number(x.id)));const max=Math.max(...data.map(x=>Number(x.id)));const ids=new Set(data.map(x=>Number(x.id)));for(const k of allMessages.keys())if(k>=min&&k<=max&&!ids.has(k))allMessages.delete(k);}
  for(const m of data)if(Number.isSafeInteger(Number(m.id))&&Number(m.id)>0)allMessages.set(Number(m.id),m);
  if(incremental&&data.length>=50)syncTicks=0;
  // Bound memory to 1000 messages per open conversation.
  if(allMessages.size>1000){const sorted=[...allMessages.keys()].sort((a,b)=>a-b);for(const k of sorted.slice(0,allMessages.size-1000))allMessages.delete(k);}
  if(allMessages.size)oldest=Math.min(...allMessages.keys());
  renderMessages({force,prepend:older});reportReading();
 }catch(e){if(current(c)){if(offlineError(e)){setOfflineRoom(true);canOlder=false;try{if(!allMessages.size){const snap=await invoke("cached_messages",{id:c.id,token:c.token});if(!current(c))return;if(Array.isArray(snap?.data)){for(const m of snap.data)if(Number.isSafeInteger(Number(m.id)))allMessages.set(Number(m.id),m);notice("Offline · saved "+new Date(snap.at*1000).toLocaleString());}else notice("Offline · no saved history");}else notice("Offline · showing last loaded messages");signature="";renderMessages({force:true});}catch{if(current(c))notice("Offline · saved history unavailable");}}else if(/HTTP (401|403|404)|API error (401|403|404)/.test(fail(e))){void invoke("clear_cache",{id:c.id}).catch(()=>{});allMessages.clear();signature="";setOfflineRoom(true);canOlder=false;renderMessages({force:true});notice(fail(e));}else notice(fail(e));}}
 finally{busyByGeneration.delete(c.g);}
}
async function reloadAccounts(id,reportReady=false){
 accounts=await invoke("accounts");if(id)selected=id;else if(!accounts.some(a=>a.id===selected))selected=accounts[0]?.id||null;resetRoom();renderRail();renderRooms();if(reportReady)await invoke("ui_ready");if(selected)loadCaps(selected);await refreshRooms();
}
async function changeRoom(action,value=null){
 if(!token)return;const c=nowRoom();try{await invoke("room_action",{id:c.id,token:c.token,action,value});if(current(c)){if(action==="unread"){saveDraft();resetRoom();}await refreshRooms();markActiveRoom();}}
 catch(e){if(current(c))notice(fail(e))}
}
async function showDetails(){
 if(!token)return;const c=nowRoom();markActiveRoom();$("infoPanel").hidden=false;$("members").replaceChildren(make("p","Loading members…"));
 try{const data=await invoke("participants",{id:c.id,token:c.token});if(!current(c))return;const list=Array.isArray(data)?data:[];$("members").replaceChildren(...list.map(p=>{const name=p.displayName||p.actorDisplayName||p.actorId||"Participant",row=make("div",null,"memberRow");row.append(make("span",name.slice(0,2).toUpperCase(),"avatar"),make("span",name));window.TalkExtras?.memberControls(row,p,c);return row;}));}
 catch(e){if(current(c))$("members").replaceChildren(make("p",fail(e)))}
}
$("details").onclick=()=>{$("infoPanel").hidden?showDetails():$("infoPanel").hidden=true;};$("closeInfo").onclick=()=>$("infoPanel").hidden=true;
$("roomRename").onclick=()=>{const name=prompt("New conversation name",roomName(room()));if(name?.trim())changeRoom("rename",name);};$("roomUnread").onclick=()=>changeRoom("unread");$("roomNotify").onchange=()=>changeRoom("notify",$("roomNotify").value);$("star").onclick=()=>changeRoom(room()?.isFavorite?"unfavorite":"favorite");
$("inviteForm").onsubmit=async e=>{e.preventDefault();const c=nowRoom();e.submitter.disabled=true;try{await invoke("add_participant",{id:c.id,token:c.token,username:$("inviteUser").value});if(current(c)){$("inviteUser").value="";showDetails();}}catch(e){notice(fail(e))}finally{e.submitter.disabled=false}};
$("findChat").onclick=()=>{$("chatSearch").hidden=!$("chatSearch").hidden;if(!$("chatSearch").hidden)$("messageSearch").focus();};$("closeSearch").onclick=()=>{$("chatSearch").hidden=true;$("messageSearch").value="";renderMessages({force:true});};$("messageSearch").oninput=()=>renderMessages({force:true});
$("messages").onscroll=()=>{$("jumpBottom").hidden=nearBottom()||!token;reportReading();};$("jumpBottom").onclick=()=>{$("messages").scrollTop=$("messages").scrollHeight};
$("cancelContext").onclick=()=>{if(context?.mode==="edit")$("message").value=drafts.get(roomKey(selected,token))||"";clearContext();};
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
window.__TAURI__.event?.listen?.("talk-signal",({payload:p})=>{if(!p||!current(p))return;if(p.status){signalStatus=p.status;if(p.status!=="connected")typingPeers.clear();}if(typeof p.typing==="boolean"&&typeof p.peer==="string"){if(p.typing&&typingPeers.size<500)typingPeers.set(p.peer,{name:String(p.name||"Participant").slice(0,128),until:Date.now()+7000});else typingPeers.delete(p.peer);}renderTyping();if(p.refresh){void refreshMessages();void refreshRooms();}}).catch(()=>{});
function reportReading(id=selected,t=token,bottom=!!t&&nearBottom()){
 const state=JSON.stringify([id,t,bottom]);if(state===readingSignature)return;readingSignature=state;
 invoke("reading_room",{id,token:t,atBottom:bottom}).catch(()=>{if(readingSignature===state)readingSignature="";});
}
function renderPending(){
 const pane=$("messages");pane.querySelectorAll(".pendingSend").forEach(n=>n.remove());if(!selected||!token)return;
 const list=pendingSends.get(roomKey(selected,token))||[];
 if(list.length)pane.querySelectorAll(".empty").forEach(n=>n.remove());
 for(const item of list){const row=make("article",null,"message mine pendingSend");row.append(make("div",item.message,"bubble"),make("div",item.status==="sending"?(item.ctx?.mode==="edit"?"Saving edit…":"Sending…"):"Not confirmed — check conversation before resending","messageTime"));if(item.status==="failed"){
  row.append(button("Restore text",()=>{if(messageInput.value&&!confirm("Replace current draft?"))return;messageInput.value=item.message;if(item.ctx){context=item.ctx;$("composeContext").hidden=false;$("contextText").textContent=(context.mode==="edit"?"Editing: ":"Reply: ")+context.message;}messageInput.dispatchEvent(new Event("input"));messageInput.focus();}),button("Dismiss",()=>{pendingSends.set(item.key,(pendingSends.get(item.key)||[]).filter(x=>x!==item));renderPending();}));
 }pane.append(row);}
 sendButton.disabled=offlineRoom||list.some(x=>x.status==="sending");
}
async function sendCurrent(){
 const c=nowRoom(),message=messageInput.value,ctx=context;if(offlineRoom||!message.trim()||!token||!selected)return;
 const key=roomKey(c.id,c.token),list=pendingSends.get(key)||[];if(list.some(x=>x.status==="sending"))return;
 stopTyping();const item={key,message,status:"sending",ctx};pendingSends.set(key,[...list,item]);hideEmoji();notice("");
 // Render a local pending bubble immediately; only server acknowledgement marks it sent.
 messageInput.value="";messageInput.dataset.multiline="false";drafts.delete(key);clearContext();renderPending();$("messages").scrollTop=$("messages").scrollHeight;messageInput.focus();
 try{
  let result;if(ctx?.mode==="edit")result=await invoke("chat_action",{id:c.id,token:c.token,messageId:ctx.id,action:"edit",value:message});else result=await invoke("send_message",{id:c.id,token:c.token,message,replyTo:ctx?.mode==="reply"?ctx.id:null});
  if(!result?.id)throw Error("Server did not return a message ID; delivery not confirmed");
  if(pendingSends.has(key))pendingSends.set(key,(pendingSends.get(key)||[]).filter(x=>x!==item));
  if(current(c)){allMessages.set(Number(result.id),result);renderMessages({force:true});reportReading();void refreshMessages({force:true});void refreshRooms();}
 }catch(e){item.status="failed";if(c.id===selected&&c.token===token){renderPending();notice(fail(e));}}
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
$("attachment").onchange=async e=>{const file=e.target.files?.[0],c=nowRoom();e.target.value="";if(!file||!token)return;if(file.size>20*1024*1024){notice("File limit is 20 MiB in this preview.");return;}if(!confirm("Share "+file.name+" with this conversation?"))return;
 notice("Uploading "+file.name+"…");try{const data=await readBase64(file);if(!current(c))return;await invoke("upload_file",{id:c.id,token:c.token,name:file.name,data,voice:false});if(current(c)){notice("Attachment shared.");refreshMessages({force:true});}}
 catch(e){if(current(c))notice(fail(e))}
};
function openWorkspace(t){if(!selected)return;const a=currentAccount();if(!a)return;
 if(!confirm("Open the server's full Talk workspace for "+a.username+"? Sign in there with this same account. This isolated web session may need a new login when reopened."))return;
 invoke("open_workspace",{id:a.id,token:t}).catch(e=>notice(fail(e)));
}
$("fullTalk").onclick=()=>openWorkspace(null);
$("call").onclick=()=>openWorkspace(token);
$("browserCall").onclick=()=>invoke("open_call",{id:selected,token}).catch(e=>notice(fail(e)));
$("search").oninput=renderRooms;$("refresh").onclick=()=>{refreshRooms();refreshMessages({force:true});};
document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));renderRooms()});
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
$("closeDialog").onclick=()=>$("accountDialog").close();$("add").onclick=showAdd;$("welcomeAdd").onclick=showAdd;$("home").onclick=()=>{if(!selected)showAdd();else{saveDraft();resetRoom();renderRooms();}};
$("closeManage").onclick=()=>$("manageDialog").close();$("manageAdd").onclick=()=>{$("manageDialog").close();showAdd()};

$("theme").value=setting("theme","system");$("theme").onchange=()=>{storeSetting("theme",$("theme").value);applyTheme();};
$("manage").onclick=()=>{$("accountList").replaceChildren(...accounts.map(a=>{const row=make("div",null,"accountRow"),desc=make("div");desc.append(make("strong",a.username),make("p",a.server));row.append(desc,button("Clear cache",async()=>{if(!confirm("Delete saved conversations and messages for "+a.username+"?"))return;try{await invoke("clear_cache",{id:a.id});notice("Local snapshot cleared.");}catch(e){notice(fail(e));}}),button("Remove",async()=>{if(!confirm("Remove "+a.username+" from this device?"))return;try{await invoke("remove_account",{id:a.id});roomsByAccount.delete(a.id);for(const k of pendingSends.keys())if(k.startsWith(a.id+"|"))pendingSends.delete(k);caps.delete(a.id);for(const k of drafts.keys())if(k.startsWith(a.id+"|"))drafts.delete(k);for(const k of avatarCache.keys())if(k.startsWith("a:"+a.id+"|")||k.startsWith("f:"+a.id+":"))avatarCache.delete(k);await reloadAccounts();$("manageDialog").close();}catch(e){notice(fail(e))}}));return row;}));$("manageDialog").showModal();};
async function refreshDesktop(){
 try{const state=await invoke("desktop_state");if(!state||!Array.isArray(state.calls))return;
 $("callAlerts").hidden=state.calls.length===0;$("callAlerts").replaceChildren(...state.calls.map(c=>{const row=make("div",null,"callAlert");row.append(make("span","☎ "+c.name+" · "+c.user+" — Call active"),button("Join",async()=>{try{await invoke("join_detected_call",{id:c.id,token:c.token});}catch(e){notice(fail(e));}},"primary"),button("Dismiss",()=>invoke("dismiss_call",{id:c.id,token:c.token}).then(refreshDesktop).catch(e=>notice(fail(e)))));return row;}));
 $("notifications").checked=state.messageNotifications!==false;
 $("backgroundCalls").checked=state.callsEnabled;$("closeToTray").checked=state.trayEnabled;
 $("closeToTray").disabled=state.trayAvailable===false;
 $("trayStatus").hidden=state.trayAvailable!==false;
 }catch{}
}
$("backgroundCalls").onchange=()=>invoke("desktop_settings",{callsEnabled:$("backgroundCalls").checked,trayEnabled:$("closeToTray").checked,messageNotifications:$("notifications").checked}).catch(e=>notice(fail(e)));
$("notifications").onchange=$("backgroundCalls").onchange;
$("testNotification").onclick=()=>invoke("test_notification").then(()=>{$("notificationResult").textContent="Test requested. Check Windows Notification Center."}).catch(e=>{$("notificationResult").textContent=fail(e)});
$("closeToTray").onchange=$("backgroundCalls").onchange;
let availableUpdate=null,checkingUpdate=false,installingUpdate=false;
async function loadAppVersion(){
 try{const version=await invoke("app_version");if(typeof version==="string"){$("appVersion").textContent="v"+version;$("settingsVersion").textContent=version;}}
 catch{}
}
async function checkUpdate(manual=false){
 if(checkingUpdate||installingUpdate)return;
 checkingUpdate=true;$("checkUpdate").disabled=true;
 if(manual)$("updateStatus").textContent="Checking…";
 try{
  const result=await invoke("check_update");if(!result?.status)throw new Error("Update channel unavailable");
  $("updateStatus").textContent=result.message;
  availableUpdate=result.status==="available"?result.version:null;
  $("updateBanner").hidden=!availableUpdate;
  $("settingsInstallUpdate").hidden=!availableUpdate;
  $("manualUpdateHelp").hidden=result.status!=="unconfigured";
  $("updateSummary").textContent=availableUpdate?"Update "+availableUpdate+" is available":"";
 }catch(e){$("updateStatus").textContent=fail(e);}
 finally{checkingUpdate=false;$("checkUpdate").disabled=false;}
}
async function installAvailableUpdate(){
 if(installingUpdate||!availableUpdate||!confirm("Install the verified update now? Talk will restart. Finish your calls first."))return;
 installingUpdate=true;$("installUpdate").disabled=true;$("settingsInstallUpdate").disabled=true;$("checkUpdate").disabled=true;
 $("updateStatus").textContent="Downloading and verifying update…";
 try{await invoke("install_update",{version:availableUpdate});}
 catch(e){$("updateStatus").textContent=fail(e);notice(fail(e));}
 finally{installingUpdate=false;$("installUpdate").disabled=false;$("settingsInstallUpdate").disabled=false;$("checkUpdate").disabled=false;}
}
$("checkUpdate").onclick=()=>checkUpdate(true);$("openReleases").onclick=()=>invoke("open_releases").catch(e=>notice(fail(e)));
$("dismissUpdate").onclick=()=>$("updateBanner").hidden=true;
$("installUpdate").onclick=installAvailableUpdate;$("settingsInstallUpdate").onclick=installAvailableUpdate;
$("quitTalk").onclick=()=>{if(confirm("Quit Talk completely? Background call detection will stop."))invoke("quit_talk").catch(e=>notice(fail(e)));};
loadAppVersion();
setInterval(refreshDesktop,3000);refreshDesktop();setTimeout(()=>checkUpdate(),1500);setInterval(()=>checkUpdate(),6*60*60*1000);
window.__TAURI__.event?.listen?.("rooms-changed",()=>{void refreshRooms();}).catch(()=>{});
setInterval(refreshRooms,15000);setInterval(()=>refreshMessages(),3000);reloadAccounts(null,true).catch(e=>notice(fail(e)));
