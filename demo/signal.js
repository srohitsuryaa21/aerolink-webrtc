// Stands in for Program.cs: passes the WebRTC handshake between tabs of this browser.
// The video itself is still a real peer connection. Nothing goes to a server.
window.WebSocket = class {
  static OPEN = 1;
  readyState = 1;
  constructor(url) {
    const [room, role] = url.split('/signal/')[1].split('/');
    this.role = role; this.id = role === 'publish' ? 'publisher' : crypto.randomUUID();
    this.bus = new BroadcastChannel('aerolink-' + room);
    this.bus.onmessage = ({data:m}) => {
      if (this.readyState !== 1 || (m.to !== this.id && m.to !== 'viewers')) return;
      if (m.to === 'viewers') { if (role === 'watch') this.close(); return; }
      if (m.type === 'hello') { clearTimeout(this.wait); return; }
      if (m.type === 'join') this.bus.postMessage({to:m.id, type:'hello'});
      this.onmessage?.({data:JSON.stringify({type:m.type, id:m.id, sdp:m.sdp})});
    };
    if (role === 'publish') setTimeout(() => this.readyState === 1 && this.onmessage?.({data:'{"type":"ready"}'}));
    else { this.wait = setTimeout(() => this.close(), 1500); setTimeout(() => this.post({type:'join'})); }
  }
  post(m) { if (this.readyState === 1) this.bus.postMessage({to:'publisher', ...m, id:this.id}); }
  send(text) {
    const m = JSON.parse(text);
    if (this.role === 'publish') this.bus.postMessage({to:m.id, type:m.type, sdp:m.sdp});
    else this.post(m);
  }
  close() {
    if (this.readyState !== 1) return;
    this.role === 'publish' ? this.bus.postMessage({to:'viewers'}) : this.post({type:'leave'});
    this.readyState = 3; clearTimeout(this.wait);
    setTimeout(() => { this.bus.close(); this.onclose?.(); });
  }
};
