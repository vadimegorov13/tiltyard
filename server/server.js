// Tiltyard server: static files, QR codes, and the room relay over WebSocket.
//
//   PORT          port to listen on (default 8080)
//   TLS_KEY/CERT  paths to a key and certificate: serve HTTPS (phones need it for motion sensors)
//   PUBLIC_URL    the address phones should open, if it is not this machine's LAN address
//   ICE_SERVERS   JSON list of WebRTC ICE servers ("[]" for none)

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Rooms } from './rooms.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
  '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg',
};

export function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

export function createServer({ port = 8080, key, cert, publicUrl, iceServers, graceMs, logFile } = {}) {
  const secure = !!(key && cert);
  const rooms = new Rooms({ graceMs });
  const ice = iceServers ?? [{ urls: 'stun:stun.l.google.com:19302' }];

  const handler = async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname === '/api/info') {
        // A set address or a running tunnel wins: that is the one phones can reach with HTTPS.
        const tunnel = publicUrl || await tunnelUrl(server.address().port);
        const lan = lanAddress();
        const base = tunnel || (lan ? `${secure ? 'https' : 'http'}://${lan}:${server.address().port}` : null);
        return json(res, { base, tunnel: !!tunnel, secure, iceServers: ice });
      }
      if (url.pathname === '/api/qr') {
        const text = (url.searchParams.get('d') || '').slice(0, 600);
        const svg = await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
        res.writeHead(200, { 'content-type': TYPES['.svg'], 'cache-control': 'public, max-age=86400' });
        return res.end(svg);
      }
      // three.js, straight from the installed package: no build step.
      if (url.pathname.startsWith('/vendor/three/')) {
        const lib = path.join(ROOT, '..', 'node_modules', 'three');
        const full = path.join(lib, path.normalize(url.pathname.slice('/vendor/three/'.length)));
        if (!full.startsWith(lib) || !/\/(build|examples\/jsm)\//.test(full)) { res.writeHead(403); return res.end(); }
        const data = await fs.promises.readFile(full);
        res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'public, max-age=86400' });
        return res.end(data);
      }
      let file = url.pathname;
      if (file === '/') file = '/index.html';
      else if (file === '/pad' || file.startsWith('/p/')) file = '/pad.html';
      const full = path.join(ROOT, path.normalize(file));
      if (!full.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      const data = await fs.promises.readFile(full);
      // Models and their textures do not change between visits: let the browser keep them.
      const cache = full.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=86400' : 'no-cache';
      res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': cache });
      res.end(data);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('Not found');
    }
  };

  const server = secure ? https.createServer({ key, cert }, handler) : http.createServer(handler);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });

  const api = { joins: 0 };
  wss.on('connection', (ws) => {
    api.joins++;
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    const client = {
      send: (obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); },
      close: () => ws.close(),
    };
    const { onMessage, onClose } = rooms.attach(client);
    ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      // Connection reports from pages, kept in a local file to find out why a link is slow.
      if (m.t === 'log') { if (logFile) fs.appendFile(logFile, `${new Date().toISOString()} ${JSON.stringify(m.d).slice(0, 2000)}\n`, () => {}); return; }
      onMessage(m);
    });
    ws.on('close', onClose);
    ws.on('error', () => {});
  });

  // Drop sockets that vanished without closing (a phone that went to sleep).
  const sweep = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 10_000);
  sweep.unref();

  return new Promise((resolve) => {
    server.listen(port, () => resolve(Object.assign(api, {
      server, rooms, secure,
      port: server.address().port,
      close: () => new Promise((done) => {
        clearInterval(sweep);
        for (const ws of wss.clients) ws.terminate();
        server.close(done);
      }),
    })));
  });
}

// The public address of an ngrok tunnel on this computer that points at our port, if one is running.
export async function tunnelUrl(port, api = 'http://127.0.0.1:4040/api/tunnels') {
  try {
    const { tunnels } = await (await fetch(api, { signal: AbortSignal.timeout(400) })).json();
    const t = tunnels.find((k) => k.public_url?.startsWith('https') && new RegExp(`:${port}$`).test(k.config?.addr || ''));
    return t ? t.public_url : null;
  } catch { return null; }
}

function json(res, obj) {
  res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const opts = { port: Number(env.PORT) || 8080, publicUrl: env.PUBLIC_URL };
  if (env.TLS_KEY && env.TLS_CERT) {
    opts.key = fs.readFileSync(env.TLS_KEY);
    opts.cert = fs.readFileSync(env.TLS_CERT);
  }
  if (env.ICE_SERVERS) opts.iceServers = JSON.parse(env.ICE_SERVERS);
  opts.logFile = env.DIAG_LOG || path.join(ROOT, '..', '.diag.log');
  const s = await createServer(opts);
  const scheme = s.secure ? 'https' : 'http';
  const lan = lanAddress();
  console.log(`Tiltyard is running.`);
  console.log(`  On this computer:  ${scheme}://localhost:${s.port}`);
  if (lan) console.log(`  On your network:   ${scheme}://${lan}:${s.port}`);
  if (!s.secure && !env.PUBLIC_URL) console.log(`  Phones need HTTPS to share motion sensors: use "make dev" or "make tunnel".`);
}
