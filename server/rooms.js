// Rooms: who is in which lobby, and who may talk to whom.
// The server knows nothing about games. A room has one host (the screen that
// runs the game), any number of extra screens, and any number of pads (phones).
// Pads and screens talk only to the host; the host talks to anyone.

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: they read as 1 and 0
const HOST_GRACE_MS = 30_000;
const MAX_PEERS = 64;

let counter = 0;
const newId = () => (++counter).toString(36) + Math.random().toString(36).slice(2, 6);

export class Rooms {
  constructor({ graceMs = HOST_GRACE_MS, random = Math.random } = {}) {
    this.rooms = new Map();
    this.graceMs = graceMs;
    this.random = random;
  }

  newCode() {
    for (;;) {
      let code = '';
      for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(this.random() * LETTERS.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  // A client is { send(obj), close() }. Returns handlers for its messages and its closing.
  attach(client) {
    let room = null;
    let me = null; // { id, role, name, screen, client }

    const send = (obj) => client.send(obj);

    const leave = () => {
      if (!room || !me) return;
      const r = room;
      if (me.role === 'host') {
        if (r.host !== me) return; // replaced by a reclaim
        r.host = null;
        for (const p of r.peers.values()) p.client.send({ t: 'host-' });
        r.timer = setTimeout(() => this.close(r.code), this.graceMs);
        r.timer.unref?.();
      } else if (r.peers.get(me.id) === me) {
        r.peers.delete(me.id);
        r.host?.client.send({ t: 'peer-', id: me.id });
      }
      room = null;
      me = null;
    };

    const onMessage = (m) => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping') return send({ t: 'pong', n: m.n });

      if (m.t === 'host') {
        if (me) return;
        const mode = m.mode === 'remote' ? 'remote' : 'huddle';
        let r = m.room && this.rooms.get(String(m.room).toUpperCase());
        if (r && r.hostKey === m.hostKey) {
          // The host's page reloaded: give the room back.
          clearTimeout(r.timer);
          replace(r.host);
        } else {
          r = { code: this.newCode(), mode, hostKey: newId() + newId(), hostId: newId(), host: null, peers: new Map(), timer: null };
          this.rooms.set(r.code, r);
        }
        room = r;
        me = { id: r.hostId, role: 'host', client };
        r.host = me;
        send({
          t: 'room', code: r.code, mode: r.mode, you: me.id, hostKey: r.hostKey,
          peers: [...r.peers.values()].map(describe),
        });
        for (const p of r.peers.values()) p.client.send({ t: 'host+' });
        return;
      }

      if (m.t === 'join') {
        if (me) return;
        const r = this.rooms.get(String(m.room || '').toUpperCase());
        if (!r) return send({ t: 'error', code: 'no-room' });
        if (r.peers.size >= MAX_PEERS) return send({ t: 'error', code: 'full' });
        const role = m.role === 'screen' ? 'screen' : 'pad';
        const id = typeof m.id === 'string' && /^[a-z0-9]{3,24}$/.test(m.id) && m.id !== r.hostId ? m.id : newId();
        const old = r.peers.get(id);
        replace(old); // same device joining again
        room = r;
        me = {
          id, role, client,
          name: String(m.name || '').slice(0, 16),
          screen: typeof m.screen === 'string' ? m.screen.slice(0, 24) : null,
        };
        r.peers.set(id, me);
        send({ t: 'joined', you: id, code: r.code, mode: r.mode, hostId: r.hostId, host: !!r.host });
        r.host?.client.send({ t: 'peer+', ...describe(me), rejoin: !!old });
        return;
      }

      if (m.t === 'to') {
        if (!room || !me) return;
        const out = { t: 'from', from: me.id, d: m.d };
        if (me.role !== 'host') return room.host?.client.send(out);
        if (m.to === 'screens') {
          for (const p of room.peers.values()) if (p.role === 'screen') p.client.send(out);
        } else if (m.to === 'all') {
          for (const p of room.peers.values()) p.client.send(out);
        } else {
          room.peers.get(m.to)?.client.send(out);
        }
        return;
      }

      if (m.t === 'leave') leave();
    };

    return { onMessage, onClose: leave };
  }

  close(code) {
    const r = this.rooms.get(code);
    if (!r) return;
    clearTimeout(r.timer);
    for (const p of r.peers.values()) p.client.send({ t: 'closed' });
    this.rooms.delete(code);
  }
}

// A newer connection takes this one's place. Say so first: a page told it was replaced
// must not reconnect, or the two would throw each other out for ever.
function replace(old) {
  if (!old) return;
  old.client.send({ t: 'replaced' });
  old.client.close();
}

function describe(p) {
  return { id: p.id, role: p.role, name: p.name, screen: p.screen };
}
