"use strict";
// Shared range selector: local calendar dates, no platform-native date popup.
window.RSHistory=(()=>{
 const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 const parse=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const [y,m,d]=s.split("-").map(Number),v=new Date(y,m-1,d);return y>=1970&&iso(v)===s?v:null;};
 let openCalendar=null,uid=0;
 function dateControls(root){
  const id="rangeCalendar"+(++uid),today=()=>new Date();
  const presets=make("div",null,"rangePresets"),label=make("span","Date range","rangeLabel");
  const preset=make("select");preset.setAttribute("aria-label","Date range");
  for(const [key,name] of [["all","All time"],["7","Last 7 days"],["30","Last 30 days"],["month","This month"],["previous","Previous month"],["custom","Custom range"]]){const option=make("option",name);option.value=key;preset.append(option);}
  presets.append(label,preset);root.append(presets);
  const fields=make("div",null,"rangeFields"),calendar=make("div",null,"rangeCalendar");calendar.id=id;calendar.hidden=true;calendar.setAttribute("role","group");calendar.setAttribute("aria-label","Choose calendar date");
  let target=null,view=null,toggle=null;
  const month=make("select"),year=make("select");month.setAttribute("aria-label","Calendar month");year.setAttribute("aria-label","Calendar year");
  for(let m=0;m<12;m++){const o=make("option",new Date(2024,m,1).toLocaleDateString([],{month:"long"}));o.value=m;month.append(o);}
  for(let y=1970;y<=Math.max(2100,today().getFullYear()+10);y++){const o=make("option",y);o.value=y;year.append(o);}
  const header=make("div",null,"calendarNav"),grid=make("div",null,"calendarDays"),heading=make("div",null,"calendarHeading");
  const arrow=(name,icon,action)=>{const b=button(null,action,"calendarIcon",name);b.setAttribute("aria-label",name);b.append(RSIcon(icon));return b;};
  const prev=arrow("Previous month","left",()=>shift(-1)),next=arrow("Next month","right",()=>shift(1));header.append(prev,month,year,next);
  for(const day of ["Mo","Tu","We","Th","Fr","Sa","Su"])heading.append(make("span",day));
  calendar.append(header,heading,grid);
  const foot=make("div",null,"calendarFooter");foot.append(button("Today",()=>choose(iso(today())),"sideMore"),button("Clear date",()=>choose(""),"sideMore"));calendar.append(foot);
  function close(restore=false){calendar.hidden=true;if(toggle){toggle.setAttribute("aria-expanded","false");if(restore)toggle.focus();}target=null;toggle=null;if(openCalendar===close)openCalendar=null;}
  function choose(v){if(!target)return;target.value=v;preset.value="custom";close(true);}
  function shift(n){const v=new Date(view.getFullYear(),view.getMonth()+n,1);if(v.getFullYear()<1970||v.getFullYear()>Number(year.lastElementChild.value))return;view=v;draw();}
  function draw(){month.value=String(view.getMonth());year.value=String(view.getFullYear());prev.disabled=view.getFullYear()===1970&&view.getMonth()===0;next.disabled=view.getFullYear()===Number(year.lastElementChild.value)&&view.getMonth()===11;grid.replaceChildren();const first=new Date(view.getFullYear(),view.getMonth(),1),offset=(first.getDay()+6)%7;
   const start=parse(from.value),end=parse(to.value),now=iso(today());for(let i=0;i<42;i++){const d=new Date(first.getFullYear(),first.getMonth(),i-offset+1),value=iso(d),b=button(String(d.getDate()),()=>choose(value),"calendarDay");
    b.setAttribute("aria-label",value);b.setAttribute("aria-pressed",String(value===target?.value));b.classList.toggle("otherMonth",d.getMonth()!==view.getMonth());b.classList.toggle("today",value===now);b.classList.toggle("selectedDay",value===from.value||value===to.value);b.classList.toggle("inRange",!!start&&!!end&&d>=start&&d<=end);b.disabled=d.getFullYear()<1970||d.getFullYear()>Number(year.lastElementChild.value);grid.append(b);}
  }
  month.onchange=year.onchange=()=>{view=new Date(Number(year.value),Number(month.value),1);draw();};
  function makeField(name,accessible){const wrap=make("div",null,"rangeField"),text=make("label",name),inp=make("input");inp.type="text";inp.placeholder="YYYY-MM-DD";inp.maxLength=10;inp.autocomplete="off";inp.id=id+accessible.replace(/ /g,"");inp.setAttribute("aria-label",accessible);text.htmlFor=inp.id;
   const b=arrow("Choose "+name.toLowerCase()+" date","calendar",()=>{if(!calendar.hidden&&target===inp){close(true);return;}openCalendar?.();target=inp;toggle=b;openCalendar=close;const d=parse(inp.value)||today();view=new Date(d.getFullYear(),d.getMonth(),1);calendar.hidden=false;b.setAttribute("aria-expanded","true");draw();grid.querySelector('[aria-pressed="true"]')?.focus();});b.setAttribute("aria-controls",id);b.setAttribute("aria-expanded","false");
   inp.addEventListener("input",()=>{preset.value="custom";if(target===inp&&parse(inp.value)){const d=parse(inp.value);view=new Date(d.getFullYear(),d.getMonth(),1);draw();}});const box=make("div",null,"rangeInput");box.append(inp,b);wrap.append(text,box);fields.append(wrap);return inp;}
  const from=makeField("From","From date"),to=makeField("To","To date");root.append(fields,calendar);
  root.addEventListener("keydown",e=>{if(e.key==="Escape"&&!calendar.hidden){e.stopPropagation();close(true);}});
  root.addEventListener("focusout",e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget))close();});
  preset.onchange=()=>{close();const now=today(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate());if(preset.value==="all"){from.value=to.value="";}else if(preset.value==="month"){from.value=iso(new Date(now.getFullYear(),now.getMonth(),1));to.value=iso(now);}else if(preset.value==="previous"){from.value=iso(new Date(now.getFullYear(),now.getMonth()-1,1));to.value=iso(new Date(now.getFullYear(),now.getMonth(),0));}else if(preset.value!=="custom"){start.setDate(start.getDate()-Number(preset.value)+1);from.value=iso(start);to.value=iso(now);}};
  return {read:()=>{close();return M.dateBounds(from.value.trim(),to.value.trim());},clear:()=>{close();from.value=to.value="";preset.value="all";}};
 }
 document.addEventListener("pointerdown",e=>{if(!e.target.closest(".dateRange"))openCalendar?.();});
 function progress(status,more,pause){
  const box=make("div",null,"searchProgress"),top=make("div",null,"searchProgressTop"),title=make("strong","Searching…"),spinner=make("span",null,"searchSpinner"),bar=make("div",null,"searchTrack"),controls=make("div",null,"searchActions");bar.append(make("span"));top.append(spinner,title);controls.append(more,pause);status.setAttribute("role","status");status.setAttribute("aria-live","polite");box.append(top,status,bar,controls);
  function update(state,text){box.dataset.state=state;title.textContent=state==="searching"?"Searching history…":state==="loading"?"Loading earlier items…":state==="done"?"Search complete":state==="paused"?"Search paused":state==="error"?"Search interrupted":"History";spinner.hidden=bar.hidden=!["searching","loading"].includes(state);if(text!=null)status.textContent=text;}
  return {box,update};
 }
 return {dateControls,progress};
})();
