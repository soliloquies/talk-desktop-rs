"use strict";
(function(root){
 const text=m=>{if(!m)return "";let s=String(m.message??"");for(const [key,val] of Object.entries(m.messageParameters||{})){if(val&&typeof val==="object"){s=s.split("{"+key+"}").join(String(val.name||val.id||key));}}return s;};
 const files=m=>Object.values(m?.messageParameters||{}).filter(v=>v&&typeof v==="object"&&v.type==="file"&&/^\d+$/.test(String(v.id))).map(v=>({id:Number(v.id),name:String(v.name||"File"),mime:String(v.mimetype||v.mimeType||""),size:Number(v.size||0)}));
 const preview=m=>{const f=files(m);return f.length?"📎 "+f.map(x=>x.name).join(", "):text(m).replace(/\s+/g," ");};
 const isSystem=m=>m?.messageType==="system"||m?.isSystemMessage===true;
 // Talk reaction records are transport events, not standalone chat messages.
 const isReactionEvent=m=>["reaction","reaction_deleted","reaction_revoked"].includes(m?.systemMessage);
 const isTimelineMutation=m=>isReactionEvent(m)||["message_deleted","message_edited"].includes(m?.systemMessage);
 const mergeMessage=(rows,m)=>{
  const id=Number(m?.id);if(!Number.isSafeInteger(id)||id<=0)return;
  rows.set(id,m); // Retain transport IDs for incremental sync and pagination.
  const p=m.parent,pid=Number(p?.id),original=rows.get(pid);
  if(!Number.isSafeInteger(pid)||pid<=0||pid===id||!original)return;
  if(m.systemMessage==="message_deleted"){
   rows.set(pid,{id:pid,timestamp:original.timestamp,messageType:"comment_deleted",message:"Message deleted"});
  }else if(m.systemMessage==="message_edited"&&p.message!=null)rows.set(pid,{...original,...p});
  else if(isReactionEvent(m)&&!p.deleted&&!isTimelineMutation(original)&&original.messageType!=="comment_deleted"){
   // A revoke can target another event. Only update a loaded real message.
   // Replace server totals, never increment/decrement locally (replays may repeat).
   const full=typeof p.message==="string"&&typeof p.actorType==="string";
   if((p.reactions&&typeof p.reactions==="object")||full){
    rows.set(pid,{...original,reactions:p.reactions||{},reactionsSelf:Array.isArray(p.reactionsSelf)?p.reactionsSelf:[]});
   }
  }
 };
 // Room actor identity is the server's authenticated participant, unlike a login alias.
 const own=(m,a,r)=>{
  if(!a||!m?.actorId)return false;
  if(r?.actorType&&r?.actorId)return m.actorType===r.actorType&&String(m.actorId)===String(r.actorId);
  return m.actorType==="users"&&String(m.actorId)===String(a.username);
 };
 const editText=m=>{
  let value=String(m?.message??"");
  for(const [key,param] of Object.entries(m?.messageParameters||{})){
   // Reconstruct mention syntax instead of silently replacing IDs with display names.
   if(!["user","guest","group","call"].includes(param?.type)||!param.id||/["\r\n]/.test(String(param.id)))return null;
   const id=String(param.id);value=value.split("{"+key+"}").join("@"+(/[ /]/.test(id)?'"'+id+'"':id));
  }
  return value;
 };
 const canEdit=(m,a,r)=>own(m,a,r)&&!isSystem(m)&&!isTimelineMutation(m)&&(!m.messageType||m.messageType==="comment")&&m.isEditable!==false&&Number(r?.readOnly)!==1&&!!editText(m)?.trim();
 const visible=(rooms,filter,query)=>rooms.filter(r=>(filter==="archived"?!!r.isArchived:!r.isArchived)&&(filter!=="unread"||Number(r.unreadMessages)>0)&&(filter!=="favorite"||r.isFavorite)&&String(r.displayName||r.name||"").toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(!!b.isFavorite)-Number(!!a.isFavorite)||Number(b.lastActivity||0)-Number(a.lastActivity||0));
 const shouldNotify=r=>{const level=Number(r.notificationLevel??0);return level===1||(level===0&&Number(r.type)===1)||((level===2||level===0)&&!!r.unreadMention);};
 const pollId=m=>{const p=Object.values(m?.messageParameters||{}).find(v=>v?.type==="poll"&&/^\d+$/.test(String(v.id)));return p&&Number(p.id)>0?Number(p.id):null;};
 const threadRoot=m=>{const id=Number(m?.threadId||m?.id);return Number.isSafeInteger(id)&&id>0&&((m?.isThread===true&&(String(m.threadTitle||"").trim()||Number(m.threadReplies)>0))||(!m?.isThread&&m?.metaData?.threadId===id&&String(m?.metaData?.threadTitle||"").trim()))?id:null;};
 const receipt=(m,r,capable)=>{if(!capable||!r)return "sent";const marker=Number(r.lastCommonReadMessage);return Number.isSafeInteger(marker)&&marker>0&&Number(m.id)>0&&Number(m.id)<=marker?"read":"sent";};
 const nextCursor=(value,before)=>{const id=Number(value);return Number.isSafeInteger(id)&&id>0&&(before==null||id<before)?id:null;};
 // Local calendar dates; the end date includes the whole local day, including DST.
 const dateBounds=(from,to)=>{
  const parse=(v,end)=>{if(!v)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error("Invalid date");const [y,m,d]=v.split("-").map(Number),date=new Date(y,m-1,d);if(date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d||y<1970)throw Error("Invalid date");if(end)date.setDate(date.getDate()+1);return Math.floor(date.getTime()/1000);};
  const fromTs=parse(from,false),untilTs=parse(to,true);if(fromTs!==null&&untilTs!==null&&fromTs>=untilTs)throw Error("Start date must not be after end date");return {fromTs,untilTs};
 };
 const inRange=(m,r)=>{if(r.fromTs==null&&r.untilTs==null)return true;const t=Number(m?.timestamp);return Number.isFinite(t)&&t>0&&(r.fromTs==null||t>=r.fromTs)&&(r.untilTs==null||t<r.untilTs);};
 const location=m=>{for(const v of Object.values(m?.messageParameters||{})){if(v?.type!=="geo-location"&&v?.type!=="location")continue;const a=v.latitude,b=v.longitude;if(!["number","string"].includes(typeof a)||!["number","string"].includes(typeof b)||String(a).trim()===""||String(b).trim()==="")continue;const lat=Number(a),lon=Number(b);if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180)return {lat,lon,name:String(v.name||"Location")};}return null;};
 const mapLink=p=>"https://www.openstreetmap.org/?mlat="+p.lat+"&mlon="+p.lon+"#map=18/"+p.lat+"/"+p.lon;
 const confirmedSend=(item,m)=>!!item.referenceId&&item.referenceId===m?.referenceId&&m?.actorType==="users"&&m.actorId===item.actorId;
 // Bounded, expiring LRU for raster data. String length is charged as UTF-16
 // bytes (a conservative upper bound even on engines using one-byte strings).
 class MediaCache {
  constructor(maxEntries=150,maxBytes=24*1024*1024,ttl=5*60*1000,clock=Date.now){this.entries=new Map();this.bytes=0;Object.assign(this,{maxEntries,maxBytes,ttl,clock});}
  get size(){return this.entries.size;}
  keys(){return this.entries.keys();}
  delete(key){const old=this.entries.get(key);if(!old)return false;this.bytes-=old.bytes;return this.entries.delete(key);}
  get(key){const old=this.entries.get(key);if(!old)return undefined;if(old.expires<=this.clock()){this.delete(key);return undefined;}this.entries.delete(key);this.entries.set(key,old);return old.value;}
  set(key,value){this.delete(key);if(typeof value!=="string")return;const bytes=value.length*2;if(bytes>this.maxBytes)return;this.entries.set(key,{value,bytes,expires:this.clock()+this.ttl});this.bytes+=bytes;while(this.size>this.maxEntries||this.bytes>this.maxBytes)this.delete(this.keys().next().value);}
 }
 async function boundedEach(items,limit,work){
  let next=0;await Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{while(next<items.length){const i=next++;await work(items[i]);}}));
 }
 class TimingSamples {
  constructor(cap=120){this.cap=cap;this.samples=new Map();}
  add(name,elapsed){if(!Number.isFinite(elapsed)||elapsed<0)return;let v=this.samples.get(name);if(!v){v=[];this.samples.set(name,v);}v.push(elapsed);if(v.length>this.cap)v.shift();}
  summary(){return Object.fromEntries([...this.samples].map(([name,v])=>{const a=[...v].sort((x,y)=>x-y),pct=p=>Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]);return [name,{samples:a.length,p50_ms:pct(.5),p95_ms:pct(.95)}];}));}
 }
 const api={MediaCache,boundedEach,TimingSamples,isReactionEvent,isTimelineMutation,mergeMessage,confirmedSend,dateBounds,inRange,location,mapLink,nextCursor,threadRoot,receipt,pollId,text,files,preview,isSystem,own,editText,canEdit,visible,shouldNotify};if(typeof module!=="undefined")module.exports=api;else root.TalkModel=api;
})(typeof window!=="undefined"?window:globalThis);
