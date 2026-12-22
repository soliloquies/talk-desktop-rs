"use strict";
(() => {
 const blocked=new Set(["SCRIPT","STYLE","IFRAME","OBJECT","EMBED","SVG","MATH","VIDEO","AUDIO","IMG","LINK","META","TEMPLATE"]);
 function parse(html){if(typeof html!=="string"||html.length>4*1024*1024)return null;const t=document.createElement("template");t.innerHTML=html;return t.content;}
 function safeLink(value){try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}}
 function fromHTML(html){
  const root=parse(html);if(!root)return "";
  function read(node,depth=0){if(depth>80)return "";if(node.nodeType===3)return node.nodeValue||"";if(node.nodeType!==1&&node.nodeType!==11)return "";const tag=node.tagName;if(blocked.has(tag))return "";if(tag==="BR")return "\n";const s=Array.from(node.childNodes,n=>read(n,depth+1)).join("");if(!s.trim())return s;
   switch(tag){case "B":case "STRONG":return "**"+s+"**";case "I":case "EM":return "*"+s+"*";case "CODE":return node.parentElement?.tagName==="PRE"?s:"`"+s+"`";case "PRE":return "\n\n```\n"+s+"\n```\n\n";case "A":{const u=safeLink(node.getAttribute("href"));return u?"["+s.replace(/[\[\]]/g,"\\$&")+"]("+u.replace(/\(/g,"%28").replace(/\)/g,"%29")+")":s;}case "LI":return "\n- "+s;case "BLOCKQUOTE":return "\n"+s.trim().split("\n").map(l=>"> "+l).join("\n")+"\n";case "P":case "DIV":case "UL":case "OL":case "H1":case "H2":case "H3":case "TR":return "\n"+s+"\n";case "TD":case "TH":return s+" ";default:return s;}
  }
  return read(root).replace(/\n{3,}/g,"\n\n").trim();
 }
 function embeddedImages(html){const root=parse(html);if(!root)return [];const result=[];for(const img of root.querySelectorAll("img")){if(result.length>=8)break;const m=/^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(img.getAttribute("src")||"");if(!m||m[2].length>27*1024*1024)continue;try{const bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));result.push(new File([bytes],"Clipboard-"+Date.now()+"-"+(result.length+1)+"."+m[1],{type:"image/"+m[1]}));}catch{}}
 return result;}
 function render(text,container,markdown=true,onLink){
  const s=String(text??"");
  function appendLink(parent,label,url,depth){const safe=safeLink(url);if(!safe){parent.append(document.createTextNode(label));return;}const link=document.createElement("button");link.type="button";link.className="messageLink";link.title=safe;link.setAttribute("aria-label","Open link: "+label);if(depth<5)inline(label,link,depth+1,false);else link.textContent=label;link.onclick=()=>onLink?.(safe);parent.append(link);}
  function inline(value,parent,depth=0,links=true){if(depth>6){parent.append(document.createTextNode(value));return;}
   const re=markdown?/(`[^\n`]+`|\[[^\n\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^\n*]+\*\*|__[^\n_]+__|~~[^\n~]+~~|\*[^\n*]+\*|_[^\n_]+_|https?:\/\/[^\s<>]+)/g:/https?:\/\/[^\s<>]+/g;
   let last=0;for(const m of value.matchAll(re)){parent.append(document.createTextNode(value.slice(last,m.index)));const v=m[0];
    if(v.startsWith("[")&&links){const split=v.indexOf("](");appendLink(parent,v.slice(1,split),v.slice(split+2,-1),depth);}
    else if(/^https?:\/\//.test(v)&&links){const raw=v.replace(/[.,!?;:)]+$/,"");appendLink(parent,raw,raw,depth);parent.append(document.createTextNode(v.slice(raw.length)));}
    else if(markdown&&/^[`*_~]/.test(v)){const n=/^(\*\*|__|~~)/.test(v)?2:1;const el=document.createElement(v.startsWith("`")?"code":v.startsWith("~~")?"s":n===2?"strong":"em");if(el.tagName==="CODE")el.textContent=v.slice(n,-n);else inline(v.slice(n,-n),el,depth+1,links);parent.append(el);}
    else parent.append(document.createTextNode(v));last=m.index+v.length;
   }parent.append(document.createTextNode(value.slice(last)));
  }
  if(!markdown){inline(s,container);return;}
  const fenced=/```[^\n]*\n[\s\S]*?\n```/g;let last=0;for(const m of s.matchAll(fenced)){inline(s.slice(last,m.index),container);const pre=document.createElement("pre");pre.textContent=m[0].slice(m[0].indexOf("\n")+1,-4);container.append(pre);last=m.index+m[0].length;}inline(s.slice(last),container);
 }
 window.TalkRich={fromHTML,embeddedImages,render};
})();
