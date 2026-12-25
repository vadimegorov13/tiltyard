// How does the host hold up with many phones? Hidden browsers, bot phones.
// Run with: make load   (N=10 by default)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from '../server/server.js';

const N = Number(process.env.N) || 10;
const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const build = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()[0] : null;
const exe = process.env.CHROMIUM || (build && ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'].map((r) => path.join(dir, build, r)).find(fs.existsSync)) || undefined;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const srv = await createServer({ port: 0, iceServers: [] });
const base = `http://localhost:${srv.port}`;
const browser = await chromium.launch({ executablePath: exe, headless: true, args: process.env.GPU ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const host = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
await host.goto(`${base}/?host=huddle`);
await host.waitForFunction(() => window.tiltyard.snap?.code);
const code = await host.evaluate(() => window.tiltyard.snap.code);
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } });
for (let i = 0; i < N; i++) await (await ctx.newPage()).goto(`${base}/p/${code}?bot=1&name=P${i + 1}`);
await host.waitForFunction((n) => window.tiltyard.snap.players.length === n && window.tiltyard.snap.players.every((p) => p.via === 'direct'), N, { timeout: 20000 });
console.log('drawing with:', await host.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return gl ? gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'no WebGL'; }));
const colours = new Set(await host.evaluate(() => window.tiltyard.snap.players.map((p) => p.color))).size;

let failed = false;
const games = await host.locator('#games .card').count();
const names = await host.evaluate(() => [...document.querySelectorAll('#games .card b')].map((e) => e.textContent));
for (let g = 0; g < games; g++) {
  if (process.env.ONLY && !names[g].includes(process.env.ONLY)) continue;
  await host.evaluate((k) => window.tiltyard.play(k), g);
  await host.waitForFunction(() => window.tiltyard.snap.scene === 'game' && window.tiltyard.snap.state.t > 2.5, null, { timeout: 30000 });
  // Frame times on the host, and how many readings a second arrive from each phone.
  const r = await host.evaluate(() => new Promise((done) => {
    const times = []; let last = performance.now(); const t0 = last;
    const step = (now) => { times.push(now - last); last = now; if (now - t0 < 3000) requestAnimationFrame(step); else { times.sort((a, b) => a - b); done({ frames: times.length, median: times[times.length >> 1], worst: times[Math.floor(times.length * 0.99)] }); } };
    requestAnimationFrame(step);
  }));
  const name = await host.evaluate(() => window.tiltyard.snap.game);
  const ok = r.median < 20 && r.worst < 40;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} with ${N} phones: ${(r.frames / 3).toFixed(0)} frames a second, median frame ${r.median.toFixed(1)} ms, slowest 1% ${r.worst.toFixed(1)} ms`);
  // A round may have ended by itself by now: leave by whichever button is showing.
  await host.evaluate(() => document.querySelector(window.tiltyard.snap.scene === 'results' ? '#back' : '#quit').click());
  await wait(200);
}
console.log(`${colours === N ? 'ok  ' : 'FAIL'} ${colours} different colours for ${N} phones; all ${N} connected directly`);
await browser.close(); await srv.close();
process.exit(failed || colours !== N ? 1 : 0);
