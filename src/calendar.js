"use strict";
// Calendar occupies its own account-scoped dialog, independent of chat scroll and drafts.
(() => {
const el=id=>document.getElementById(id), dialog=el("calendarDialog"), grid=el("calGrid"), agenda=el("calAgenda"), detail=el("calDetail"), status=el("calStatus"), chooser=el("calChoice"),zoneChoice=el("calZone");
let accountId=null, revision=0, calendars=[], events=[], month=new Date(), day="", saving=false, loading=false, displayZone="UTC";
const pad=n=>String(n).padStart(2,"0");
const dayKey=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseDay=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};
const addDay=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const deviceZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const validZone=z=>{try{new Intl.DateTimeFormat("en",{timeZone:z});return !!z;}catch{return false;}};
const zones=()=>[...new Set([deviceZone(),"Asia/Shanghai","Asia/Hong_Kong","UTC","America/New_York","America/Los_Angeles","Europe/London","Asia/Tokyo",...(Intl.supportedValuesOf?.("timeZone")||[])])].filter(validZone);
function fillZones(select,value){select.replaceChildren();for(const z of [...new Set([value,...zones()])].filter(validZone)){const o=make("option",z.replaceAll("_"," "));o.value=z;select.append(o);}select.value=value;}
const zoneFormatters=new Map();
function zoneParts(d,z=displayZone){if(!Number.isFinite(+d))return null;if(!zoneFormatters.has(z))zoneFormatters.set(z,new Intl.DateTimeFormat("en-CA",{timeZone:z,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}));const p=Object.fromEntries(zoneFormatters.get(z).formatToParts(d).map(x=>[x.type,x.value]));return {date:p.year+"-"+p.month+"-"+p.day,time:p.hour+":"+p.minute,second:p.second};}
const zonedValue=(d,z)=>{const p=zoneParts(d,z);return p?p.date+"T"+p.time:"";};
const today=()=>zoneParts(new Date()).date;
const floating=v=>typeof v==="string"&&!/(Z|[+-]\d\d:\d\d)$/i.test(v);
const eventWall=(v,z)=>floating(v)?String(v).slice(0,16):zonedValue(new Date(v),z);
const colorOf=c=>/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c?.color||"")?c.color.slice(0,7):"";
function colorMark(mark,c){const color=colorOf(c);if(color)mark.style.backgroundColor=color;return mark;}

