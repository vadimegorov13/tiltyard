// Pictures of every Playground station, for looking at how each one draws. Hidden browsers, one bot phone.
//   node scripts/tour.mjs <folder>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from '../server/server.js';

const out = process.argv[2] || '.';
const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const build = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()[0] : null;
const exe = process.env.CHROMIUM || (build && ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'].map((r) => path.join(dir, build, r)).find(fs.existsSync)) || undefined;
const srv = await createServer({ port: 0, iceServers: [] });
const base = `http://localhost:${srv.port}`;
const browser = await chromium.launch({ executablePath: exe, headless: true });
const host = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
host.on('pageerror', (e) => console.log('host error:', e.message));
await host.goto(`${base}/?host=huddle`);
await host.waitForFunction(() => window.tiltyard.snap?.code);
const code = await host.evaluate(() => window.tiltyard.snap.code);
const pad = await (await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true })).newPage();
pad.on('pageerror', (e) => console.log('pad error:', e.message));
await pad.goto(`${base}/p/${code}?bot=1&name=Ana`);
await host.waitForFunction(() => window.tiltyard.snap.players.length === 1);
const idx = await host.evaluate(() => [...document.querySelectorAll('#games .card b')].findIndex((e) => e.textContent === 'Playground'));
await host.evaluate((k) => window.tiltyard.play(k), idx);
await host.waitForFunction(() => window.tiltyard.snap.scene === 'game');
const n = await host.evaluate(() => 22);
for (let i = 0; i < n; i++) {
  await new Promise((r) => setTimeout(r, 2600));
  const id = await host.evaluate(() => window.tiltyard.snap.state.i);
  await host.screenshot({ path: path.join(out, `${String(i + 1).padStart(2, '0')}.png`) });
  if (i === 0 || i === 15 || i === 17) await pad.screenshot({ path: path.join(out, `phone-${i + 1}.png`) });
  await pad.locator('#buttons button', { hasText: '▶' }).dispatchEvent('pointerdown');
  await host.waitForFunction((k) => window.tiltyard.snap.state.i !== k, id);
}
await browser.close(); await srv.close();
