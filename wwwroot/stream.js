import {windFarm} from './farm.js';
import {measure, columns, csv} from './stats.mjs';

const $ = id => document.getElementById(id);
const video = document.querySelector('video');
const remote = new URLSearchParams(location.search).get('watch');
let room = remote || crypto.randomUUID();
const peers = new Map();
let source, publisher, receiver, watch, retry, started, prior;
let rows = [];
const endpoint = 'ws' + (location.protocol === 'https:' ? 's' : '') + '://' + location.host + '/signal/';
const duration = ms => new Date(ms).toISOString().slice(11,19);
const send = (ws,msg) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
};
function error(message='') {
  $('error').hidden = !message;
  $('error').textContent = message;
}
function status(label, message='') {
  const live = label === 'Connected';
  document.body.classList.toggle('connected',live);
  $('status').textContent = label;
  $('live').textContent = live ? 'LIVE' : label === 'Stopped' ? 'OFF' : 'WAIT';
  $('notice').textContent = message;
}
function setControls(running) {
  $('toggle').disabled = false;
  $('toggle').textContent = running ? 'Stop stream' : 'Start stream';
  $('toggle').classList.toggle('start', !running);
  $('open').classList.toggle('disabled', !running);
  if (running) $('open').href = '?watch=' + room;
  else $('open').removeAttribute('href');
}
function newPeer() {
  return new RTCPeerConnection({iceServers:[]});
}

// Exchange a complete SDP with local ICE candidates in a single message per side.
async function describe(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') {
    await new Promise(resolve=>{
      const finish = () => {
        clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange',check);
        resolve();
      };
      const check = () => { if (pc.iceGatheringState === 'complete') finish(); };
      const timeout = setTimeout(finish, 4500);
      pc.addEventListener('icegatheringstatechange',check);
      check();
    });
  }
  return pc.localDescription?.sdp;
}
async function applyCap(pc) {
  const sender = pc.getSenders()[0];
  if (!sender || pc.signalingState !== 'stable' || !pc.remoteDescription) return;
  const params = sender.getParameters();
  params.encodings[0].maxBitrate = Number($('cap').value) * 1000;
  await sender.setParameters(params);
}
function drop(id) {
  peers.get(id)?.close();
  peers.delete(id);
  $('count').textContent = peers.size;
}
async function signal(ws, {type,id,sdp}) {
  if (ws !== publisher) return;
  if (type === 'ready') {
    started = Date.now();
    setControls(true);
    listen();
  } else if (type === 'join') {
    const pc = newPeer();
    peers.set(id,pc);
    $('count').textContent = peers.size;
    pc.addTrack(source.stream.getVideoTracks()[0],source.stream);
    const offer = await describe(pc,await pc.createOffer());
    if (peers.has(id)) send(ws,{type:'offer',id,sdp:offer});
  } else if (type === 'answer' && peers.has(id)) {
    const pc = peers.get(id);
    await pc.setRemoteDescription({type,sdp});
    await applyCap(pc);
  } else if (type === 'leave') drop(id);
}
function disconnect() {
  clearTimeout(retry);
  watch?.close();
  watch = null;
  receiver?.close();
  receiver = prior = null;
  video.srcObject = null;
  $('format').textContent = '';
  $('codec').textContent = '—';
}
function listen() {
  disconnect();
  const ws = watch = new WebSocket(endpoint+room+'/watch');
  const pc = receiver = newPeer();
  status('Connecting','Waiting for video…');
  const deadline = setTimeout(()=>{if (ws===watch && !video.videoWidth) ws.close();},15000);
  pc.ontrack = e => { if (receiver === pc) video.srcObject = e.streams[0]; };
  pc.onconnectionstatechange = () => {
    if (pc !== receiver) return;
    if (pc.connectionState === 'failed') ws.close();
    if (pc.connectionState === 'disconnected') status('Interrupted','Waiting for video…');
    if (pc.connectionState === 'connected' && video.videoWidth) status('Connected');
  };
  ws.onmessage = async event => {
    const {type,sdp} = JSON.parse(event.data);
    if (type !== 'offer' || watch !== ws) return;
    try {
      await pc.setRemoteDescription({type,sdp});
      send(ws,{type:'answer',sdp:await describe(pc,await pc.createAnswer())});
    } catch { ws.close(); }
  };
  ws.onclose = () => {
    clearTimeout(deadline);
    if (watch !== ws) return;
    disconnect();
    status('Waiting','Waiting for publisher…');
    if (remote || publisher) retry = setTimeout(listen,2000);
  };
}
video.onplaying = () => { if (video.srcObject) status('Connected'); };
function stop() {
  disconnect();
  publisher?.close();
  publisher = started = null;
  for (const id of peers.keys()) drop(id);
  source?.dispose?.();
  source?.stream.getTracks().forEach(t=>t.stop());
  source = null;
  status('Stopped','Stream stopped');
  setControls(false);
}
async function start() {
  stop();
  error();
  $('source').disabled = $('toggle').disabled = true;
  $('toggle').textContent = 'Starting…';
  status('Connecting','Starting video source…');
  const camera = $('source').value === 'cam';
  try {
    source = camera ? {stream:await navigator.mediaDevices.getUserMedia({
      video:{width:{ideal:1280},height:{ideal:720}},audio:false
    })} : windFarm();
    source.stream.getVideoTracks()[0].onended = stop;
    $('camera').textContent = camera ? 'Local webcam' : 'CAM 01  /  North Ridge';
    $('note').textContent = (camera ? 'Local webcam' : 'Simulated landscape')+' · Video only';
    rows = [];
    render();
    const ws = publisher = new WebSocket(endpoint+room+'/publish');
    ws.onmessage = event => signal(ws,JSON.parse(event.data)).catch(e=>{
      if (ws === publisher) error('Peer setup failed. '+e.message);
    });
    ws.onclose = () => {
      if (publisher !== ws) return;
      stop();
      error('Signaling connection closed. Check the server and restart the stream.');
    };
  } catch (e) {
    stop();
    error((camera ? 'Webcam unavailable. ' : 'Stream unavailable. ')+e.message);
  } finally { $('source').disabled = false; }
}

