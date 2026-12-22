"use strict";
(function(root){
 const text=m=>{if(!m)return "";let s=String(m.message??"");for(const [key,val] of Object.entries(m.messageParameters||{})){if(val&&typeof val==="object"){s=s.split("{"+key+"}").join(String(val.name||val.id||key));}}return s;};
 const files=m=>Object.values(m?.messageParameters||{}).filter(v=>v&&typeof v==="object"&&v.type==="file"&&/^\d+$/.test(String(v.id))).map(v=>({id:Number(v.id),name:String(v.name||"File"),mime:String(v.mimetype||v.mimeType||""),size:Number(v.size||0)}));
 const preview=m=>{const f=files(m);return f.length?"📎 "+f.map(x=>x.name).join(", "):text(m).replace(/\s+/g," ");};
 const isSystem=m=>m?.messageType==="system"||m?.isSystemMessage===true;
 const own=(m,a)=>m?.actorType==="users"&&String(m.actorId)===String(a?.username);
 const visible=(rooms,filter,query)=>rooms.filter(r=>(filter==="archived"?!!r.isArchived:!r.isArchived)&&(filter!=="unread"||Number(r.unreadMessages)>0)&&(filter!=="favorite"||r.isFavorite)&&String(r.displayName||r.name||"").toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(!!b.isFavorite)-Number(!!a.isFavorite)||Number(b.lastActivity||0)-Number(a.lastActivity||0));
 const shouldNotify=r=>{const level=Number(r.notificationLevel??0);return level===1||(level===0&&Number(r.type)===1)||((level===2||level===0)&&!!r.unreadMention);};
 const pollId=m=>{const p=Object.values(m?.messageParameters||{}).find(v=>v?.type==="poll"&&/^\d+$/.test(String(v.id)));return p&&Number(p.id)>0?Number(p.id):null;};
 const threadRoot=m=>{const id=Number(m?.threadId||m?.id);return Number.isSafeInteger(id)&&id>0&&((m?.isThread===true&&(String(m.threadTitle||"").trim()||Number(m.threadReplies)>0))||(!m?.isThread&&m?.metaData?.threadId===id&&String(m?.metaData?.threadTitle||"").trim()))?id:null;};
 const receipt=(m,r,capable)=>{if(!capable||!r)return "sent";const marker=Number(r.lastCommonReadMessage);return Number.isSafeInteger(marker)&&marker>0&&Number(m.id)>0&&Number(m.id)<=marker?"read":"sent";};
 const nextCursor=(value,before)=>{const id=Number(value);return Number.isSafeInteger(id)&&id>0&&(before==null||id<before)?id:null;};
 const api={nextCursor,threadRoot,receipt,pollId,text,files,preview,isSystem,own,visible,shouldNotify};if(typeof module!=="undefined")module.exports=api;else root.TalkModel=api;
})(typeof window!=="undefined"?window:globalThis);
