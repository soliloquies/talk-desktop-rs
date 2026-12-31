// Test the installed sidecar, not any global FFmpeg. Input is synthetic and local.
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const [binary,notices]=process.argv.slice(2);
const fixture=process.env.TALK_RS_FIXTURE_FFMPEG;
assert(binary&&path.isAbsolute(binary)&&fs.existsSync(binary),'Installed decoder absent');
assert(fixture&&path.isAbsolute(fixture),'Fixture FFmpeg path required');
for(const name of ['ffmpeg-7.1.6.tar.xz','FFmpeg-COPYING.LGPLv2.1','OpenH264-LICENSE','build-video-codec.sh','VIDEO-CODEC-NOTICES.md'])assert(fs.existsSync(path.join(notices,name)),`Missing codec notice/source: ${name}`);
function run(bin,args){
 const env={...process.env};
 if(bin===binary){
  // Do not accidentally pass because the build runner's codec DLLs are on PATH.
  env.PATH=process.platform==='win32'?path.join(process.env.SystemRoot||'C:/Windows','System32'):'\/usr\/bin:\/bin';
  delete env.DYLD_LIBRARY_PATH;delete env.LD_LIBRARY_PATH;delete env.DYLD_FALLBACK_LIBRARY_PATH;
 }
 const r=spawnSync(bin,args,{encoding:'utf8',timeout:90000,windowsHide:true,maxBuffer:1024*1024,env});
 assert.equal(r.status,0,`Codec test failed: ${r.error||r.stderr||r.stdout}`);return (r.stdout||'')+(r.stderr||'');
}
const work=fs.mkdtempSync(path.join(os.tmpdir(),'talk-codec-smoke-'));
try {
 const version=run(binary,['-version']);assert.match(version,/ffmpeg version 7\.1\.6/);assert.match(version,/--disable-network/);assert.match(version,/--disable-gpl/);
 for(const size of ['96x160','160x96']){
  const mov=path.join(work,size+'.mov'),mp4=path.join(work,size+'.mp4');
  run(fixture,['-nostdin','-v','error','-f','lavfi','-i',`color=c=blue:s=${size}:r=12:d=1`,'-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx265','-x265-params','pools=1:frame-threads=1','-tag:v','hvc1','-c:a','aac','-shortest',mov]);
  run(binary,['-nostdin','-v','error','-max_alloc','134217728','-protocol_whitelist','file,pipe','-f','mov','-threads','2','-enable_drefs','0','-use_absolute_path','0','-i',mov,'-map','0:v:0','-map','0:a:0?','-sn','-dn','-vf',"scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",'-pix_fmt','yuv420p','-threads','2','-c:v','libopenh264','-profile:v','constrained_baseline','-b:v','1800k','-maxrate','2600k','-rc_mode','bitrate','-c:a','aac','-b:a','128k','-movflags','+faststart','-fs','67108864','-f','mp4',mp4]);
  const decoded=run(fixture,['-nostdin','-v','info','-i',mp4,'-f','null','-']);
  assert.match(decoded,/Video: h264/);assert.match(decoded,/Audio: aac/);assert(decoded.includes(size),'Output aspect ratio changed');
  console.log(`Installed decoder: HEVC MOV → H.264/AAC MP4 verified (${size})`);
 }
}finally{fs.rmSync(work,{recursive:true,force:true});}
