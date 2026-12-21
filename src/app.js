"use strict";
const $=id=>document.getElementById(id);
const invoke=(name,args={})=>window.__TAURI__.core.invoke(name,args);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
let accounts=[], selected=null, token=null, generation=0, loginId=null, loginRun=0, busyRooms=false,busyMessages=false, allMessages=new Map(), oldest=null, canLoadOlder=true;
const roomsByAccount=new Map(); const errors=new Map();
const roomName=r=>r.displayName||r.name||"Conversation";
const fail=e=>typeof e==='string'?e:String(e?.message||e);
const notice=s=>{$("notice").textContent=s||""};
const currentAccount=()=>accounts.find(a=>a.id===selected);
const room=()=> (roomsByAccount.get(selected)||[]).find(r=>r.token===token);
const preview=r=>r.lastMessage?.message||"";
function renderRail(){
  $("accountRail").replaceChildren(...accounts.map(a=>{
    const b=make("button",a.username.slice(0,2).toUpperCase(),"avatarAccount"+(a.id===selected?" active":""));
    const count=(roomsByAccount.get(a.id)||[]).reduce((v,r)=>v+Number(r.unreadMessages||0),0);
    if(count)b.append(make("span",count>99?"99+":count,"badge"));
    b.title=a.username+" · "+a.server+(errors.has(a.id)?" · disconnected":"");b.setAttribute("aria-label",b.title);
    b.onclick=()=>selectAccount(a.id);return b;
  }));
}
function renderRooms(){
 const query=$("search").value.toLowerCase();
 const items=(roomsByAccount.get(selected)||[]).filter(r=>roomName(r).toLowerCase().includes(query)).sort((a,b)=>Number(b.lastActivity||0)-Number(a.lastActivity||0));
 const content=items.map(r=>{
   const b=make("button",null,"room"+(r.token===token?" active":""));b.append(make("span",roomName(r).slice(0,2).toUpperCase(),"avatar"));
   const body=make("span",null,"roomBody");body.append(make("span",roomName(r),"roomName"),make("span",preview(r),"preview"));b.append(body);
   if(Number(r.unreadMessages)>0)b.append(make("span",r.unreadMessages,"unread"));b.onclick=()=>selectRoom(r.token);return b;
 });
 $("rooms").replaceChildren(...(content.length?content:[make("p",selected?"No matching conversations":"No connected accounts","noRooms")]));
 const a=currentAccount();$("accountTitle").textContent=a?.username||"Talk Desktop RS";$("accountServer").textContent=a?.server||"Connect to Nextcloud";
 $("connection").textContent=selected?(errors.get(selected)||"Connected · syncing"):"No account connected";
}
function renderMessages(follow=true){
 const pane=$("messages");const oldHeight=pane.scrollHeight;const oldTop=pane.scrollTop;
 const list=[...allMessages.values()].sort((a,b)=>Number(a.id)-Number(b.id));
 const nodes=[];
 if(canLoadOlder&&list.length){const older=make("button","Load earlier messages","older");older.onclick=()=>refreshMessages(true);nodes.push(older);}
 for(const message of list){
   const mine=message.actorType==="users"&&message.actorId===currentAccount()?.username;
   const el=make("article",null,"message"+(mine?" mine":""));
   const t=message.timestamp?new Date(message.timestamp*1000).toLocaleString():"";
   el.append(make("div",(mine?"You":message.actorDisplayName||message.actorId||"System")+" · "+t,"meta"));
   let str=String(message.message||"");
   for(const [key,val] of Object.entries(message.messageParameters||{})){str=str.split("{"+key+"}").join(String(val.name||val.id||key));}
   el.append(make("div",str||"[Unsupported message type]","bubble"));nodes.push(el);
 }
 if(!list.length)nodes.push(make("div","No messages yet.","empty"));
 pane.replaceChildren(...nodes);pane.scrollTop=follow?pane.scrollHeight:Math.max(0,oldTop+pane.scrollHeight-oldHeight);
}
function emptyThread(){
 $("roomTitle").textContent="Conversations";$("threadStatus").textContent="Select a conversation";$("composer").hidden=true;$("call").hidden=true;
 $("messages").replaceChildren(make("div",selected?"Choose a conversation from the sidebar.":"Add an account to get started.","empty"));
}
function selectAccount(id){
 selected=id;token=null;generation++;allMessages.clear();notice("");renderRail();renderRooms();emptyThread();refreshRooms();
}
function selectRoom(t){
 token=t;generation++;allMessages=new Map();oldest=null;canLoadOlder=true;notice("");$("roomTitle").textContent=roomName(room()||{});$("threadStatus").textContent="Text chat · browser call handoff";
 $("composer").hidden=false;$("call").hidden=false;$("messages").replaceChildren(make("p","Loading messages…","empty"));$("message").value="";renderRooms();refreshMessages();
}
async function refreshRooms(){
 if(busyRooms)return;busyRooms=true;
 try{await Promise.all(accounts.map(async a=>{try{const data=await invoke("list_rooms",{id:a.id});if(accounts.some(x=>x.id===a.id)){roomsByAccount.set(a.id,Array.isArray(data)?data:[]);errors.delete(a.id);}}catch(e){errors.set(a.id,fail(e));}}));renderRail();renderRooms();}
 finally{busyRooms=false;}
}
async function refreshMessages(older=false,force=false){
 if(!selected||!token||(busyMessages&&!force)||(older&&(!oldest||!canLoadOlder)))return;
 const g=generation,a=selected,t=token;busyMessages=true;
 try{
   const data=await invoke("get_messages",{id:a,token:t,before:older?oldest:null});if(g!==generation)return;
   if(!Array.isArray(data))throw Error("Unexpected messages response");
   if(older||!allMessages.size)canLoadOlder=data.length>=50;
   for(const m of data)allMessages.set(Number(m.id),m);
   if(allMessages.size)oldest=Math.min(...allMessages.keys());
   const pane=$("messages"),bottom=pane.scrollHeight-pane.scrollTop-pane.clientHeight<80;
   renderMessages(!older&&(bottom||force));notice("");
 }catch(e){if(g===generation)notice(fail(e));}
 finally{busyMessages=false;if(g!==generation&&token)refreshMessages();}
}
async function reloadAccounts(id){
 accounts=await invoke("accounts");if(id)selected=id;else if(!accounts.some(a=>a.id===selected))selected=accounts[0]?.id||null;
 renderRail();renderRooms();emptyThread();await refreshRooms();
}
function showAdd(){ $("server").value="";$("loginStatus").textContent="";$("accountDialog").showModal();}
function setLogin(s){$("loginStatus").textContent=s;}
async function finishLogin(a){loginId=null;$("password").value="";$("accountDialog").close();generation++;token=null;await reloadAccounts(a.id);}
function delay(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
$("loginForm").onsubmit=async e=>{
 e.preventDefault();const run=++loginRun;$("browserLogin").disabled=true;setLogin("Opening browser…");
 try{
  const id=await invoke("begin_login",{server:$("server").value});if(run!==loginRun){await invoke("cancel_login",{id});return;}loginId=id;
  setLogin("Approve access in your browser. Waiting for authorization…");
  for(let i=0;i<115&&run===loginRun;i++){await delay(5000);if(run!==loginRun)return;const a=await invoke("poll_login",{id});if(a){await finishLogin(a);return;}}
  if(run===loginRun)setLogin("Authorization expired. Please try again.");
 }catch(e){if(run===loginRun)setLogin(fail(e));}
 finally{if(run===loginRun){if(loginId)invoke("cancel_login",{id:loginId}).catch(()=>{});loginId=null;$("browserLogin").disabled=false;}}
};
$("manualForm").onsubmit=async e=>{
 e.preventDefault();if(!$("server").reportValidity())return;const b=e.submitter;b.disabled=true;setLogin("Connecting…");
 try{const a=await invoke("add_account",{server:$("server").value,username:$("username").value,password:$("password").value});await finishLogin(a);}
 catch(e){setLogin(fail(e));}finally{b.disabled=false;$("password").value="";}
};
$("accountDialog").addEventListener("close",()=>{loginRun++;if(loginId)invoke("cancel_login",{id:loginId}).catch(()=>{});loginId=null;$("browserLogin").disabled=false;$("password").value=""});
$("closeDialog").onclick=()=>$("accountDialog").close();
$("add").onclick=showAdd;$("welcomeAdd").onclick=showAdd;
$("closeManage").onclick=()=>$("manageDialog").close();
$("manageAdd").onclick=()=>{$("manageDialog").close();showAdd();};
$("manage").onclick=()=>{
 $("accountList").replaceChildren(...accounts.map(a=>{
   const row=make("div",null,"accountRow");const desc=make("div");desc.append(make("strong",a.username),make("p",a.server));row.append(desc);
   const b=make("button","Remove");b.onclick=async()=>{if(!confirm("Remove "+a.username+" from this device?"))return;try{await invoke("remove_account",{id:a.id});roomsByAccount.delete(a.id);generation++;token=null;await reloadAccounts();$("manageDialog").close();}catch(e){notice(fail(e));}};row.append(b);return row;
 }));$("manageDialog").showModal();
};
$("search").oninput=renderRooms;$("refresh").onclick=()=>{refreshRooms();refreshMessages(false,true);};
$("composer").onsubmit=async e=>{
 e.preventDefault();const message=$("message").value;if(!message.trim()||!token)return;const a=selected,t=token,g=generation;e.submitter.disabled=true;
 try{const result=await invoke("send_message",{id:a,token:t,message});if(g===generation){$("message").value="";if(result?.id)allMessages.set(Number(result.id),result);renderMessages();await refreshMessages(false,true);}}
 catch(e){notice(fail(e));}finally{e.submitter.disabled=false;}
};
$("message").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();$("composer").requestSubmit();}});
$("call").onclick=()=>invoke("open_call",{id:selected,token}).catch(e=>notice(fail(e)));
setInterval(refreshRooms,30000);setInterval(()=>refreshMessages(),8000);
reloadAccounts().catch(e=>notice(fail(e)));
