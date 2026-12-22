"use strict";
// Workspace controls are frontend-only; delegate every action to existing IPC-backed handlers.
(()=>{const byId=id=>document.getElementById(id);
for(const el of document.querySelectorAll("[data-icon]"))el.replaceChildren(window.RSIcon(el.dataset.icon));
const menus=[["filterToggle","filterMenu"],["roomMenuToggle","roomMenu"],["composeMenuToggle","composeMenu"]];
function closeMenus(except){for(const [id,menuId] of menus){if(id===except)continue;byId(menuId).hidden=true;byId(id).setAttribute("aria-expanded","false");}}
for(const [id,menuId] of menus){
 const toggle=byId(id),menu=byId(menuId);
 toggle.addEventListener("click",()=>{const open=menu.hidden;closeMenus();menu.hidden=!open;toggle.setAttribute("aria-expanded",String(open));if(open)menu.querySelector("button:not([hidden]):not(:disabled)")?.focus();});
 menu.addEventListener("click",e=>{if(e.target.closest("button")){const hadFocus=menu.contains(document.activeElement);closeMenus();if(hadFocus&&document.activeElement===document.body)toggle.focus();}});
}
document.addEventListener("pointerdown",e=>{if(!e.target.closest(".disclosure"))closeMenus();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const open=menus.find(([,m])=>!byId(m).hidden);if(open){closeMenus();byId(open[0]).focus();}}});
window.RSWorkspace={closeMenus};
byId("toggleSidebar").onclick=()=>{const side=byId("conversationSidebar");side.hidden=!side.hidden;byId("toggleSidebar").setAttribute("aria-expanded",String(!side.hidden));closeMenus();};
byId("workspaceHome").onclick=()=>{byId("search").value="";document.querySelector('[data-filter="all"]').click();byId("home").click();};
byId("workspaceSettings").onclick=()=>byId("manage").click();
byId("activeFilter").onclick=()=>document.querySelector('[data-filter="all"]').click();
byId("pickAttachment").onclick=()=>{if(!byId("attachment").disabled)byId("attachment").click();};
byId("roomMembers").onclick=()=>showDetails("members");
byId("roomSettings").onclick=()=>byId("advancedRoom").click();
const observer=new MutationObserver(()=>byId("details").setAttribute("aria-expanded",String(!byId("infoPanel").hidden)));
observer.observe(byId("infoPanel"),{attributes:true,attributeFilter:["hidden"]});
})();
