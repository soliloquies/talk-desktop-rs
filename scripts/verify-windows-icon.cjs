// Verify the actual primary PE icon group, independent of Shell scaling/caches.
// No executable is loaded or run. Compare decoded pixels of every declared size.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {PNG} = require('pngjs');
const u16=(b,p)=>b.readUInt16LE(p), u32=(b,p)=>b.readUInt32LE(p);
function span(b,p,n) {
  assert(Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length,'Truncated PE/ICO resource');
  return b.subarray(p,p+n);
}
function icoFrames(b) {
  assert.equal(u16(b,0),0);assert.equal(u16(b,2),1);
  const count=u16(b,4),frames=new Map();
  assert(count>0);
  for(let i=0;i<count;i++){
    const p=6+i*16,w=b[p]||256,h=b[p+1]||256;
    assert.equal(w,h);assert(!frames.has(w),'Duplicate ICO frame');
    frames.set(w,span(b,u32(b,p+12),u32(b,p+8)));
  }
  return frames;
}
function primaryPeFrames(b) {
  assert.equal(u16(b,0),0x5a4d,'Missing MZ header');
  const pe=u32(b,60);assert.equal(u32(b,pe),0x4550,'Missing PE header');
  const sections=u16(b,pe+6),opt=pe+24,optSize=u16(b,pe+20),magic=u16(b,opt);
  assert(magic===0x10b||magic===0x20b,'Unknown PE optional header');
  const dd=opt+(magic===0x20b?112:96);
  assert(dd+24<=opt+optSize,'Missing resource directory');
  function rva(addr,len){
    for(let i=0;i<sections;i++){
      const p=opt+optSize+i*40,va=u32(b,p+12),rawSize=u32(b,p+16),raw=u32(b,p+20);
      if(addr>=va&&addr-va+len<=rawSize)return span(b,raw+addr-va,len);
    }
    throw Error('Unmapped resource RVA '+addr);
  }
  const root=rva(u32(b,dd+16),u32(b,dd+20));
  function entries(off){
    const n=u16(root,off+12)+u16(root,off+14);span(root,off+16,n*8);
    return Array.from({length:n},(_,i)=>{
      const p=off+16+i*8,name=u32(root,p),ptr=u32(root,p+4);
      return {id:name&0x80000000?null:name,offset:ptr&0x7fffffff,directory:!!(ptr&0x80000000)};
    });
  }
  function dir(e){assert(e?.directory,'Missing resource directory');return entries(e.offset);}
  function data(e){assert(e&&!e.directory,'Missing resource leaf');return rva(u32(root,e.offset),u32(root,e.offset+4));}
  const types=entries(0),groups=dir(types.find(x=>x.id===14)),icons=dir(types.find(x=>x.id===3));
  assert(groups.length,'Missing primary icon group');
  const langs=dir(groups[0]);assert(langs.length,'Missing icon group language');
  const results=[];
  for(const lang of langs){
    const g=data(lang);assert.equal(u16(g,0),0);assert.equal(u16(g,2),1);
    const n=u16(g,4),frames=new Map();assert(n>0);
    for(let i=0;i<n;i++){
      const p=6+i*14,w=g[p]||256,h=g[p+1]||256;
      assert.equal(w,h);assert(!frames.has(w),'Duplicate PE icon frame');
      const versions=dir(icons.find(x=>x.id===u16(g,p+12)));
      const payload=data(versions.find(x=>x.id===lang.id)||versions.find(x=>x.id===0)|| (versions.length===1?versions[0]:null));
      assert.equal(payload.length,u32(g,p+8),'Icon group/resource length mismatch');
      frames.set(w,payload);
    }
    results.push(frames);
  }
  return results;
}
function pixels(frame,size) {
  let rgba;
  if(frame.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
    const png=PNG.sync.read(frame);assert.equal(png.width,size);assert.equal(png.height,size);rgba=png.data;
  }else{
    const header=u32(frame,0);assert(header>=40,'Unsupported icon DIB');
    assert.equal(frame.readInt32LE(4),size);assert.equal(frame.readInt32LE(8),size*2);
    assert.equal(u16(frame,12),1);assert.equal(u16(frame,14),32);assert.equal(u32(frame,16),0);
    const stride=Math.ceil(size/32)*4,mask=header+size*size*4;
    span(frame,header,size*size*4+stride*size);
    rgba=Buffer.alloc(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const row=size-1-y,p=header+(row*size+x)*4,q=(y*size+x)*4;
      rgba[q]=frame[p+2];rgba[q+1]=frame[p+1];rgba[q+2]=frame[p];rgba[q+3]=frame[p+3];
      const masked=!!(frame[mask+row*stride+(x>>3)]&(0x80>>(x%8)));
      assert(!masked||!rgba[q+3],'AND mask hides visible icon pixels');
    }
  }
  // Fully transparent RGB is undefined; every visible pixel and alpha must match.
  for(let p=0;p<rgba.length;p+=4)if(!rgba[p+3])rgba.fill(0,p,p+3);
  return rgba;
}
function verifyFrames(expected,actual){
  assert.deepEqual([...actual.keys()].sort((a,b)=>a-b),[...expected.keys()].sort((a,b)=>a-b),'Primary icon frame sizes differ');
  for(const [size,frame] of expected){
    assert(pixels(frame,size).equals(pixels(actual.get(size),size)),`Primary embedded ${size}px icon differs from canonical ICO`);
  }
}
function verify(executable,ico){
  const expected=icoFrames(ico);
  for(const frames of primaryPeFrames(executable))verifyFrames(expected,frames);
  return [...expected.keys()];
}
if(require.main===module){
  const [exe,ico]=process.argv.slice(2);assert(exe&&ico,'Usage: verify-windows-icon.cjs <exe> <ico>');
  console.log(`Primary PE icon pixels verified: ${exe} (${verify(fs.readFileSync(exe),fs.readFileSync(ico)).join(', ')} px)`);
}
module.exports={icoFrames,primaryPeFrames,pixels,verifyFrames,verify};
