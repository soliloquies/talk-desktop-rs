const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
   const messages=Array.from({length:50},(_,i)=>({id:i+1,actorType:'users',actorId:i%2?'demo':'alice',actorDisplayName:i%2?'Demo':'Alice',message:i===49?'{file}':'Message '+i,timestamp:1766000000+i*120,messageParameters:i===49?{file:{type:'file',id:'123',name:'example.jpg'}}:{}}));
   const rooms=Array.from({length:25},(_,i)=>({token:'room'+i,displayName:'Test conversation '+i,lastActivity:1766000000-i*100,unreadMessages:i%3,isFavorite:i===0,lastMessage:messages[49]}));
   window.__TAURI__={core:{invoke:async(cmd,args)=>{ if(cmd==='accounts')return [{id:'a',username:'demo',server:'https://example.invalid:8443/'}];if(cmd==='list_rooms')return rooms;if(cmd==='get_messages')return messages;if(cmd==='server_capabilities')return {capabilities:{spreed:{features:['reactions','edit-messages','delete-messages']}}};if(cmd==='image_data')throw Error('mock no images');if(cmd==='participants')return [{displayName:'Demo'},{displayName:'Alice'}];return {};}}};
 });
 await page.goto(require('node:url').pathToFileURL(require('node:path').resolve('src/index.html')).href);
 await page.getByRole('button',{name:/Test conversation 0/}).first().click();
 await page.locator('.message').first().waitFor();
 assert.equal(await page.locator('#composer').isVisible(),true);
 await page.getByRole('button',{name:'Conversation details'}).click();
 await page.getByText('Alice',{exact:true}).last().waitFor();
 await page.locator('#closeInfo').click();
 await page.locator('.message:not(.system)').first().hover();
 await page.locator('.message:not(.system)').first().getByRole('button',{name:'Reply'}).click();
 assert.equal(await page.locator('#composeContext').isVisible(),true);
 await page.locator('#cancelContext').click();
 for(const [width,height] of [[1280,720],[900,500],[760,480]]){
   await page.setViewportSize({width,height});
   const layout=await page.evaluate(()=>{const c=document.querySelector('#composer').getBoundingClientRect(),a=document.querySelector('.app').getBoundingClientRect(),m=document.querySelector('#messages');return {doc:document.documentElement.scrollHeight,viewport:innerHeight,composer:c.bottom,app:a.bottom,scroll:m.scrollHeight>m.clientHeight,width:document.documentElement.scrollWidth};});
   assert.equal(layout.doc,layout.viewport);assert.ok(layout.composer<=height+1);assert.equal(layout.width,width);assert.ok(layout.scroll);console.log(width,height,layout);
 }
 assert.deepEqual(errors,[]); await browser.close();console.log('UI smoke passed');
})().catch(e=>{console.error(e);process.exit(1)});
