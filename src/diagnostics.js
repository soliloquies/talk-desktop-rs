"use strict";
(()=>{
 const dialog=$("manageDialog"), panel=document.querySelector('[data-settings-panel="diagnostics"]');
 for(const select of dialog.querySelectorAll("select:not([hidden])")){
  const field=make("span",null,"selectField");select.before(field);field.append(select);
 }
 const active=()=>dialog.open&&!panel.hidden&&!document.hidden;
 let timer=null, revision=0, accountId=null, visible=false, pending=false, inFlight=false, checkedAt=0;
 const labels={online:"Connected",error:"Unavailable",unknown:"Not verified",checking:"Checking…"};
 function paint(kind,status,detail,ms){
  const badge=$("diag"+kind);const label=labels[status]||labels.unknown, description=detail+(Number.isFinite(ms)?" · "+ms+" ms":""), el=$("diag"+kind+"Detail");
  if(badge.dataset.state!==status)badge.dataset.state=status;if(badge.textContent!==label)badge.textContent=label;if(el.textContent!==description)el.textContent=description;
 }
 function paintSignal(){
  if(!token||!selected){paint("Signal","unknown","No conversation selected; background polling remains available.");return;}
  if(signalStatus==="connected")paint("Signal","online","Current room signaling session connected.");
  else if(signalStatus==="unavailable")paint("Signal","error","Live signaling unavailable; polling fallback.");
  else paint("Signal","checking","Waiting for current room signaling session.");
 }
 function paintSync(){
  const last=roomSyncTimes.get(selected);
  if(!selected||!last)paint("Sync","unknown","No successful refresh in this session");
  else paint("Sync",errors.has(selected)?"error":"online","Last successful refresh · "+new Date(last).toLocaleTimeString());
 }
 function clear(){
  revision++;pending=false;checkedAt=0;accountId=selected;
  $("connectivityCopyStatus").textContent="";$("connectivityCopyFallback").hidden=true;$("connectivityCopyFallback").value="";
  $("diagnosticAccount").textContent=currentAccount()?currentAccount().username+" · "+hostLabel(currentAccount()):"No account selected";
  paint("Server","unknown","Authenticated API check");
  $("diagnosticChecked").textContent="Checks repeat every 15 seconds while this page is open.";
  $("connectivityRefresh").disabled=!selected;
  paintSignal();paintSync();
 }
 async function check(){
  if(!active()||!selected||pending||inFlight)return;
  const id=selected, r=++revision;pending=true;inFlight=true;
  $("connectivityRefresh").disabled=true;
  if(!checkedAt){paint("Server","checking","Checking authenticated API");}
  try{
   const result=await invoke("connectivity_probe",{id});
   if(r!==revision||!active()||id!==selected)return;
   const value=result.server;
   if(!value||!Object.hasOwn(labels,value.status))throw Error("Invalid connectivity result");
   paint("Server",value.status,String(value.detail||""),value.latencyMs);
  }catch{
   if(r!==revision||!active()||id!==selected)return;
   paint("Server","error","Connectivity check failed or account unavailable");
  }finally{
   inFlight=false;
   if(r===revision&&active()&&id===selected){
    pending=false;checkedAt=Date.now();$("connectivityRefresh").disabled=false;
    $("diagnosticChecked").textContent="Last checked "+new Date(checkedAt).toLocaleTimeString()+" · automatically refreshes every 15 seconds";
   }
  }
 }
 function tick(){
  if(!active()){if(visible){visible=false;revision++;pending=false;clearInterval(timer);timer=null;}return;}
  if(!visible||accountId!==selected){
   visible=true;clear();void check();
   if(!timer)timer=setInterval(tick,1000);
  }else if(!pending&&Date.now()-checkedAt>=15000)void check();
  paintSignal();paintSync();
 }
 $("connectivityRefresh").onclick=check;
 $("copyConnectivity").onclick=async()=>{
  // Exclude server URLs, usernames and application credentials from copied diagnostics.
  const summary=[...["Server","Signal","Sync"].map(k=>k+": "+$("diag"+k).textContent+" · "+$("diag"+k+"Detail").textContent),$("diagnosticChecked").textContent].join("\n");
  try{await navigator.clipboard.writeText(summary);$("connectivityCopyStatus").textContent="Copied";$("connectivityCopyFallback").hidden=true;}
  catch{const field=$("connectivityCopyFallback");field.value=summary;field.hidden=false;field.focus();field.select();$("connectivityCopyStatus").textContent="Select and copy the summary.";}
 };

 const observer=new MutationObserver(tick);
 observer.observe(dialog,{attributes:true,attributeFilter:["open"]});
 observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});
 document.addEventListener("visibilitychange",tick);
 dialog.addEventListener("close",tick);
})();
