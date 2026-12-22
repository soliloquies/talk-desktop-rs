"use strict";
(() => {
 const blocked=new Set(["SCRIPT","STYLE","IFRAME","OBJECT","EMBED","SVG","MATH","VIDEO","AUDIO","IMG","LINK","META","TEMPLATE"]);
 function parse(html){if(typeof html!=="string"||html.length>4*1024*1024)return null;const t=document.createElement("template");t.innerHTML=html;return t.content;}
 function safeLink(value){try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}}
 function fromHTML(html){
  const root=parse(html);if(!root)return "";
  function read(node,depth=0){if(depth>80)return "";if(node.nodeType===3)return node.nodeValue||"";if(node.nodeType!==1&&node.nodeType!==11)return "";const tag=node.tagName;if(blocked.has(tag))return "";if(tag==="BR")return "\n";const s=Array.from(node.childNodes,n=>read(n,depth+1)).join("");if(!s.trim())return s;
   switch(tag){case "B":case "STRONG":return "**"+s+"**";case "I":case "EM":return "*"+s+"*";case "CODE":return node.parentElement?.tagName==="PRE"?s:"`"+s+"`";case "PRE":return "\n\n```\n"+s+"\n```\n\n";case "A":{const u=safeLink(node.getAttribute("href"));return u?s+" ("+u+")":s;}case "LI":return "\n- "+s;case "BLOCKQUOTE":return "\n"+s.trim().split("\n").map(l=>"> "+l).join("\n")+"\n";case "P":case "DIV":case "UL":case "OL":case "H1":case "H2":case "H3":case "TR":return "\n"+s+"\n";case "TD":case "TH":return s+" ";default:return s;}
  }
  return read(root).replace(/\n{3,}/g,"\n\n").trim();
 }
 function embeddedImages(html){const root=parse(html);if(!root)return [];const result=[];for(const img of root.querySelectorAll("img")){if(result.length>=8)break;const m=/^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(img.getAttribute("src")||"");if(!m||m[2].length>27*1024*1024)continue;try{const bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));result.push(new File([bytes],"Clipboard-"+Date.now()+"-"+(result.length+1)+"."+m[1],{type:"image/"+m[1]}));}catch{}}
 return result;}
 function render(text,container){
  const s=String(text??"");const re=/(```[^\n]*\n[\s\S]*?\n```|\*\*[^\n*]+\*\*|__[^\n_]+__|\*[^\n*]+\*|_[^\n_]+_|\x60[^\n\x60]+\x60)/g;let last=0;for(const m of s.matchAll(re)){container.append(document.createTextNode(s.slice(last,m.index)));const v=m[0];let el;if(v.startsWith("```")){el=document.createElement("pre");el.textContent=v.slice(v.indexOf("\n")+1,-4);}else{const strong=v.startsWith("**")||v.startsWith("__");el=document.createElement(strong?"strong":v.startsWith("`")?"code":"em");el.textContent=v.slice(strong?2:1,strong?-2:-1);}container.append(el);last=m.index+v.length;}container.append(document.createTextNode(s.slice(last)));
 }
 window.TalkRich={fromHTML,embeddedImages,render};
})();
