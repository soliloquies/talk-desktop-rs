// Use the same Tauri-rendered 256px art that is bundled for macOS.
// Store standard 32-bit DIB frames for small Windows icons (including NSIS)
// and the exact canonical PNG for 256px Explorer icons.
const fs = require('node:fs');
const path = require('node:path');
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];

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
// Extract only the blue outline ink of the original pale double-bubble art.
// The tile and bubble fills are light (R >= 175); the outlines are dark (R <= 38).
// An alpha ramp preserves antialiasing, then all visible pixels receive one tint.
function runtimeIcons(rgba) {
  const ink=Buffer.alloc(rgba.length);
  for(let p=0;p<rgba.length;p+=4) {
    ink[p+3]=Math.round(rgba[p+3]*Math.max(0,Math.min(1,(175-rgba[p])/137)));
  }
  function render(size,unread,white) {
    const source=Buffer.alloc(ink.length);
    // Reserve a separate lower-right dot, without obscuring either bubble.
    const factor=unread?.76:1;
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const sx=Math.floor(x/factor),sy=Math.floor(y/factor);
      const p=(y*256+x)*4;
      if(sx>=0&&sx<256&&sy>=0&&sy<256)source[p+3]=ink[(sy*256+sx)*4+3];
      if(unread&&Math.hypot(x/256-.84,y/256-.84)<=.10)source[p+3]=255;
      if(white)source[p]=source[p+1]=source[p+2]=255;
    }
    const frame=dib(source,256,size), result=Buffer.alloc(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const p=40+((size-1-y)*size+x)*4,q=(y*size+x)*4;
      result[q]=frame[p+2];result[q+1]=frame[p+1];result[q+2]=frame[p];result[q+3]=frame[p+3];
    }
    return result;
  }
  return [
    {name:'runtime-app.png',size:32,data:render(32,false,false)},
    {name:'runtime-unread.png',size:32,data:render(32,true,false)},
    {name:'runtime-light.png',size:32,data:render(32,false,true)},
    {name:'runtime-light-unread.png',size:32,data:render(32,true,true)},
    {name:'runtime-template.png',size:36,data:render(36,false,false)},
    {name:'runtime-template-unread.png',size:36,data:render(36,true,false)},
  ];
}
if (require.main === module) {
  const {PNG} = require('pngjs');
  const dir = path.join(__dirname,'..','src-tauri','icons');
  const png = fs.readFileSync(path.join(dir,'128x128@2x.png'));
  const image = PNG.sync.read(png);
  if (image.width !== 256 || image.height !== 256) throw Error('Expected canonical 256px icon');
  fs.writeFileSync(path.join(dir,'icon.ico'),makeIco(image.data,png));
  for(const {name,size,data} of runtimeIcons(image.data)) {
    const output=new PNG({width:size,height:size});output.data=data;
    fs.writeFileSync(path.join(dir,name),PNG.sync.write(output));
  }
  console.log('Windows ICO generated from shared Tauri raster: '+sizes.join(', '));
}
module.exports = {dib,makeIco,sizes,runtimeIcons};
