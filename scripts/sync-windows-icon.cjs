// Use the same Tauri-rendered 256px art that is bundled for macOS.
// Store standard 32-bit DIB frames for small Windows icons (including NSIS)
// and the exact canonical PNG for 256px Explorer icons.
const fs = require('node:fs');
const path = require('node:path');
const sizes = [16, 24, 32, 48, 64, 128, 256];

function dib(rgba, sourceSize, size) {
  if (rgba.length !== sourceSize * sourceSize * 4) throw Error('Invalid RGBA');
  const stride = Math.ceil(size / 32) * 4;
  const pixels = Buffer.alloc(40 + size * size * 4 + stride * size);
  pixels.writeUInt32LE(40, 0);
  pixels.writeInt32LE(size, 4);
  pixels.writeInt32LE(size * 2, 8);
  pixels.writeUInt16LE(1, 12);
  pixels.writeUInt16LE(32, 14);
  pixels.writeUInt32LE(size * size * 4, 20);
  // Area filter in premultiplied alpha; avoid dark halos around transparent corners.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = x * sourceSize / size, r = (x+1) * sourceSize / size;
    const t = y * sourceSize / size, b = (y+1) * sourceSize / size;
    let a = 0, red = 0, green = 0, blue = 0;
    for (let j = Math.floor(t); j < Math.ceil(b); j++) for (let i = Math.floor(l); i < Math.ceil(r); i++) {
      const weight = (Math.min(r,i+1)-Math.max(l,i)) * (Math.min(b,j+1)-Math.max(t,j));
      const k = (j * sourceSize + i) * 4, aw = weight * rgba[k+3];
      a += aw; red += aw * rgba[k]; green += aw * rgba[k+1]; blue += aw * rgba[k+2];
    }
    const row = size-1-y, p = 40 + (row * size + x) * 4;
    if (a) { pixels[p] = Math.round(blue/a); pixels[p+1] = Math.round(green/a); pixels[p+2] = Math.round(red/a); }
    pixels[p+3] = Math.round(a/((r-l)*(b-t)));
    if (!pixels[p+3]) pixels[40 + size*size*4 + row*stride + (x>>3)] |= 0x80 >> (x%8);
  }
  return pixels;
}
function makeIco(rgba, png) {
  const header = Buffer.alloc(6 + 16*sizes.length);
  header.writeUInt16LE(1,2); header.writeUInt16LE(sizes.length,4);
  let offset = header.length;
  const frames = sizes.map((size,i) => {
    const frame = size === 256 ? png : dib(rgba,256,size);
    const p = 6+16*i;
    header[p] = header[p+1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1,p+4); header.writeUInt16LE(32,p+6);
    header.writeUInt32LE(frame.length,p+8); header.writeUInt32LE(offset,p+12);
    offset += frame.length;
    return frame;
  });
  return Buffer.concat([header,...frames]);
}
if (require.main === module) {
  const {PNG} = require('pngjs');
  const dir = path.join(__dirname,'..','src-tauri','icons');
  const png = fs.readFileSync(path.join(dir,'128x128@2x.png'));
  const image = PNG.sync.read(png);
  if (image.width !== 256 || image.height !== 256) throw Error('Expected canonical 256px icon');
  fs.writeFileSync(path.join(dir,'icon.ico'),makeIco(image.data,png));
  console.log('Windows ICO generated from shared Tauri raster: '+sizes.join(', '));
}
module.exports = {dib,makeIco,sizes};
