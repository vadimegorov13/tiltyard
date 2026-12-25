// Pictures of a game in play, for looking at how it draws. Hidden browsers, bot phones.
//   node scripts/shot.mjs <game index> <players> <seconds> <folder> [js to run on the host first]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from '../server/server.js';

const [g = '0', n = '3', secs = '6', out = '.', ...preps] = process.argv.slice(2);
const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const build = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()[0] : null;
const exe = process.env.CHROMIUM || (build && ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'].map((r) => path.join(dir, build, r)).find(fs.existsSync)) || undefined;

const srv = await createServer({ port: 0, iceServers: [] });
const base = `http://localhost:${srv.port}`;
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const host = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
host.on('pageerror', (e) => console.log('host error:', e.message));
host.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('host says:', m.text().slice(0, 300)); });
await host.goto(`${base}/?host=huddle`);
await host.waitForFunction(() => window.tiltyard.snap?.code);
const code = await host.evaluate(() => window.tiltyard.snap.code);
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
const land = await browser.newContext({ viewport: { width: 780, height: 360 }, hasTouch: true });
const pads = [];
for (let i = 0; i < +n; i++) { const p = await (i === 1 ? land : ctx).newPage(); p.on('pageerror', (e) => console.log('pad error:', e.message)); await p.goto(`${base}/p/${code}?bot=1&name=${['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'][i % 6]}`); pads.push(p); }
await host.waitForFunction((k) => window.tiltyard.snap.players.length === k, +n);
await host.evaluate((k) => window.tiltyard.play(k), +g);
await host.waitForFunction(() => window.tiltyard.snap.scene === 'game');
for (const p of preps) { await host.evaluate(p); await new Promise((r) => setTimeout(r, 1300)); }
await new Promise((r) => setTimeout(r, +secs * 1000));
await host.screenshot({ path: path.join(out, 'play.png') });
await pads[0].screenshot({ path: path.join(out, 'play-phone.png') });
if (pads[1]) await pads[1].screenshot({ path: path.join(out, 'play-phone-wide.png') });
console.log(await host.evaluate(() => { const s = window.tiltyard.snap.state; return JSON.stringify({ stop: s.stop, phase: s.phase, enemies: s.enemies?.length, level: s.level, heroes: s.heroes?.map((h) => [Math.round(h.x), Math.round(h.hp), h.down > 0, h.dead, h.kills]) }); }));
await browser.close(); await srv.close();
