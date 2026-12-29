const test = require('node:test');
const assert = require('node:assert/strict');
const {dib,makeIco,sizes} = require('../scripts/sync-windows-icon.cjs');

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
