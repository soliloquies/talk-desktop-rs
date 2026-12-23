"use strict";
// Calendar occupies its own account-scoped dialog, independent of chat scroll and drafts.
(() => {
const el=id=>document.getElementById(id), dialog=el("calendarDialog"), grid=el("calGrid"), agenda=el("calAgenda"), detail=el("calDetail"), status=el("calStatus"), chooser=el("calChoice");
let accountId=null, revision=0, calendars=[], events=[], month=new Date(), day="", saving=false, loading=false;
const pad=n=>String(n).padStart(2,"0");
const dayKey=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseDay=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};
const addDay=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const localValue=d=>dayKey(d)+"T"+pad(d.getHours())+":"+pad(d.getMinutes());
const firstMonth=d=>new Date(d.getFullYear(),d.getMonth(),1);
const active=(r,id=accountId)=>dialog.open&&r===revision&&id===accountId&&id===selected;
const col=()=>calendars.find(c=>c.href===chooser.value);
const say=s=>status.textContent=s;
const fmt=d=>d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
function dateKey(v,all){if(all)return String(v).slice(0,10);const d=new Date(v);return Number.isFinite(+d)?dayKey(d):"";}
function onDay(e,k){const start=dateKey(e.start,e.allDay);if(!start)return false;let end=dateKey(e.end,e.allDay)||start;
 if(e.allDay)return k>=start&&(end>start?k<end:k===start);
 if(e.end){const d=new Date(e.end);if(Number.isFinite(+d)&&d.getHours()===0&&d.getMinutes()===0&&d.getSeconds()===0&&end>start)end=dayKey(addDay(d,-1));}
 return k>=start&&k<=end;
}
function timeLabel(e){
 if(e.allDay){const end=e.end?dayKey(addDay(parseDay(e.end),-1)):e.start;return e.start===end?"All day · "+e.start:"All day · "+e.start+" – "+end;}
 const a=new Date(e.start),b=new Date(e.end);if(!Number.isFinite(+a))return "Time unavailable";
 const fmtTime=d=>d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
 return dayKey(a)+" · "+fmtTime(a)+(Number.isFinite(+b)?" – "+(dayKey(a)===dayKey(b)?"":dayKey(b)+" ")+fmtTime(b):"")+(String(e.start).endsWith("Z")||/[+-]\d\d:\d\d$/.test(e.start)?"":" · floating time");
}
function render(){
 if(!dialog.open)return;
 el("calMonth").textContent=month.toLocaleDateString(undefined,{month:"long",year:"numeric"});
 grid.replaceChildren();
 for(const name of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"])grid.append(make("span",name,"calWeekday"));
 const start=firstMonth(month),offset=(start.getDay()+6)%7,first=addDay(start,-offset);
 for(let i=0;i<42;i++){const d=addDay(first,i),key=dayKey(d),rows=events.filter(e=>onDay(e,key)),b=button(null,()=>{day=key;detail.replaceChildren();if(d.getMonth()!==month.getMonth()||d.getFullYear()!==month.getFullYear()){month=firstMonth(d);void loadEvents();}else render();},"calDay");
  b.setAttribute("aria-label",key+(rows.length?" · "+rows.length+" events":""));b.setAttribute("aria-pressed",String(key===day));if(dayKey(new Date())===key)b.classList.add("today");if(d.getMonth()!==month.getMonth())b.classList.add("outside");
  b.append(make("span",d.getDate(),"calDayNumber"));const marks=make("span",null,"calMarks");for(let j=0;j<Math.min(rows.length,3);j++)marks.append(make("span",null,"calDot"));if(rows.length>3)marks.append(make("small","+"+(rows.length-3)));b.append(marks);grid.append(b);
 }
 el("calDayHeading").textContent=day?fmt(parseDay(day)):"Events";
 const rows=events.filter(e=>onDay(e,day)).sort((a,b)=>Number(b.allDay)-Number(a.allDay)||a.start.localeCompare(b.start));
 agenda.replaceChildren();
 if(!rows.length)agenda.append(make("p",loading?"Loading events…":col()?"No events on this day.":"Choose an available calendar.","muted"));
 for(const e of rows){const b=button(null,()=>showEvent(e),"calEvent");b.append(make("span",null,"calEventMark"));const content=make("span",null,"calEventText");content.append(make("strong",e.title||"(Untitled event)"),make("small",timeLabel(e)));b.append(content);agenda.append(b);}
 el("calNew").disabled=!col()?.writable||loading||saving;
}
async function loadEvents(){
 const id=accountId,r=++revision,c=col();events=[];detail.replaceChildren();loading=true;render();chooser.disabled=saving;
 if(!c){loading=false;render();return;}
 say("Loading calendar…");const first=addDay(firstMonth(month),-7),last=addDay(new Date(month.getFullYear(),month.getMonth()+1,1),7);
 // Maximum 46 days; UTC bounds include neighbouring local days.
 try{const page=await invoke("calendar_events",{id,calendar:c.href,start:first.toISOString(),end:last.toISOString()});if(!active(r,id))return;
  if(!Array.isArray(page?.events))throw Error("Invalid calendar response");events=page.events;const skipped=Number(page.skipped)||0;say(events.length+" events loaded"+(skipped?" · "+skipped+" unsupported or unavailable":"")+(c.writable?"":" · Read-only"));
 }catch(e){if(active(r,id))say(fail(e));}finally{if(active(r,id)){loading=false;render();}}
}
async function loadCalendars(){
 const id=accountId,r=++revision,previous=chooser.value;calendars=[];events=[];loading=true;chooser.replaceChildren();detail.replaceChildren();say("Finding calendars…");render();
 try{const result=await invoke("calendar_list",{id});if(!active(r,id))return;if(!Array.isArray(result))throw Error("Invalid calendar list");calendars=result;
  for(const c of calendars){const o=make("option",c.name+(c.writable?"":" (read-only)"));o.value=c.href;chooser.append(o);}
  if(calendars.some(c=>c.href===previous))chooser.value=previous;if(!calendars.length){say("No event calendars available.");loading=false;render();return;}await loadEvents();
 }catch(e){if(active(r,id)){say(fail(e));loading=false;render();}}
}
function close(){revision++;accountId=null;events=[];calendars=[];saving=false;loading=false;if(dialog.open)dialog.close();for(const x of dialog.querySelectorAll("button,select"))x.disabled=false;detail.replaceChildren();agenda.replaceChildren();chooser.replaceChildren();grid.replaceChildren();}
function open(){const a=currentAccount();if(!a){notice("Add an account first.");return;}if(dialog.open)return;accountId=a.id;month=firstMonth(new Date());day=dayKey(new Date());el("calAccount").textContent=a.username+" · "+hostLabel(a);dialog.showModal();void loadCalendars();}
dialog.addEventListener("close",()=>{if(!dialog.open&&accountId!==null)close();});
dialog.addEventListener("cancel",e=>{if(saving)e.preventDefault();});
el("calClose").onclick=()=>{if(!saving)close();};
el("calendarNav").onclick=open;chooser.onchange=()=>{if(!saving)void loadEvents();};
el("calRefresh").onclick=()=>{if(!saving)void loadCalendars();};
function move(n){month=new Date(month.getFullYear(),month.getMonth()+n,1);day=dayKey(month);void loadEvents();}
el("calPrev").onclick=()=>{if(!saving)move(-1);};el("calNext").onclick=()=>{if(!saving)move(1);};
el("calToday").onclick=()=>{if(!saving){month=firstMonth(new Date());day=dayKey(new Date());void loadEvents();}};
el("calNew").onclick=()=>editEvent();
function showEvent(e){
 if(saving)return;detail.replaceChildren(make("h3",e.title||"(Untitled event)"),make("p",timeLabel(e)));
 if(e.location)detail.append(make("p","Location: "+e.location));
 if(e.description)detail.append(make("p",e.description,"calDescription"));
 if(e.reminder)detail.append(make("p","Reminder: "+e.reminder+" minutes before"));
 if(e.recurring)detail.append(make("p","Recurring event","muted"));
 if(col()?.writable&&e.editable){const actions=make("div",null,"calActions");actions.append(button("Edit event",()=>editEvent(e)),button("Delete event",()=>confirmDelete(e),"danger"));detail.append(actions);}
 else detail.append(make("p","Read-only in Talk Desktop RS. Manage this event in Nextcloud Calendar.","muted"));
}
function confirmDelete(e){detail.replaceChildren(make("h3","Delete event?"),make("p",e.title||"(Untitled event)"),make("p","This removes the event from the server calendar."));const actions=make("div",null,"calActions");actions.append(button("Cancel",()=>showEvent(e)),button("Delete",()=>void save("delete",e,null),"danger"));detail.append(actions);}
function field(form,label,type,value){const wrap=make("label",label),input=make(type==="textarea"?"textarea":"input");if(type!=="textarea")input.type=type;input.value=value||"";wrap.append(input);form.append(wrap);return input;}
function editEvent(e){
 if(!col()?.writable||saving)return;detail.replaceChildren(make("h3",e?"Edit event":"New event"));
 const form=make("form",null,"calForm"),title=field(form,"Title","text",e?.title);title.required=true;title.maxLength=200;
 const allWrap=make("label",null,"calCheck"),all=make("input");all.type="checkbox";all.checked=!!e?.allDay;allWrap.append(all,make("span","All day"));form.append(allWrap);
 const startLabel=make("label","Starts"),start=make("input"),endLabel=make("label","Ends"),end=make("input");startLabel.append(start);endLabel.append(end);form.append(startLabel,endLabel);
 const location=field(form,"Location","text",e?.location),description=field(form,"Description","textarea",e?.description);
 const remind=field(form,"Reminder (minutes before, blank for none)","number",e?.reminder?String(e.reminder):"");remind.min="1";remind.max="10080";remind.step="1";
 function setTypes(first=false){const oldStart=start.value,oldEnd=end.value;start.type=end.type=all.checked?"date":"datetime-local";start.required=end.required=true;
  const d=parseDay(day);d.setHours(9);const next=new Date(+d+3600000);
  if(all.checked){start.value=first&&e?e.start.slice(0,10):oldStart.slice(0,10)||day;end.value=first&&e&&e.end?dayKey(addDay(parseDay(e.end),-1)):oldEnd.slice(0,10)||start.value;remind.disabled=true;endLabel.firstChild.textContent="Through (inclusive)";}
  else{const a=first&&e?new Date(e.start):d,b=first&&e?.end?new Date(e.end):next;start.value=oldStart.length===10?oldStart+"T09:00":localValue(Number.isFinite(+a)?a:d);end.value=oldEnd.length===10?oldEnd+"T10:00":localValue(Number.isFinite(+b)?b:next);remind.disabled=false;endLabel.firstChild.textContent="Ends";}
 }
 setTypes(true);all.onchange=()=>setTypes();const actions=make("div",null,"calActions"),cancel=button("Cancel",()=>e?showEvent(e):detail.replaceChildren()),submit=make("button",e?"Save changes":"Create event","primary");submit.type="submit";actions.append(cancel,submit);form.append(actions);detail.append(form);
 form.onsubmit=ev=>{ev.preventDefault();if(saving)return;let s=start.value,t=end.value;if(all.checked){if(t<s){say("End date must not precede start.");return;}t=dayKey(addDay(parseDay(t),1));}else{const a=new Date(s),b=new Date(t);if(!Number.isFinite(+a)||!Number.isFinite(+b)||b<=a||localValue(a)!==s||localValue(b)!==t){say("Choose valid local times with end after start (check daylight saving).");return;}s=a.toISOString();t=b.toISOString();}
  void save(e?"edit":"create",e||null,{title:title.value,start:s,end:t,allDay:all.checked,location:location.value,description:description.value,reminder:!all.checked&&remind.value?Number(remind.value):null});};
 title.focus();
}
async function save(action,e,draft){
 if(saving||!col()?.writable)return;const id=accountId,r=revision,c=col();saving=true;say(action==="delete"?"Deleting event…":"Saving event…");const controls=[...dialog.querySelectorAll("button,input,select,textarea")],states=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
 try{await invoke("calendar_save",{id,calendar:c.href,href:e?.href??null,etag:e?.etag??null,draft,action});if(active(r,id)){detail.replaceChildren();saving=false;controls.forEach((x,i)=>x.disabled=states[i]);await loadEvents();}}
 catch(err){if(active(r,id)){say(fail(err));saving=false;controls.forEach((x,i)=>x.disabled=states[i]);}}
}
window.TalkCalendar={close,open};
})();
