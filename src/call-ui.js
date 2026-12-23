"use strict";
// Local preflight. No camera/mic activation until explicit action.
// No call is started; the ICE probe never applies a remote description.
window.RSCallSetup=(()=>{
 let dispose=null;
 function close(){dispose?.();dispose=null;}
 function mount(root,scope,isCurrent,openBrowser){
  close();
  let closed=false,mediaEpoch=0,networkEpoch=0,mic=null,cam=null,ctx=null,frame=0,pc=null,cancelIce=null,speakerCtx=null;
  const live=()=>!closed&&isCurrent();
  const stopTracks=s=>s?.getTracks().forEach(t=>t.stop());
  const releaseAudio=()=>{cancelAnimationFrame(frame);frame=0;ctx?.close().catch(()=>{});ctx=null;level.value=0;};
  const releaseMic=()=>{stopTracks(mic);mic=null;releaseAudio();};
  const releaseCam=()=>{stopTracks(cam);cam=null;preview.srcObject=null;preview.hidden=true;placeholder.hidden=false;};
  const media= navigator.mediaDevices;
  const shell=make("div",null,"callSetup");
  const hint=make("p","Test your devices and network before joining. No one will be called.","callHint");
  const view=make("div",null,"callPreview"),preview=make("video");preview.autoplay=true;preview.muted=true;preview.playsInline=true;preview.hidden=true;
  const placeholder=make("div",null,"callPreviewPlaceholder");placeholder.append(RSIcon("camera"),make("span","Camera off"));view.append(preview,placeholder);
  const controls=make("div",null,"callDeviceControls");
  const camBtn=button("Enable camera",()=>toggle("video"),"callControl");
  const micBtn=button("Enable microphone",()=>toggle("audio"),"callControl");
  controls.append(camBtn,micBtn);
  const devices=make("div",null,"callDevices");
  const camSelect=make("select"),micSelect=make("select");
  function labeled(name,input){const label=make("label",name);label.append(input);return label;}
  function options(select,rows,kind,label){const previous=select.value;const initial=make("option","System default");initial.value="";select.replaceChildren(initial);
   rows.filter(d=>d.kind===kind&&d.deviceId&&d.deviceId!=="default").forEach((d,i)=>{const opt=make("option",d.label||label+" "+(i+1));opt.value=d.deviceId;select.append(opt);});if([...select.options].some(o=>o.value===previous))select.value=previous;
  }
  devices.append(labeled("Camera",camSelect),labeled("Microphone",micSelect));
  const level=make("meter");level.min=0;level.max=1;level.value=0;level.setAttribute("aria-label","Microphone input level");
  const meter=make("div",null,"callMeter");meter.append(make("span","Input level"),level);
  const deviceStatus=make("p","Camera and microphone are off.","callStatus");deviceStatus.setAttribute("role","status");
  const speaker=button("Test speaker",async()=>{if(!live()||speakerCtx)return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error();const audio=new C();speakerCtx=audio;await audio.resume();if(!live()||speakerCtx!==audio){void audio.close().catch(()=>{});return;}const tone=audio.createOscillator(),gain=audio.createGain();tone.frequency.value=440;gain.gain.setValueAtTime(0.04,audio.currentTime);gain.gain.exponentialRampToValueAtTime(0.001,audio.currentTime+.45);tone.connect(gain);gain.connect(audio.destination);tone.start();tone.stop(audio.currentTime+.5);tone.onended=()=>{if(speakerCtx===audio)speakerCtx=null;void audio.close().catch(()=>{});};deviceStatus.textContent="Playing a short test tone on the system output.";}catch{if(speakerCtx){void speakerCtx.close().catch(()=>{});speakerCtx=null;}if(live())deviceStatus.textContent="Speaker test unavailable.";}});
  const cameraSection=make("section",null,"callSection");cameraSection.append(make("h3","Audio and video"),view,controls,devices,meter,speaker,deviceStatus);
  async function enumerate(){if(!media?.enumerateDevices)return;try{const rows=await media.enumerateDevices();if(!live())return;options(camSelect,rows,"videoinput","Camera");options(micSelect,rows,"audioinput","Microphone");}catch{/* Default devices remain available */}}
  async function toggle(kind,restart=false){
   if(!live()||!media?.getUserMedia)return;
   const isCam=kind==="video",b=isCam?camBtn:micBtn,select=isCam?camSelect:micSelect;
   if((isCam?cam:mic)&&!restart){if(isCam)releaseCam();else releaseMic();b.textContent=isCam?"Enable camera":"Enable microphone";deviceStatus.textContent=isCam?"Camera off.":"Microphone off.";return;}
   if(isCam)releaseCam();else releaseMic();
   // Disable both toggles during permission prompts; a late result is
   // immediately stopped on close or navigation.
   const epoch=++mediaEpoch;camBtn.disabled=micBtn.disabled=true;camSelect.disabled=micSelect.disabled=true;deviceStatus.textContent="Requesting device access…";
   let stream=null;
   try{const constraint=select.value?{deviceId:{exact:select.value}}:true;stream=await media.getUserMedia({video:isCam?constraint:false,audio:isCam?false:constraint});
    if(!live()||epoch!==mediaEpoch){stopTracks(stream);return;}
    if(isCam){cam=stream;preview.srcObject=cam;preview.hidden=false;placeholder.hidden=true;void preview.play().catch(()=>{});}
    else{mic=stream;try{const C=window.AudioContext||window.webkitAudioContext;if(C){ctx=new C();void ctx.resume().catch(()=>{});const analyser=ctx.createAnalyser();analyser.fftSize=256;ctx.createMediaStreamSource(mic).connect(analyser);const data=new Uint8Array(analyser.fftSize);const tick=()=>{if(!live()||!mic)return;analyser.getByteTimeDomainData(data);let sum=0;for(const v of data)sum+=((v-128)/128)**2;level.value=Math.min(1,Math.sqrt(sum/data.length)*4);frame=requestAnimationFrame(tick);};tick();}}catch{releaseAudio();}}
    if(!live()||epoch!==mediaEpoch)return;
    stream.getTracks().forEach(t=>t.addEventListener("ended",()=>{if(!live()||(isCam?cam:mic)!==stream)return;if(isCam)releaseCam();else releaseMic();b.textContent=isCam?"Enable camera":"Enable microphone";deviceStatus.textContent="The device was disconnected.";}));
    b.textContent=isCam?"Disable camera":"Disable microphone";deviceStatus.textContent=isCam?"Camera preview is local.":"Microphone is active locally.";await enumerate();
   }catch(e){stopTracks(stream);if(live()&&epoch===mediaEpoch){if(isCam)releaseCam();else releaseMic();b.textContent=isCam?"Enable camera":"Enable microphone";deviceStatus.textContent=e?.name==="NotAllowedError"?"Permission denied. Check your system privacy settings.":"Device unavailable. Check the connection and try again.";}}
   finally{if(live()&&epoch===mediaEpoch){camBtn.disabled=micBtn.disabled=false;camSelect.disabled=micSelect.disabled=false;}}
  }
  camSelect.onchange=()=>{if(cam)void toggle("video",true);};micSelect.onchange=()=>{if(mic)void toggle("audio",true);};
  const changed=()=>void enumerate();media?.addEventListener?.("devicechange",changed);
  if(!media?.getUserMedia){camBtn.disabled=micBtn.disabled=camSelect.disabled=micSelect.disabled=true;deviceStatus.textContent="This WebView does not provide local media capture.";}
  const network=make("section",null,"callSection"),results=make("div",null,"callResults");
  function metric(label){const row=make("div",null,"callMetric"),value=make("span","Not tested","callMetricValue");row.append(make("strong",label),value);results.append(row);return value;}
  const hpb=metric("HPB authentication"),stun=metric("STUN / reflexive candidate"),turn=metric("TURN relay allocation"),netStatus=make("p","Uses the conversation’s configured servers. No call is joined.","callStatus");netStatus.setAttribute("role","status");
  const test=button("Run connection test",async()=>{
   if(!live())return;const epoch=++networkEpoch;test.disabled=true;hpb.textContent=stun.textContent=turn.textContent="Testing…";netStatus.textContent="Checking server configuration and HPB…";
   try{const result=await invoke("call_network_test",scope);if(!live()||epoch!==networkEpoch)return;
    hpb.textContent=result?.hpb==="authenticated"?"Authenticated":result?.hpb==="not-configured"?"Not configured":"Handshake failed";
    if(!Array.isArray(result?.iceServers))throw Error("Invalid ICE configuration");
    const servers=result.iceServers,hasStun=servers.some(s=>s.urls?.some(u=>/^stuns?:/.test(u))),hasTurn=servers.some(s=>s.urls?.some(u=>/^turns?:/.test(u)));
    stun.textContent=hasStun?"Gathering…":"Not configured";turn.textContent=hasTurn?"Gathering…":"Not configured";
    if(!hasStun&&!hasTurn){netStatus.textContent="No usable ICE servers were provided.";return;}
    if(typeof RTCPeerConnection!=="function"){if(hasStun)stun.textContent="Unavailable";if(hasTurn)turn.textContent="Unavailable";netStatus.textContent="WebRTC is unavailable in this WebView.";return;}
    netStatus.textContent="Gathering ICE candidates (up to 15 seconds)…";
    // ICE credentials are transient and never saved to storage or displayed.
    const peer=new RTCPeerConnection({iceServers:servers});pc=peer;
    const seen=new Set();let timeoutId;
    const finishPromise=new Promise(resolve=>{
     const done=()=>{clearTimeout(timeoutId);peer.onicecandidate=null;peer.onicegatheringstatechange=null;cancelIce=null;resolve();};
     cancelIce=done;timeoutId=setTimeout(done,15000);
     peer.onicecandidate=e=>{if(!live()||epoch!==networkEpoch)return;const kind=e.candidate?.type||e.candidate?.candidate?.match(/ typ (host|srflx|relay|prflx)(?: |$)/)?.[1];if(kind)seen.add(kind);if(kind==="srflx"&&hasStun)stun.textContent="Candidate found";if(kind==="relay"&&hasTurn)turn.textContent="Relay allocated";if(!e.candidate)done();};
     peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==="complete")done();};
    });
    try{peer.createDataChannel("preflight");await Promise.race([finishPromise,(async()=>{await peer.setLocalDescription(await peer.createOffer());await finishPromise;})()]);}
    finally{cancelIce?.();peer.close();if(pc===peer)pc=null;}
    if(!live()||epoch!==networkEpoch)return;
    if(hasStun)stun.textContent=seen.has("srflx")?"Candidate found":"No reflexive candidate";
    if(hasTurn)turn.textContent=seen.has("relay")?"Relay allocated":"No relay candidate";
    netStatus.textContent="Test finished. Candidate gathering is not a two-party media test.";
   }catch{if(live()&&epoch===networkEpoch){for(const el of [hpb,stun,turn])if(["Testing…","Gathering…"].includes(el.textContent))el.textContent="Unavailable";netStatus.textContent="Connection test could not complete. Check the server, permissions and network.";}}
   finally{if(live()&&epoch===networkEpoch)test.disabled=false;}
  },"primary");
  network.append(make("h3","Connection test"),results,netStatus,test);
  const footer=make("div",null,"callFooter");footer.append(make("p","Native peer-to-peer and group calling are not available yet.","callHint"),button("Open call in browser ↗",()=>{if(live()){close();openBrowser();}}));
  shell.append(hint,cameraSection,network,footer);root.append(shell);void enumerate();
  dispose=()=>{closed=true;mediaEpoch++;networkEpoch++;media?.removeEventListener?.("devicechange",changed);releaseCam();releaseMic();cancelIce?.();pc?.close();pc=null;if(speakerCtx){void speakerCtx.close().catch(()=>{});speakerCtx=null;}};
 }
 return {mount,close};
})();
