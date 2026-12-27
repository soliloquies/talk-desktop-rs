"use strict";
// Small local line icons; no vendor branding or external assets.
(()=>{const paths={
 camera:["M3 6h13v12H3zM16 10l5-3v10l-5-3"],
 search:["M10.5 18a7.5 7.5 0 1 1 0-15a7.5 7.5 0 0 1 0 15","m16 16 5 5"],
 filter:["M3 5h18M6 12h12M10 19h4"],
 plus:["M12 5v14M5 12h14"],
 chat:["M20 11a8 8 0 0 1-8 8H5l2-4a8 8 0 1 1 13-4","M18 16v6m-3-3h6"],
 home:["m3 11 9-8 9 8M6 10v11h12V10m-8 11v-7h4v7"],
 settings:["M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-8 0v6"],
 reload:["M20 8a8 8 0 1 0 0 8M20 3v5h-5"],
 leftPanel:["M3 4h18v16H3zM9 4v16"],
 rightPanel:["M3 4h18v16H3zM15 4v16"],
 more:["M5 12h.01M12 12h.01M19 12h.01"],
 external:["M13 4h7v7m0-7-9 9M10 5H4v15h15v-6"],
 phone:["M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A19 19 0 0 1 3 5a2 2 0 0 1 2-2"],
 people:["M16 20H3v-3a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5zM9.5 3a4 4 0 1 1 0 8a4 4 0 0 1 0-8M20 8v8m-4-4h8"],
 smile:["M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20M8 10h.01m8 0h.01M7 14a6 6 0 0 0 10 0"],
 send:["m3 4 18 8-18 8 4-8zM7 12h14"],
 mic:["M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"],
 clip:["m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9"],
 reply:["m9 4-7 7 7 7M2 11h11a8 8 0 0 1 8 8"],
 edit:["m4 17 12-12 3 3L7 20H4zM14 7l3 3"],
 trash:["M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"],
 download:["M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"],
 file:["M5 3h9l5 5v13H5zM14 3v5h5M8 13h8m-8 4h8"],
 close:["m6 6 12 12M18 6 6 18"],
 archive:["M3 4h18v5H3zM5 9v11h14V9M10 13h4"],
 calendar:["M4 6h16v15H4zM4 10h16M8 3v6m8-6v6M8 14h2m4 0h2m-8 4h2"],
 left:["m15 5-7 7 7 7"],right:["m9 5 7 7-7 7"],
 chevron:["m8 10 4 4 4-4"]
};function icon(name){let n=document.createElementNS("http://www.w3.org/2000/svg","svg");n.setAttribute("viewBox","0 0 24 24");n.setAttribute("aria-hidden","true");n.setAttribute("focusable","false");n.classList.add("uiIcon");for(const d of paths[name]||[]){let p=document.createElementNS(n.namespaceURI,"path");p.setAttribute("d",d);n.append(p);}return n;}window.RSIcon=icon;})();

