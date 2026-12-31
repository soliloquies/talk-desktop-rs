const test = require('node:test');
const assert = require('node:assert/strict');
const {dib,makeIco,sizes,runtimeIcons} = require('../scripts/sync-windows-icon.cjs');

test('ICO contains standard DIB frames and exact original 256px PNG', () => {
  const rgba = Buffer.alloc(256*256*4,255);
  const png = Buffer.from('canonical PNG fixture');
  const ico = makeIco(rgba,png);
  assert.equal(ico.readUInt16LE(2),1);
  assert.equal(ico.readUInt16LE(4),sizes.length);
  let end = 6+16*sizes.length;
  for (const [i,size] of sizes.entries()) {
    const p=6+16*i;
    assert.equal(ico[p] || 256,size);
    assert.equal(ico[p+1] || 256,size);
    assert.equal(ico.readUInt16LE(p+6),32);
    const len=ico.readUInt32LE(p+8), offset=ico.readUInt32LE(p+12);
    assert.equal(offset,end);
    end=offset+len;
    const frame=ico.subarray(offset,end);
    if(size===256) assert.deepEqual(frame,png);
    else {
      assert.equal(frame.readUInt32LE(0),40);
      assert.equal(frame.readInt32LE(4),size);
      assert.equal(frame.readInt32LE(8),size*2);
      assert.equal(frame.readUInt16LE(14),32);
      assert.deepEqual([...frame.subarray(40,44)],[255,255,255,255]);
    }
  }
  assert.equal(end,ico.length);
});
test('DIB preserves alpha, channel order and bottom-up rows', () => {
  const rgba=Buffer.from([255,0,0,255, 0,255,0,0, 0,0,255,255, 255,255,255,128]);
  const frame=dib(rgba,2,2);
  assert.deepEqual([...frame.subarray(40,56)],[255,0,0,255,255,255,255,128,0,0,255,255,0,0,0,0]);
  assert.equal(frame[60],0x40);
  const down=dib(rgba,2,1);
  assert.deepEqual([...down.subarray(40,44)],[153,51,153,160]);
});

test('both status bars extract identical monochrome ink, preserve transparency and separate unread dot', () => {
  const rgba=Buffer.alloc(256*256*4);
  for(let y=16;y<240;y++)for(let x=16;x<240;x++){
    const k=(y*256+x)*4;const ink=x>64&&x<180&&y>64&&y<180;
    rgba.set(ink?[30,90,160,255]:[220,235,250,255],k);
  }
  const [win,unread,light,lightUnread,mac,macUnread]=runtimeIcons(rgba);
  for(const [black,white] of [[win,light],[unread,lightUnread]]) {
    for(let p=0;p<black.data.length;p+=4){
      assert.equal(black.data[p+3],white.data[p+3]);
      if(black.data[p+3]){assert.equal(black.data[p],0);assert.equal(white.data[p],255);}
    }
  }
  assert.equal(win.data[(5*32+5)*4+3],0);
  assert.equal(win.data[(16*32+16)*4+3],255);
  assert.equal(unread.data[(26*32+26)*4+3],255);
  assert.equal(unread.data[(26*32+20)*4+3],0);
  assert.equal(mac.data[(18*36+18)*4+3],255);
  assert.notDeepEqual(mac.data,macUnread.data);
});

test('PE icon verification checks the primary group, every frame and visible pixels', () => {
  const {PNG}=require('pngjs');
  const {verify,icoFrames}=require('../scripts/verify-windows-icon.cjs');
  const rgba=Buffer.alloc(256*256*4);
  for(let y=16;y<240;y++)for(let x=16;x<240;x++)rgba.set([24,100,200,255],(y*256+x)*4);
  const image=new PNG({width:256,height:256});image.data=rgba;
  const ico=makeIco(rgba,PNG.sync.write(image));
  const frames=[...icoFrames(ico)];
  // Small synthetic PE32+ resource section with RT_ICON and RT_GROUP_ICON.
  // The offsets, resource language and data pointers exercise the actual parser.
  const resource=Buffer.alloc(1024*1024),base=0x1000,raw=0x200;
  let cursor=0;
  const alloc=n=>{const p=cursor;cursor+=n;assert(cursor<=resource.length);return p;};
  const directory=n=>{const p=alloc(16+8*n);resource.writeUInt16LE(n,p+14);return p;};
  const entry=(dir,i,id,offset,sub)=>{const p=dir+16+8*i;resource.writeUInt32LE(id,p);resource.writeUInt32LE((offset+(sub?0x80000000:0))>>>0,p+4);};
  const leaf=payload=>{const p=alloc(16),off=alloc(payload.length);payload.copy(resource,off);resource.writeUInt32LE(base+off,p);resource.writeUInt32LE(payload.length,p+4);return p;};
  const root=directory(2),icons=directory(frames.length),groups=directory(1);
  entry(root,0,3,icons,true);entry(root,1,14,groups,true);
  const group=Buffer.alloc(6+14*frames.length);group.writeUInt16LE(1,2);group.writeUInt16LE(frames.length,4);
  let firstPayload;
  for(const [i,[size,frame]] of frames.entries()){
    const language=directory(1);entry(icons,i,i+1,language,true);
    const payload=leaf(frame);entry(language,0,1033,payload,false);
    if(i===0)firstPayload=resource.readUInt32LE(payload)-base;
    const p=6+i*14;group[p]=group[p+1]=size===256?0:size;
    group.writeUInt16LE(1,p+4);group.writeUInt16LE(32,p+6);group.writeUInt32LE(frame.length,p+8);group.writeUInt16LE(i+1,p+12);
  }
  const groupLang=directory(1);entry(groups,0,103,groupLang,true);entry(groupLang,0,1033,leaf(group),false);
  const pe=Buffer.alloc(raw+cursor);pe.writeUInt16LE(0x5a4d,0);pe.writeUInt32LE(0x80,60);pe.writeUInt32LE(0x4550,0x80);
  pe.writeUInt16LE(1,0x86);pe.writeUInt16LE(240,0x94);const opt=0x98;
  pe.writeUInt16LE(0x20b,opt);pe.writeUInt32LE(base,opt+112+16);pe.writeUInt32LE(cursor,opt+112+20);
  const section=opt+240;pe.writeUInt32LE(base,section+12);pe.writeUInt32LE(cursor,section+16);pe.writeUInt32LE(raw,section+20);
  resource.copy(pe,raw,0,cursor);
  assert.deepEqual(verify(pe,ico),sizes);
  // Change one visible RGB byte in the real 16px DIB, not the source ICO.
  pe[raw+firstPayload+40+(8*16+8)*4]^=0x40;
  assert.throws(()=>verify(pe,ico),/16px icon differs/);
  // Loss of a whole frame cannot pass.
  assert.throws(()=>verify(pe.subarray(0,100),ico),/out of range|bounds|Truncated/i);
});
