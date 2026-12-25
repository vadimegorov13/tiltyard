// End to end, in hidden browsers: a host screen, a second screen, two phones.
// Nothing appears on the desktop. Run with: make e2e
//
// Checks that phones join by the lobby's address, that their motion reaches the host
// (directly, over WebRTC), that each game runs to its results, that a second screen
// follows along with its own point of view, and that the phone shows what the game says.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from '../server/server.js';

const shots = process.env.SHOTS || null;
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`); };
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 50)); }
};

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  const builds = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const b of builds) {
    for (const rel of ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']) {
      const p = path.join(dir, b, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined; // let Playwright look for its own
}

const srv = await createServer({ port: 0, iceServers: [] });
const base = `http://localhost:${srv.port}`;
const browser = await chromium.launch({ executablePath: findChromium(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open(url, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: !!viewport && viewport.width < 600 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
  await page.goto(url);
  return page;
}
const snapOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.tiltyard.snap)));
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) }); };

try {
  // ---- the host starts a "spread out" lobby
  const host = await open(base, { width: 1440, height: 810 });
  await shot(host, '1-home');
  await host.click('#remote');
  await until(() => host.evaluate(() => !!window.tiltyard.snap?.code));
  let s = await snapOf(host);
  const hostId = await host.evaluate(() => window.tiltyard.id);
  check('host gets a lobby code', /^[A-Z]{4}$/.test(s.code), s.code);
  const qr = await host.getAttribute('#qr', 'data-src');
  const padUrl = decodeURIComponent(qr.split('d=')[1]);
  check('the code to scan holds the lobby address and this screen', padUrl.includes(`/p/${s.code}?s=${hostId}`), padUrl);
  check('the QR image is served', (await host.evaluate(async (u) => (await (await fetch(u)).text()).startsWith('<svg'), qr)));

  // ---- a second screen joins, then two phones: one per screen
  const screen2 = await open(`${base}/?room=${s.code}`, { width: 1280, height: 720 });
  await until(() => screen2.evaluate(() => !!window.tiltyard.snap));
  const screen2Id = await screen2.evaluate(() => window.tiltyard.id);

  const phone = { width: 390, height: 780 };
  const a = await open(`${base}/p/${s.code}?s=${hostId}&bot=1&name=Ana`, phone);
  await until(async () => (await snapOf(host)).players.length === 1);
  const b = await open(`${base}/p/${s.code}?s=${screen2Id}&bot=1&name=Ben`, phone);

  s = await until(async () => { const k = await snapOf(host); return k.players.length === 2 && k.players.every((p) => p.live) && k; }, 20000);
  check('two phones joined and their motion arrives', !!s, s && s.players.map((p) => p.name).join(', '));
  check('each phone has its own colour', s.players[0].color !== s.players[1].color);

  const direct = await until(async () => { const k = await snapOf(host); return k.players.every((p) => p.via === 'direct') && k; }, 20000);
  check('phones reach the host directly over WebRTC', !!direct);
  const lat = await until(async () => { const k = await snapOf(host); return k.players.every((p) => p.lat != null) && k.players.map((p) => p.lat); });
  check('latency is measured', !!lat, lat ? `${lat.join(' ms, ')} ms one way` : '');

  const x1 = (await snapOf(host)).players[0].x;
  check('the pointer moves with the phone', !!(await until(async () => Math.abs((await snapOf(host)).players[0].x - x1) > 0.01, 3000)));

  // ---- the HQ: everyone starts at their locker, dressed as their phone remembers
  let va = await a.evaluate(() => window.tiltyardPad.state.view);
  check('the HQ: a new player starts at their locker with the wardrobe open', va.layout === 'hub' && ['wardrobe', 'move'].includes(va.mode), `${va.layout}/${va.mode}`);
  const looks = await until(async () => { const k = await snapOf(host); return k.players.every((p) => p.look?.upper) && k.players.map((p) => p.look.upper + '/' + p.look.head); });
  check('the HQ: each phone sends its own character', !!looks, looks ? looks.join(', ') : '');
  check('the HQ is drawn in 3D', !!(await until(() => host.evaluate(() => { const cv = document.querySelector('canvas.world3d'); return !!cv && cv.style.display === 'block' && cv.width > 300; }), 6000)));
  const walked = await until(async () => { const k = await snapOf(host); return Object.values(k.hub.players).some((p) => !p.act && p.sp > 0.3) && k; }, 8000);
  check('the HQ: players leave their lockers and walk about with the stick', !!walked);
  const phoneLook = await a.evaluate(() => window.tiltyardPad.state.view);
  check('the HQ: the phone shows a stick and a USE button while walking', !!(await until(async () => { const v = await a.evaluate(() => window.tiltyardPad.state.view); return v.mode === 'move' && v.stick && v; }, 6000)), phoneLook.mode);
  await shot(host, '2-lobby'); await shot(a, '2-phone-hub');

  // ---- choosing at the table, by votes from the phones
  await host.selectOption('#pick-mode', 'vote');
  await a.evaluate(() => { window.tiltyardPad.quiet = true; }); await b.evaluate(() => { window.tiltyardPad.quiet = true; });
  await host.click('#force');
  const vote = await until(async () => { const v = await a.evaluate(() => window.tiltyardPad.state.view); return v.mode === 'vote' && v.vote?.games?.length && v; }, 6000);
  check('the table: the vote opens on every phone with the games to pick from', !!vote, vote ? `${vote.vote.games.length} games` : '');
  // Tap the third game on both phones (again if the list was being redrawn at that moment).
  for (const [pg, name] of [[a, 'Ana'], [b, 'Ben']]) {
    await until(async () => {
      const k = await snapOf(host); if (k.scene !== 'lobby') return true;
      const id = k.players.find((p) => p.name === name).id;
      const want = await pg.evaluate(() => window.tiltyardPad.state.view.vote?.games?.[2]?.id);
      if (want && k.hub.table.votes[id] === want) return true;
      const v = await pg.evaluate(() => window.tiltyardPad.state.view);
      // A phone that went quiet does not hold the vote up: the others may already have decided.
      if (v.mode !== 'vote' || !v.vote?.can) { await new Promise((r) => setTimeout(r, 300)); return false; }
      await pg.locator('#vote-list .vg').nth(2).dispatchEvent('pointerdown', {}, { timeout: 2000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
      return false;
    }, 6000);
  }
  const picked = await until(async () => { const k = await snapOf(host); return k.scene === 'intro' && k; }, 12000);
  check('the table: when everyone has voted the game is chosen and its card comes up', !!picked && picked.game === null && picked.sel === 2, picked ? `scene ${picked.scene}, game ${picked.sel}` : '');
  const iv = await until(async () => { const v = await a.evaluate(() => window.tiltyardPad.state.view); return v.buttons?.some((k) => k.id === 'ready') && v; });
  check('the minigame card: each phone gets a READY button', !!iv, iv?.title);
  await shot(host, '2-intro');
  for (const pg of [a, b]) await pg.locator('#buttons button', { hasText: 'READY' }).dispatchEvent('pointerdown');
  check('the minigame card: when everyone is ready the game starts', !!(await until(async () => (await snapOf(host)).scene === 'game', 8000)));
  await host.evaluate(() => { const sn = window.tiltyard.snap; sn.state.over = sn.players.map((p, k) => ({ id: p.id, score: 10 - k })); });
  await until(async () => (await snapOf(host)).scene === 'results');
  await a.evaluate(() => { window.tiltyardPad.quiet = false; }); await b.evaluate(() => { window.tiltyardPad.quiet = false; });
  await until(async () => (await a.evaluate(() => window.tiltyardPad.state.view)).buttons?.some((k) => k.id === 'lobby'));
  await a.locator('#buttons button', { hasText: 'Back to the HQ' }).dispatchEvent('pointerdown');
  check('after a game everyone goes back to the HQ', !!(await until(async () => (await snapOf(host)).scene === 'lobby')));
  await host.selectOption('#pick-mode', 'screen');

  const s2 = await until(async () => { const k = await snapOf(screen2); return k?.players.length === 2 && k; });
  check('the second screen sees the lobby', !!s2);
  check('the second screen gets the game straight from the host over WebRTC', !!(await until(() => screen2.evaluate(() => window.tiltyard.direct), 10000)));
  check('each screen shows its own code to scan', (await screen2.getAttribute('#qr', 'data-src')).includes(encodeURIComponent(`?s=${screen2Id}`)));

  // ---- the screen picks each game in turn; play each one through
  const games = await host.evaluate(() => [...document.querySelectorAll('#games .card b')].map((e) => e.textContent));
  for (let i = 0; i < games.length; i++) {
    await until(async () => (await snapOf(host)).scene === 'lobby');
    await host.click('#force');
    await until(() => host.evaluate(() => document.body.dataset.picking === '1'), 6000);
    await host.locator('#games .card').nth(i).dispatchEvent('click');
    await until(async () => (await snapOf(host)).scene === 'intro', 8000);
    await host.click('#start');
    const started = await until(async () => { const k = await snapOf(host); return k.scene === 'game' && k; });
    check(`${games[i]}: chosen on the screen, through its card, and started`, !!started && started.sel === i);
    await until(async () => (await snapOf(host)).state.t > 0.8, 6000);
    await shot(host, `3-${started?.game}`); await shot(screen2, `3-${started?.game}-screen2`); await shot(a, `3-${started?.game}-phone`);

    const follow = await until(async () => { const k = await snapOf(screen2); return k?.scene === 'game' && k.state.t > 0 && k; });
    check(`${games[i]}: the second screen follows`, !!follow);
    if (i === 0) {
      // How far behind the host is the second screen? Compare the game clock on both at one moment.
      const lags = [];
      for (let k = 0; k < 10; k++) {
        const [h, v] = await Promise.all([host.evaluate(() => window.tiltyard.snap.state.t), screen2.evaluate(() => window.tiltyard.snap.state.t)]);
        lags.push(Math.abs(h - v) * 1000);
        await new Promise((r) => setTimeout(r, 30));
      }
      lags.sort((x, y) => x - y);
      // Judged in the host's own frames: these hidden browsers draw in software and run slowly, a real screen does not.
      const gap = (await screen2.evaluate(() => window.tiltyard.lag)).gap;
      check('the second screen draws within three of the host\'s frames', lags[5] < Math.max(60, gap * 3), `median ${lags[5].toFixed(0)} ms behind; the host sends a frame every ${gap} ms here`);
    }
    va = await a.evaluate(() => window.tiltyardPad.state.view);
    check(`${games[i]}: the phone shows the game's view`, !!va.title || va.layout === 'gamepad', `"${va.title}" hold=${va.hold}`);

    // Finish quickly: jump the game's clock on the host rather than wait a minute.
    if (started?.game === 'nightshift') {
      // Skip the briefing, then watch a shift change deal both phones new jobs.
      await host.evaluate(() => { const st = window.tiltyard.snap.state; st.sb = 23.5; });
      const first = await until(async () => { const k = (await snapOf(host)).state; return k.phase === 'shift' && Object.keys(k.assign).length === 2 && k; }, 8000);
      check('Night Shift: after the briefing both players are dealt a job', !!first, first ? first.jobs.map((m) => m.job).join(', ') : '');
      const cardA = await until(async () => { const v = await a.evaluate(() => window.tiltyardPad.state.view); return /LOOK (UP|DOWN)/.test(v.text || '') && v; }, 5000);
      check('Night Shift: the phone shows the job and where to look', !!cardA, cardA ? `${cardA.title} · ${cardA.text.slice(0, 40)}` : '');
      const jobsBefore = first ? first.jobs.map((m) => m.job).join() : '';
      await host.evaluate(() => { const st = window.tiltyard.snap.state; st.sb = st.len - 0.4; st.meter = st.goal + 7; });
      const second = await until(async () => { const k = (await snapOf(host)).state; return k.shift === 1 && k; }, 6000);
      check('Night Shift: at the switch everyone gets a different job, and the surplus is banked', !!second && second.jobs.map((m) => m.job).join() !== jobsBefore && second.bank === 7, second ? `${second.jobs.map((m) => m.job).join(', ')}; bank ${second.bank}` : '');
      check('Night Shift: the second screen follows the shift', !!(await until(async () => (await snapOf(screen2)).state?.shift === 1, 5000)));
      await shot(host, '7-nightshift'); await shot(a, '7-nightshift-phone');
      // Jump to the last moment of the finale and let the run end by itself.
      await host.evaluate(() => { const st = window.tiltyard.snap.state; st.shift = 10; st.len = 16; st.sb = 15.7; st.total = 70; });
      const end = await until(async () => { const k = await snapOf(host); return k.scene === 'results' && k; }, 30000);
      check('Night Shift: the run ends with one result for the whole crew, not a ranking', !!end?.summary?.team && typeof end.summary.line === 'string' && end.summary.stars >= 0, end?.summary ? `${end.summary.stars} stars: ${end.summary.line}` : '');
      const pv = await until(async () => { const v = await a.evaluate(() => window.tiltyardPad.state.view); return /[★☆]/.test(v.title || '') && v; }, 5000);
      check('Night Shift: each phone shows the stars and its owner\'s own best moment', !!pv && pv.buttons?.some((k) => k.id === 'again'), pv ? pv.text : '');
      await shot(host, '7-nightshift-result');
    }
    if (started?.game === 'spellroad') {
      const pv = await a.evaluate(() => window.tiltyardPad.state.view);
      check('Spellroad: the phone is a gamepad with health, five elements, a bag, and flick and raise gestures', pv.layout === 'gamepad' && pv.bars?.length === 2 && pv.elements?.length === 5 && pv.bagSize === 8 && pv.gestures?.join() === 'flick,raise', `${pv.buttons?.map((k) => k.id)}`);
      check('Spellroad: the big screen draws in 3D', await host.evaluate(() => { const cv = document.querySelector('canvas:not(#stage):not(#overlay):not(.world3d)'); return !!cv && cv.style.display === 'block' && cv.width > 300; }));
      // Keep everyone safe, give Ana something to carry, then use the phone to equip it.
      await host.evaluate(() => { const st = window.tiltyard.snap.state; st.enemies.length = 0; st.wave = 0; for (const h of st.heroes) h.inv = 9999; st.heroes[0].bag.push({ id: 9001, kind: 'staff', type: 'storm', r: 2, name: 'Starlit Storm Staff' }); });
      await until(async () => (await a.evaluate(() => window.tiltyardPad.state.view)).bag?.length === 1);
      const hidden = await b.evaluate(() => window.tiltyardPad.state.view.bag.length);
      check('Spellroad: the bag is on its owner\'s phone only', hidden === 0);
      await a.locator('#gp-bag .slot').first().dispatchEvent('pointerup');
      await a.locator('#gp-detail .go').dispatchEvent('pointerup');
      check('Spellroad: tapping an item on the phone and Equip puts it on in the game', !!(await until(async () => (await snapOf(host)).state.heroes[0].eq.staff?.name === 'Starlit Storm Staff')));
      // Tapping elements builds a spell on the phone at once, and in the game a moment later.
      const ana = (await snapOf(host)).state.heroes[0].id;
      const queued = async () => (await snapOf(host)).state.heroes.find((h) => h.id === ana).q.join();
      await a.evaluate(() => { window.tiltyardPad.quiet = true; });
      // The bot may have left a spell half built: throw it away first.
      await a.locator('#gp-btns .pb', { hasText: '✨' }).dispatchEvent('pointerdown');
      await until(async () => (await queued()) === '', 6000);
      await until(async () => (await a.locator('#gp-queue i.on').count()) === 0, 3000);
      await new Promise((r) => setTimeout(r, 700));
      for (const name of ['Fire', 'Stone']) await a.locator('#gp-els .elb', { hasText: name }).dispatchEvent('pointerdown');
      check('Spellroad: tapped elements show on the phone straight away', (await a.locator('#gp-queue i.on').count()) === 2);
      check('Spellroad: and reach the game', !!(await until(async () => (await queued()) === 'fire,stone', 4000)), await queued());
      await a.locator('#gp-btns .pb', { hasText: '✨' }).dispatchEvent('pointerdown');
      const fired = await until(async () => { const st = (await snapOf(host)).state; return st.heroes.find((h) => h.id === ana).q.length === 0 && st; }, 4000);
      check('Spellroad: Cast throws the spell', !!fired);
      await shot(host, '6-spellroad'); await shot(screen2, '6-spellroad-screen2'); await shot(a, '6-spellroad-phone');
      await host.evaluate(() => { const st = window.tiltyard.snap.state; st.embers = 0; for (const h of st.heroes) { h.inv = 0; h.hp = 0; h.down = 0.2; } });
    }
    // Finish at once rather than play it out: hand the game a result for everyone.
    await host.evaluate(() => { const sn = window.tiltyard.snap; if (!sn.state.over) sn.state.over = sn.players.map((p, k) => ({ id: p.id, score: 10 - k })); });
    const done = await until(async () => { const k = await snapOf(host); return k.scene === 'results' && k; }, 60000);
    check(`${games[i]}: ends with results for both players`, done?.results?.length === 2, done ? done.results.map((r) => r.score).join(' / ') : '');
    await until(async () => (await a.evaluate(() => window.tiltyardPad.state.view)).buttons?.some((k) => k.id === 'lobby'));
    if (i === 0) { await shot(host, '4-results'); await shot(a, '4-phone-results'); }
    await a.locator('#buttons button', { hasText: 'Back to the HQ' }).dispatchEvent('pointerdown');
    check(`${games[i]}: the phone takes everyone back to the HQ`, !!(await until(async () => (await snapOf(host)).scene === 'lobby')));
  }

  // ---- point of view
  const povHost = await host.evaluate(() => document.querySelector('#players li:nth-child(1)').textContent.includes('this screen'));
  const pov2 = await screen2.evaluate(() => document.querySelector('#players li:nth-child(2)').textContent.includes('this screen'));
  check('each screen knows which player sits at it', povHost && pov2);

  // ---- a phone that leaves, and a host that reloads
  await b.close();
  check('a phone that closes leaves the lobby', !!(await until(async () => (await snapOf(host)).players.length === 1)));
  await host.reload();
  s = await until(async () => { const k = await host.evaluate(() => window.tiltyard.snap && JSON.parse(JSON.stringify(window.tiltyard.snap))); return k?.players.length === 1 && k.players[0].live && k; }, 10000);
  check('the host reloads and keeps its lobby and players', !!s && s.code === direct?.code, s ? `${s.code} (was ${direct?.code}), ${s.players[0].name}` : '');

  // ---- a phone with no sensors (and no bot): the HQ is all touch, and the look it chose is kept
  const c = await open(`${base}/p/${s.code}`, phone);
  await c.fill('#name', 'Cy');
  await shot(c, '5-phone-join');
  await c.click('#join > button');
  await until(async () => (await snapOf(host)).players.length === 2);
  await until(() => c.evaluate(() => document.body.dataset.sensors === '0'), 4000);
  await until(() => c.evaluate(() => document.body.dataset.hub === 'wardrobe'), 6000);
  await c.locator('#wd-tabs button', { hasText: 'Headwear' }).click();
  await c.locator('#wd-options button', { hasText: 'Crown' }).click();
  const crowned = await until(async () => (await snapOf(host)).players.find((q) => q.name === 'Cy')?.look?.head === 'crown');
  check('the wardrobe: a change on the phone reaches the screen', !!crowned);
  check('the wardrobe: the phone keeps the look (localStorage and a cookie)', await c.evaluate(() => JSON.parse(localStorage.getItem('tiltyard-look')).head === 'crown' && document.cookie.includes('tiltyard_look=')));
  await c.locator('#wd-done').click();
  await until(() => c.evaluate(() => document.body.dataset.hub === 'move'), 6000);
  const cyId = (await snapOf(host)).players.find((q) => q.name === 'Cy').id;
  const start = (await snapOf(host)).hub.players[cyId];
  const box = await c.locator('#hub-stick').boundingBox();
  check('a phone without motion sensors walks with the touch stick', !!box && box.height > 80);
  if (box) {
    await c.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await c.mouse.down();
    await c.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2, { steps: 6 });
    const moved = await until(async () => { const p = (await snapOf(host)).hub.players[cyId]; return p && p.x > start.x + 1 && p; }, 5000);
    await c.mouse.up();
    check('dragging the stick walks that player\'s character across the HQ', !!moved, moved ? `x ${start.x.toFixed(1)} → ${moved.x.toFixed(1)}` : '');
  }
  await shot(c, '5-phone-touch');
  // Back again later: the phone brings the same look with it.
  await c.reload();
  await c.click('#join > button');
  check('a phone that comes back wears the look it chose', !!(await until(async () => (await snapOf(host)).players.find((q) => q.name === 'Cy')?.look?.head === 'crown', 8000)));

  // ---- the same controller opened twice (a double tap on Join did this on a real phone)
  await c.evaluate(() => { document.body.dataset.scene = 'join'; });
  await c.click('#join > button'); await c.click('#join > button');
  await new Promise((r) => setTimeout(r, 2500));
  const before = srv.joins;
  await new Promise((r) => setTimeout(r, 2000));
  check('joining twice does not start a reconnect loop', srv.joins === before && (await c.evaluate(() => window.tiltyardPad.state.joined)), `${srv.joins - before} new connections in 2 s`);

  const bad = await open(`${base}/p/QQQQ`, phone);
  await bad.click('#join > button');
  check('a wrong code says so', !!(await until(() => bad.evaluate(() => !document.getElementById('error').hidden && document.getElementById('error').textContent.includes('no lobby')))));

  check('no errors in any page', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('the run finished', false, e.stack);
} finally {
  await browser.close();
  await srv.close();
}

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
