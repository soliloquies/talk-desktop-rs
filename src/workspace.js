"use strict";
// Workspace controls are frontend-only; delegate every action to existing IPC-backed handlers.
(()=>{const byId=id=>document.getElementById(id);
for(const el of document.querySelectorAll("[data-icon]"))el.replaceChildren(window.RSIcon(el.dataset.icon));
const menus=[["filterToggle","filterMenu"],["roomMenuToggle","roomMenu"],["composeMenuToggle","composeMenu"]];
function closeMenus(except){for(const [id,menuId] of menus){if(id===except)continue;byId(menuId).hidden=true;byId(id).setAttribute("aria-expanded","false");}}
for(const [id,menuId] of menus){
 const toggle=byId(id),menu=byId(menuId);
 toggle.addEventListener("click",()=>{const open=menu.hidden;closeMenus();menu.hidden=!open;toggle.setAttribute("aria-expanded",String(open));if(open)menu.querySelector("button:not([hidden]):not(:disabled)")?.focus();});
 menu.addEventListener("keydown",e=>{if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;const items=[...menu.querySelectorAll("button:not([hidden]):not(:disabled)")];if(!items.length)return;e.preventDefault();let i=items.indexOf(document.activeElement);i=e.key==="Home"?0:e.key==="End"?items.length-1:(i+(e.key==="ArrowDown"?1:-1)+items.length)%items.length;items[i].focus();});
 menu.addEventListener("click",e=>{if(e.target.closest("button")){const hadFocus=menu.contains(document.activeElement);closeMenus();if(hadFocus&&document.activeElement===document.body)toggle.focus();}});
}
document.addEventListener("pointerdown",e=>{if(!e.target.closest(".disclosure"))closeMenus();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const open=menus.find(([,m])=>!byId(m).hidden);if(open){closeMenus();byId(open[0]).focus();}}});
const hint=byId("accountHint");let hintTimer=null,hintTarget=null;
function hideAccountHint(){clearTimeout(hintTimer);hintTarget=null;hint.hidden=true;}
function bindAccountHint(button,account,status){
 const show=()=>{hideAccountHint();hintTarget=button;hintTimer=setTimeout(()=>{
  if(hintTarget!==button||!button.isConnected)return;
  let host;try{host=new URL(account.server).host;}catch{host=account.server;}
  hint.replaceChildren(make("strong",account.displayName||account.username),make("span",account.username+" · "+host),make("small",status));hint.hidden=false;
  const r=button.getBoundingClientRect(),h=hint.getBoundingClientRect();hint.style.left=Math.min(r.right+8,innerWidth-h.width-8)+"px";hint.style.top=Math.max(8,Math.min(r.top+(r.height-h.height)/2,innerHeight-h.height-8))+"px";
 },300);};
 const hide=()=>{if(hintTarget===button)hideAccountHint();};
 button.addEventListener("pointerenter",show);button.addEventListener("pointerleave",hide);button.addEventListener("focus",show);button.addEventListener("blur",hide);button.addEventListener("click",hide);
}
byId("accountRail").addEventListener("scroll",hideAccountHint);window.addEventListener("resize",hideAccountHint);
document.addEventListener("keydown",e=>{if(e.key==="Escape")hideAccountHint();});
const themeSelect=byId("theme"),themeChoices=[...document.querySelectorAll("[data-theme-choice]")];
function syncThemeChoices(){for(const b of themeChoices)b.setAttribute("aria-pressed",String(b.dataset.themeChoice===themeSelect.value));}
for(const b of themeChoices)b.addEventListener("click",()=>{themeSelect.value=b.dataset.themeChoice;themeSelect.dispatchEvent(new Event("change",{bubbles:true}));});
themeSelect.addEventListener("change",syncThemeChoices);syncThemeChoices();
function settingsPage(key){syncThemeChoices();for(const b of document.querySelectorAll("[data-settings-page]"))b.setAttribute("aria-pressed",String(b.dataset.settingsPage===key));for(const panel of document.querySelectorAll("[data-settings-panel]"))panel.hidden=panel.dataset.settingsPanel!==key;document.querySelector(".settingsContent").scrollTop=0;}
for(const b of document.querySelectorAll("[data-settings-page]"))b.addEventListener("click",()=>settingsPage(b.dataset.settingsPage));
function updateNav(filter){byId("home").removeAttribute("aria-current");const archived=filter==="archived";byId("sidebarTitle").textContent=archived?"Archived":"Chats";byId("workspaceHome").setAttribute("aria-current",archived?"false":"page");byId("archiveNav").setAttribute("aria-current",archived?"page":"false");}
window.RSWorkspace={closeMenus,bindAccountHint,hideAccountHint,settingsPage,updateNav};
// Mocked/fast IPC may have populated accounts before this script initialized.
if(accounts.length)renderRail();
byId("toggleSidebar").onclick=()=>{const side=byId("conversationSidebar");side.hidden=!side.hidden;byId("toggleSidebar").setAttribute("aria-expanded",String(!side.hidden));closeMenus();};
byId("workspaceHome").onclick=()=>{byId("search").value="";document.querySelector('[data-filter="all"]').click();};
byId("archiveNav").onclick=()=>{byId("search").value="";document.querySelector('[data-filter="archived"]').click();};
byId("workspaceSettings").onclick=()=>byId("manage").click();
byId("activeFilter").onclick=()=>document.querySelector('[data-filter="all"]').click();
byId("pickAttachment").onclick=()=>{if(!byId("attachment").disabled)byId("attachment").click();};
byId("roomMembers").onclick=()=>showDetails("members");
byId("roomSettings").onclick=()=>byId("advancedRoom").click();
const observer=new MutationObserver(()=>byId("details").setAttribute("aria-expanded",String(!byId("infoPanel").hidden)));
observer.observe(byId("infoPanel"),{attributes:true,attributeFilter:["hidden"]});
})();

