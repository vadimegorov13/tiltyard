// The connection: a WebSocket to the room server that reconnects by itself,
// and a direct WebRTC channel between a phone and the host for motion data.

export class Socket {
  constructor(onMessage, onState) {
    this.onMessage = onMessage; this.onState = onState || (() => {});
    this.ws = null; this.hello = null; this.closed = false; this.tries = 0;
  }
  // hello() returns the first message to send each time the socket opens.
  open(hello) {
    this.hello = hello;
    this.connect();
  }
  connect() {
    if (this.closed) return;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => { this.tries = 0; this.onState('open'); ws.send(JSON.stringify(this.hello())); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (this.ws !== ws) return;
      if (m.t === 'replaced') this.closed = true;   // another page took this seat: do not fight it for it
      this.onMessage(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws || this.closed) return;
      this.onState('lost');
      setTimeout(() => this.connect(), Math.min(4000, 300 * 2 ** this.tries++));
    };
    ws.onerror = () => {};
  }
  get ready() { return this.ws?.readyState === 1; }
  send(m) { if (this.ready) this.ws.send(JSON.stringify(m)); }
  to(to, d) { this.send({ t: 'to', to, d }); }
  close() { this.closed = true; this.ws?.close(); }
}

// One end of a direct channel to the host, with two lanes. "fast" is unordered with
// no resends, for motion and game state: a late reading is worthless, the next one
// is 16 ms behind it. "sure" is ordered and reliable, for what must arrive (what a
// phone shows, buzzes).
// signal(d) sends {k:'rtc'|'ice', ...} to the other end through the room server.
export class Direct {
  constructor({ iceServers, signal, onData, onState, offerer, report }) {
    this.onData = onData; this.onState = onState || (() => {}); this.signal = signal;
    this.report = report || (() => {});
    this.channel = null; this.sure = null; this.pending = [];
    const pc = this.pc = new RTCPeerConnection({ iceServers: iceServers || [] });
    pc.onicecandidate = (e) => {
      if (e.candidate) { signal({ k: 'ice', c: e.candidate }); this.report({ mine: brief(e.candidate.candidate) }); }
      else this.report({ gathered: true });
    };
    pc.onicecandidateerror = (e) => this.report({ iceError: `${e.errorCode} ${e.errorText || ''} ${e.url || ''}` });
    pc.oniceconnectionstatechange = () => { this.report({ ice: pc.iceConnectionState }); if (pc.iceConnectionState === 'connected') this.describe(); };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) this.onState(false);
    };
    if (offerer) {
      this.adopt(pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
      this.adopt(pc.createDataChannel('sure'));
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => signal({ k: 'rtc', sdp: pc.localDescription })).catch(() => {});
    } else {
      pc.ondatachannel = (e) => this.adopt(e.channel);
    }
  }
  adopt(ch) {
    if (ch.label === 'sure') this.sure = ch; else this.channel = ch;
    ch.onopen = () => this.onState(this.open);
    ch.onclose = () => this.onState(this.open);
    ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.onData(m); };
  }
  get open() { return this.channel?.readyState === 'open'; }
  send(d) { if (this.open) { try { this.channel.send(JSON.stringify(d)); return true; } catch { /* fall through */ } } return false; }
  sendSure(d) { if (this.sure?.readyState === 'open') { try { this.sure.send(JSON.stringify(d)); return true; } catch { /* fall through */ } } return false; }
  // Raw text on the fast lane, for a message already turned into JSON once for many receivers.
  sendText(text) { if (this.open) { try { this.channel.send(text); return true; } catch { /* fall through */ } } return false; }
  async handle(d) {
    const pc = this.pc;
    try {
      if (d.k === 'rtc') {
        await pc.setRemoteDescription(d.sdp);
        for (const c of this.pending.splice(0)) await pc.addIceCandidate(c);
        if (d.sdp.type === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer());
          this.signal({ k: 'rtc', sdp: pc.localDescription });
        }
      } else if (d.k === 'ice') {
        this.report({ theirs: brief(d.c?.candidate) });
        if (pc.remoteDescription) await pc.addIceCandidate(d.c); else this.pending.push(d.c);
      }
    } catch { /* a bad candidate is not fatal: the relay still works */ }
  }
  // Which road the connection took: straight across the network, or around by a server.
  async describe() {
    try {
      const stats = await this.pc.getStats();
      for (const s of stats.values()) {
        if (s.type !== 'candidate-pair' || !(s.nominated || s.selected) || s.state !== 'succeeded') continue;
        const l = stats.get(s.localCandidateId), r = stats.get(s.remoteCandidateId);
        this.report({ chosen: `${l?.candidateType}/${l?.protocol} -> ${r?.candidateType}/${r?.protocol}`, rttMs: Math.round((s.currentRoundTripTime || 0) * 1000) });
      }
    } catch { /* stats are a nicety */ }
  }
  close() { try { this.pc.close(); } catch { /* already closed */ } }
}

// A candidate line without the noise: kind, protocol, and what sort of address it carries.
function brief(c) {
  if (!c) return 'end';
  const p = c.split(' '), addr = p[4] || '';
  const kind = addr.endsWith('.local') ? 'name.local' : addr.includes(':') ? 'ipv6' : /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(addr) ? 'lan-ip' : 'public-ip';
  return `${p[7]} ${p[2]} ${kind}`;
}