$('metrics').innerHTML = columns.map(([label,unit])=>`
  <div class="metric">${label}<div><strong>—</strong> ${unit}</div>
  <svg viewBox="0 0 240 34" preserveAspectRatio="none" aria-hidden="true"><path/></svg></div>`).join('');
function render() {
  $('export').disabled = !rows.length;
  document.querySelectorAll('.metric').forEach((el,i)=>{
    const values = rows.slice(-60).map(r=>r[i+1]);
    el.querySelector('strong').textContent = values.at(-1)?.toFixed(columns[i][2]) ?? '—';
    const max = Math.max(.01,...values);
    const path = values.map((v,j)=> v==null ? '' :
      (values[j-1]==null?'M':'L')+j*240/Math.max(1,values.length-1)+' '+(32-29*v/max)).join(' ');
    el.querySelector('path').setAttribute('d',path);
  });
}
async function sample(pc) {
  const stats = await pc.getStats();
  if (pc !== receiver) return;
  const inbound = [...stats.values()].find(r=>r.type==='inbound-rtp' && r.kind==='video');
  if (!inbound) return;
  const codec = stats.get(inbound.codecId)?.mimeType?.split('/')[1] ?? '—';
  $('codec').textContent = codec;
  if (video.videoWidth) $('format').textContent = video.videoWidth+' × '+video.videoHeight+'  ·  '+codec;
  const values = measure(inbound,prior);
  prior = inbound;
  if (!values) return;
  rows.push([new Date().toISOString(),...values]);
  if (rows.length>3600) rows.shift();
  render();
}
setInterval(()=>{
  $('clock').textContent = new Date().toISOString().slice(11,19)+' UTC';
  if (started) $('timer').textContent = duration(Date.now()-started);
  if (receiver) sample(receiver).catch(e=>console.warn(e));
},1000);
$('export').onclick = ()=>{
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv'}));
  a.download = 'aerolink-'+Date.now()+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('cap').oninput = ()=> {
  $('limit').value = Number($('cap').value)/1000+' Mbps';
};
$('cap').onchange = ()=>Promise.all([...peers.values()].map(applyCap))
  .catch(e=>error('Could not change bitrate. '+e.message));
$('expand').onclick = ()=> document.fullscreenElement ? document.exitFullscreen() : $('screen').requestFullscreen();
$('toggle').onclick = ()=> source ? stop() : start();
$('source').onchange = () => {
  // A viewer of the simulator must never auto-join a new webcam feed.
  room = crypto.randomUUID();
  start();
};
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
if (remote) {
  document.body.classList.add('viewer');
  $('mode').textContent = 'WEBRTC  /  RECEIVER';
  $('camera').textContent = 'Remote feed';
  $('note').textContent = 'Receive only · Video only';
  listen();
} else start();