const firstMonth=d=>new Date(d.getFullYear(),d.getMonth(),1);
const active=(r,id=accountId)=>dialog.open&&r===revision&&id===accountId&&id===selected;
const col=()=>calendars.find(c=>c.href===chooser.value);
const visibleCalendars=()=>chooser.value==="all"?calendars:col()?[col()]:[];
const eventCol=e=>calendars.find(c=>c.href===e?.calendarHref);
const writeCalendars=()=>visibleCalendars().filter(c=>c.writable);
const say=s=>status.textContent=s;
const fmt=d=>d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
function dateKey(v,all){if(!v)return "";if(all||floating(v))return String(v).slice(0,10);return zoneParts(new Date(v))?.date||"";}
function eventRange(e){const start=dateKey(e.start,e.allDay);if(!start)return {};let end=dateKey(e.end,e.allDay)||start;
 if(e.allDay)return {start,end:end>start?dayKey(addDay(parseDay(end),-1)):start};
 if(e.end){const midnight=floating(e.end)?e.end.slice(11,19)==="00:00:00":(()=>{const p=zoneParts(new Date(e.end));return p?.time==="00:00"&&p.second==="00";})();if(midnight&&end>start)end=dayKey(addDay(parseDay(end),-1));}
 return {start,end};
}
function timeLabel(e){
 if(e.allDay){const end=e.end>e.start?dayKey(addDay(parseDay(e.end),-1)):e.start;return e.start===end?"All day · "+e.start:"All day · "+e.start+" – "+end;}
 const a=eventWall(e.start,displayZone),b=e.end?eventWall(e.end,displayZone):"";if(!a)return "Time unavailable";
 return a.slice(0,10)+" · "+a.slice(11,16)+(b?" – "+(a.slice(0,10)===b.slice(0,10)?"":b.slice(0,10)+" ")+b.slice(11,16):"")+(floating(e.start)?" · floating time":" · "+displayZone);
}
function render(){
 if(!dialog.open)return;
 el("calMonth").textContent=month.toLocaleDateString(undefined,{month:"long",year:"numeric"});el("calMonth").title=el("calMonth").textContent;
 grid.replaceChildren();
 const ranges=events.map(e=>({e,...eventRange(e)})),on=k=>ranges.filter(x=>x.start&&k>=x.start&&k<=x.end).map(x=>x.e),currentDay=today();
 for(const name of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"])grid.append(make("span",name,"calWeekday"));
 const start=firstMonth(month),offset=(start.getDay()+6)%7,first=addDay(start,-offset);
 for(let i=0;i<42;i++){const d=addDay(first,i),key=dayKey(d),rows=on(key),b=button(null,()=>{day=key;detail.replaceChildren();if(d.getMonth()!==month.getMonth()||d.getFullYear()!==month.getFullYear()){month=firstMonth(d);void loadEvents();}else render();},"calDay");
  b.setAttribute("aria-label",key+(rows.length?" · "+rows.length+" events":""));b.setAttribute("aria-pressed",String(key===day));if(currentDay===key)b.classList.add("today");if(d.getMonth()!==month.getMonth())b.classList.add("outside");
  b.append(make("span",d.getDate(),"calDayNumber"));const marks=make("span",null,"calMarks");for(let j=0;j<Math.min(rows.length,3);j++)marks.append(colorMark(make("span",null,"calDot"),eventCol(rows[j])));if(rows.length>3)marks.append(make("small","+"+(rows.length-3)));b.append(marks);grid.append(b);
 }
 el("calDayHeading").textContent=day?fmt(parseDay(day)):"Events";
 const rows=on(day).sort((a,b)=>Number(b.allDay)-Number(a.allDay)||a.start.localeCompare(b.start));
 agenda.replaceChildren();
 if(!rows.length)agenda.append(make("p",loading?"Loading events…":visibleCalendars().length?"No events on this day.":"Choose an available calendar.","muted"));
 for(const e of rows){const b=button(null,()=>showEvent(e),"calEvent");b.append(colorMark(make("span",null,"calEventMark"),eventCol(e)));const content=make("span",null,"calEventText");content.append(make("strong",e.title||"(Untitled event)"),make("small",timeLabel(e)),make("small",(eventCol(e)?.name||"Calendar")+(e.kind==="VTODO"?" · Task":e.kind==="VJOURNAL"?" · Journal":"")+(e.status?" · "+e.status:"")));b.append(content);agenda.append(b);}
 el("calNew").disabled=!writeCalendars().length||loading||saving;
}
async function loadEvents(){
 const id=accountId,r=++revision,visible=visibleCalendars();events=[];detail.replaceChildren();loading=true;render();chooser.disabled=saving;
 if(!visible.length){loading=false;render();return;}
 say("Loading calendars…");
 const start=firstMonth(month),offset=(start.getDay()+6)%7,first=addDay(start,-offset-1),last=addDay(first,44);
 // UTC range covers the complete 42-day grid plus one day either side for all time zones.
 const bounds={start:dayKey(first)+"T00:00:00Z",end:dayKey(last)+"T00:00:00Z"};
 const jobs=visible.flatMap(c=>(c.components?.length?c.components:["VEVENT"]).map(component=>({c,component})));
 let skipped=0,failed=[],loaded=0;
 for(let i=0;i<jobs.length;i+=4){
  const batch=await Promise.all(jobs.slice(i,i+4).map(async({c,component})=>{try{const page=await invoke("calendar_events",{id,calendar:c.href,...bounds,component});if(!Array.isArray(page?.events))throw Error("Invalid calendar response");return {c,component,page};}catch(e){return {c,component,error:fail(e)};}}));
  if(!active(r,id))return;
  for(const x of batch){if(x.error){failed.push(x.c.name+" / "+x.component+": "+x.error);continue;}loaded++;skipped+=Number(x.page.skipped)||0;events.push(...x.page.events.map(e=>({...e,calendarHref:x.c.href,kind:e.kind||x.component})));} 
  say(events.length+" events loaded · "+Math.min(i+4,jobs.length)+"/"+jobs.length+" queries");render();
 }
 if(!active(r,id))return;loading=false;
 say(events.length+" events loaded · "+visible.length+" calendar"+(visible.length===1?"":"s")+(skipped?" · "+skipped+" unsupported or unavailable":"")+(failed.length?" · "+failed.length+" queries failed (partial results)":"")+(visible.length===1&&!visible[0].writable?" · Read-only":""));
 status.title=failed.join("\n");if(failed.length){const p=make("p",failed.join(" · "),"calWarning");detail.append(p);}render();
}
async function loadCalendars(){
 const id=accountId,r=++revision,previous=chooser.value;calendars=[];events=[];loading=true;chooser.replaceChildren();detail.replaceChildren();say("Finding calendars…");render();
 try{const result=await invoke("calendar_list",{id});if(!active(r,id))return;if(!Array.isArray(result))throw Error("Invalid calendar list");calendars=result;
  const all=make("option","All calendars");all.value="all";chooser.append(all);
  for(const c of calendars){const o=make("option",c.name+(c.writable?"":" (read-only)"));o.value=c.href;chooser.append(o);}
  chooser.value=calendars.some(c=>c.href===previous)?previous:"all";if(!calendars.length){say("No event calendars available.");loading=false;render();return;}await loadEvents();
 }catch(e){if(active(r,id)){say(fail(e));loading=false;render();}}
}
function close(){revision++;accountId=null;events=[];calendars=[];saving=false;loading=false;if(dialog.open)dialog.close();for(const x of dialog.querySelectorAll("button,select"))x.disabled=false;detail.replaceChildren();agenda.replaceChildren();chooser.replaceChildren();grid.replaceChildren();}
function open(){const a=currentAccount();if(!a){notice("Add an account first.");return;}if(dialog.open)return;accountId=a.id;const preferred=setting("calendar.zone."+accountId,deviceZone());displayZone=validZone(preferred)?preferred:deviceZone();fillZones(zoneChoice,displayZone);day=today();month=firstMonth(parseDay(day));el("calAccount").textContent=a.username+" · "+hostLabel(a);el("calAccount").title=el("calAccount").textContent;dialog.showModal();void loadCalendars();}
dialog.addEventListener("close",()=>{if(!dialog.open&&accountId!==null)close();});
dialog.addEventListener("cancel",e=>{if(saving)e.preventDefault();});
el("calClose").onclick=()=>{if(!saving)close();};
el("calendarNav").onclick=open;chooser.onchange=()=>{if(!saving)void loadEvents();};
el("calRefresh").onclick=()=>{if(!saving)void loadCalendars();};
zoneChoice.onchange=()=>{if(saving)return;displayZone=zoneChoice.value;storeSetting("calendar.zone."+accountId,displayZone);detail.replaceChildren();render();};
function move(n){month=new Date(month.getFullYear(),month.getMonth()+n,1);day=dayKey(month);void loadEvents();}
el("calPrev").onclick=()=>{if(!saving)move(-1);};el("calNext").onclick=()=>{if(!saving)move(1);};
el("calToday").onclick=()=>{if(!saving){day=today();month=firstMonth(parseDay(day));void loadEvents();}};
el("calNew").onclick=()=>editEvent();
function showEvent(e){
 if(saving)return;detail.replaceChildren(make("h3",e.title||"(Untitled event)"),make("p",timeLabel(e)));
 detail.append(make("p",eventCol(e)?.name||"Calendar","muted"));
 if(e.location)detail.append(make("p","Location: "+e.location));
 if(e.description)detail.append(make("p",e.description,"calDescription"));
 if(e.reminder)detail.append(make("p","Reminder: "+e.reminder+" minutes before"));
 if(e.recurring)detail.append(make("p","Recurring event","muted"));
 if(eventCol(e)?.writable&&e.editable){const actions=make("div",null,"calActions");actions.append(button("Edit event",()=>editEvent(e)),button("Delete event",()=>confirmDelete(e),"danger"));detail.append(actions);}
 else detail.append(make("p","Read-only in Talk Desktop RS. Manage this event in Nextcloud Calendar.","muted"));
}
function confirmDelete(e){detail.replaceChildren(make("h3","Delete event?"),make("p",e.title||"(Untitled event)"),make("p","This removes the event from the server calendar."));const actions=make("div",null,"calActions");actions.append(button("Cancel",()=>showEvent(e)),button("Delete",()=>void save("delete",e,null),"danger"));detail.append(actions);}
function field(form,label,type,value){const wrap=make("label",label),input=make(type==="textarea"?"textarea":"input");if(type!=="textarea")input.type=type;input.value=value||"";wrap.append(input);form.append(wrap);return input;}
function editEvent(e){
 if(saving||(!e&&!writeCalendars().length)||(e&&!eventCol(e)?.writable))return;detail.replaceChildren(make("h3",e?"Edit event":"New event"));
 const form=make("form",null,"calForm"),title=field(form,"Title","text",e?.title);title.required=true;title.maxLength=200;
 const targetLabel=make("label","Event calendar"),target=make("select");for(const c of e?[eventCol(e)]:writeCalendars()){const o=make("option",c.name);o.value=c.href;target.append(o);}target.disabled=!!e;targetLabel.append(target);form.append(targetLabel);
 const zoneLabel=make("label","Event time zone"),zone=make("select");fillZones(zone,displayZone);zoneLabel.append(zone);form.append(zoneLabel);zoneLabel.append(make("small","Times are interpreted in this time zone.","muted"));
 const allWrap=make("label",null,"calCheck"),all=make("input");all.type="checkbox";all.checked=!!e?.allDay;allWrap.append(all,make("span","All day"));form.append(allWrap);
 const startLabel=make("label","Starts"),start=make("input"),endLabel=make("label","Ends"),end=make("input");startLabel.append(start);endLabel.append(end);form.append(startLabel,endLabel);
 const location=field(form,"Location","text",e?.location),description=field(form,"Description","textarea",e?.description);
 const remind=field(form,"Reminder (minutes before, blank for none)","number",e?.reminder?String(e.reminder):"");remind.min="1";remind.max="10080";remind.step="1";
 function setTypes(first=false){const oldStart=start.value,oldEnd=end.value;start.type=end.type=all.checked?"date":"datetime-local";start.required=end.required=true;
   if(all.checked){start.value=first&&e?e.start.slice(0,10):oldStart.slice(0,10)||day;end.value=first&&e&&e.end?dayKey(addDay(parseDay(e.end),-1)):oldEnd.slice(0,10)||start.value;remind.disabled=true;zone.disabled=true;endLabel.firstChild.textContent="Through (inclusive)";}
  else{start.value=oldStart.length===10?oldStart+"T09:00":first&&e?eventWall(e.start,zone.value):day+"T09:00";end.value=oldEnd.length===10?oldEnd+"T10:00":first&&e?.end?eventWall(e.end,zone.value):day+"T10:00";remind.disabled=false;zone.disabled=false;endLabel.firstChild.textContent="Ends";}
 }
 setTypes(true);all.onchange=()=>setTypes();const actions=make("div",null,"calActions"),cancel=button("Cancel",()=>e?showEvent(e):detail.replaceChildren()),submit=make("button",e?"Save changes":"Create event","primary");submit.type="submit";actions.append(cancel,submit);form.append(actions);detail.append(form);
 form.onsubmit=ev=>{ev.preventDefault();if(saving)return;let s=start.value,t=end.value;if(all.checked){if(t<s){say("End date must not precede start.");return;}t=dayKey(addDay(parseDay(t),1));}else if(t<=s){say("End time must be after start time.");return;}
  void save(e?"edit":"create",e||null,{title:title.value,start:s,end:t,allDay:all.checked,location:location.value,description:description.value,reminder:!all.checked&&remind.value?Number(remind.value):null,timezone:all.checked?null:zone.value},target.value);};
 title.focus();
}
async function save(action,e,draft,target){
 const c=e?eventCol(e):calendars.find(c=>c.href===target);if(saving||!c?.writable)return;const id=accountId,r=revision;saving=true;say(action==="delete"?"Deleting event…":"Saving event…");const controls=[...dialog.querySelectorAll("button,input,select,textarea")],states=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
 try{await invoke("calendar_save",{id,calendar:c.href,href:e?.href??null,etag:e?.etag??null,draft,action});if(active(r,id)){detail.replaceChildren();saving=false;controls.forEach((x,i)=>x.disabled=states[i]);await loadEvents();}}
 catch(err){if(active(r,id)){say(fail(err));saving=false;controls.forEach((x,i)=>x.disabled=states[i]);}}
}
window.TalkCalendar={close,open};
})();
