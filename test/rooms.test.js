import test from 'node:test';
import assert from 'node:assert/strict';
import { Rooms } from '../server/rooms.js';

function client(rooms) {
  const got = [];
  const c = { got, closed: false, send: (m) => got.push(m), close: () => { c.closed = true; c.h.onClose(); } };
  c.h = rooms.attach(c);
  c.say = (m) => c.h.onMessage(m);
  c.last = (t) => got.filter((m) => m.t === t).at(-1);
  return c;
}

test('a host gets a four-letter room and phones can join it', () => {
  const rooms = new Rooms();
  const host = client(rooms);
  host.say({ t: 'host', mode: 'remote' });
  const room = host.last('room');
  assert.match(room.code, /^[A-HJ-NP-Z]{4}$/);
  assert.equal(room.mode, 'remote');

  const pad = client(rooms);
  pad.say({ t: 'join', room: room.code.toLowerCase(), name: 'Ana', screen: room.you });
  assert.equal(pad.last('joined').code, room.code);
  const plus = host.last('peer+');
  assert.deepEqual([plus.role, plus.name, plus.screen], ['pad', 'Ana', room.you]);
});

test('joining a room that does not exist is an error', () => {
  const rooms = new Rooms();
  const pad = client(rooms);
  pad.say({ t: 'join', room: 'ZZZZ' });
  assert.equal(pad.last('error').code, 'no-room');
});

test('phones talk only to the host; the host reaches one phone, screens, or all', () => {
  const rooms = new Rooms();
  const host = client(rooms); host.say({ t: 'host' });
  const code = host.last('room').code;
  const a = client(rooms); a.say({ t: 'join', room: code });
  const b = client(rooms); b.say({ t: 'join', room: code });
  const s = client(rooms); s.say({ t: 'join', room: code, role: 'screen' });
  const aId = a.last('joined').you;

  a.say({ t: 'to', to: b.last('joined').you, d: 'hi' });   // "to" is ignored for phones
  assert.deepEqual(host.last('from'), { t: 'from', from: aId, d: 'hi' });
  assert.equal(b.last('from'), undefined);

  host.say({ t: 'to', to: aId, d: 1 });
  host.say({ t: 'to', to: 'screens', d: 2 });
  assert.equal(a.last('from').d, 1);
  assert.equal(s.last('from').d, 2);
  assert.equal(b.last('from'), undefined);
  host.say({ t: 'to', to: 'all', d: 3 });
  assert.equal(b.last('from').d, 3);
});

test('the host hears when a phone leaves, and a phone rejoining keeps its id', () => {
  const rooms = new Rooms();
  const host = client(rooms); host.say({ t: 'host' });
  const code = host.last('room').code;
  const a = client(rooms); a.say({ t: 'join', room: code });
  const id = a.last('joined').you;
  a.h.onClose();
  assert.equal(host.last('peer-').id, id);
  const again = client(rooms); again.say({ t: 'join', room: code, id });
  assert.equal(again.last('joined').you, id);

  // A second page with the same id takes the seat, and the first is told not to come back.
  const twin = client(rooms); twin.say({ t: 'join', room: code, id });
  assert.equal(again.last('replaced').t, 'replaced');
  assert.equal(again.closed, true);
  assert.equal(host.last('peer+').rejoin, true);
  assert.equal(rooms.rooms.get(code).peers.get(id).client, twin);
});

test('a host that reloads gets its room back with everyone still in it', () => {
  const rooms = new Rooms();
  const host = client(rooms); host.say({ t: 'host' });
  const { code, hostKey, you } = host.last('room');
  const a = client(rooms); a.say({ t: 'join', room: code, name: 'Ana' });
  host.h.onClose();
  assert.equal(a.last('host-').t, 'host-');

  const thief = client(rooms); thief.say({ t: 'host', room: code, hostKey: 'wrong' });
  assert.notEqual(thief.last('room').code, code);

  const back = client(rooms); back.say({ t: 'host', room: code, hostKey });
  const room = back.last('room');
  assert.equal(room.code, code);
  assert.equal(room.you, you);
  assert.equal(room.peers[0].name, 'Ana');
  assert.ok(a.last('host+'));
  rooms.close(code); rooms.close(thief.last('room').code);
});

test('a room closes when its host stays away', async () => {
  const rooms = new Rooms({ graceMs: 10 });
  const host = client(rooms); host.say({ t: 'host' });
  const code = host.last('room').code;
  const a = client(rooms); a.say({ t: 'join', room: code });
  host.h.onClose();
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(a.last('closed'));
  assert.equal(rooms.rooms.size, 0);
});
