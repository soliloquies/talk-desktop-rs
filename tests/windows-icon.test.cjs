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

test('runtime art uses the ICO 32px frame with an independent unread badge and monochrome template', () => {
  const rgba=Buffer.alloc(256*256*4);
  for(let y=16;y<240;y++)for(let x=16;x<240;x++){
    const k=(y*256+x)*4;const white=x>80&&x<160&&y>80&&y<160;
    rgba.set(white?[255,255,255,255]:[49,120,210,255],k);
  }
  const [win,unread,mac,macUnread]=runtimeIcons(rgba);
  const frame=dib(rgba,256,32);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const p=40+((31-y)*32+x)*4,q=(y*32+x)*4;
    assert.deepEqual([...win.data.subarray(q,q+4)],[frame[p+2],frame[p+1],frame[p],frame[p+3]]);
  }
  const center=(25*32+25)*4;
  assert.deepEqual([...unread.data.subarray(center,center+4)],[220,38,58,255]);
  assert.equal(win.data[3],0);
  assert.equal(mac.data[(18*36+18)*4+3],255);
  assert.equal(mac.data[(6*36+6)*4+3],0);
  assert.ok(mac.data.every((v,i)=>i%4===3||v===0));
  assert.notDeepEqual(mac.data,macUnread.data);
});
