// Pictures of the screens around the games: home, the lobby as people join and browse, the podium, the phone.
//   node scripts/look.mjs <folder>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from '../server/server.js';

const out = process.argv[2] || '.';
const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const build = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()[0] : null;
const exe = process.env.CHROMIUM || (build && ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'].map((r) => path.join(dir, build, r)).find(fs.existsSync)) || undefined;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await createServer({ port: 0, iceServers: [] });
const base = `http://localhost:${srv.port}`;
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const host = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
host.on('pageerror', (e) => console.log('host error:', e.message));
host.on('console', (m) => { if (m.type() === 'error') console.log('host says:', m.text().slice(0, 200)); });
await host.goto(base);
await wait(900);
await host.screenshot({ path: path.join(out, 'home.png') });
await host.click('#huddle');
await host.waitForFunction(() => window.tiltyard.snap?.code);
await wait(500);
await host.screenshot({ path: path.join(out, 'lobby-empty.png') });
const code = await host.evaluate(() => window.tiltyard.snap.code);
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
const pads = [];
const join = await ctx.newPage(); await join.goto(`${base}/p/${code}`); await wait(500); await join.screenshot({ path: path.join(out, 'phone-join.png') }); await join.close();
for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eli']) { const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('pad error:', e.message)); await p.goto(`${base}/p/${code}?bot=1&name=${name}`); pads.push(p); }
await host.waitForFunction(() => window.tiltyard.snap.players.length === 5);
await wait(900);
await host.screenshot({ path: path.join(out, 'lobby.png') });
await pads[0].screenshot({ path: path.join(out, 'phone-leader.png') });
await pads[1].screenshot({ path: path.join(out, 'phone-waiting.png') });
// The HQ a few seconds on, with everyone out of their lockers.
await wait(5000);
await host.screenshot({ path: path.join(out, 'lobby-later.png') });
// Play each new game for a few seconds for a picture, then end it to see the podium once.
const names = await host.evaluate(() => [...document.querySelectorAll('#games .card b')].map((e) => e.textContent));
for (const want of (process.env.GAMES || 'Heave Ho,Hot Spud,Splat Wall,Big Catch,Scribble Guess').split(',')) {
  const i = names.indexOf(want);
  await host.evaluate((k) => window.tiltyard.play(k), i);
  await host.waitForFunction(() => window.tiltyard.snap.scene === 'game');
  await wait(Number(process.env.SECS || 8) * 1000);
  const id = await host.evaluate(() => window.tiltyard.snap.game);
  await host.screenshot({ path: path.join(out, `game-${id}.png`) });
  await pads[0].screenshot({ path: path.join(out, `game-${id}-phone.png`) });
  await pads[1].screenshot({ path: path.join(out, `game-${id}-phone2.png`) });
  await host.evaluate(() => { const s = window.tiltyard.snap; s.state.over = s.players.map((p, k) => ({ id: p.id, score: [420, 380, 255, 120, 40][k] ?? 0 })); });
  await host.waitForFunction(() => window.tiltyard.snap.scene === 'results');
  if (want === 'Heave Ho') { await wait(3200); await host.screenshot({ path: path.join(out, 'results.png') }); await pads[0].screenshot({ path: path.join(out, 'phone-results.png') }); }
  await host.click('#back');
  await host.waitForFunction(() => window.tiltyard.snap.scene === 'lobby');
}
await browser.close(); await srv.close();
