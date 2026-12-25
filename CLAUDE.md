# CLAUDE.md — Tiltyard

Party games on a big screen with phones as motion controllers. Plain HTML, CSS and JavaScript modules: no build step, no framework. The server is Node with two dependencies (`ws`, `qrcode`). The HQ, the characters, Night Shift and Spellroad draw with `three`, served straight from `node_modules` at `/vendor/three/`.

- `server/rooms.js`: rooms and who may talk to whom. `server/server.js`: HTTP(S), QR codes, the WebSocket.
- `public/js/screen.js`: the big screen (host and extra screens). `public/js/pad.js`: the phone; `public/js/hubpad.js`: the phone in the HQ (stick, USE, wardrobe, stations, voting).
- `public/js/hq/`: the HQ lobby. `world.js` where everything is, `sim.js` the people, animals, stations and the game table (pure, tested), `view.js` the 3D HQ, `looks.js` every character slot (pure), `avatar.js` the 3D character, `lineup.js` the minigame card and podium, `portrait.js` characters as pictures for 2D games, `gl.js` the one shared 3D canvas, `assets.js` model loading.
- `public/assets/`: downloaded models (CC0, one CC-BY). Every new one goes in `CREDITS.md`.
- `public/js/sensors.js`: orientation to pointer, tilt, shake. Pure maths, tested in Node.
- `public/js/net.js`: the reconnecting socket and the direct WebRTC channel.
- `public/games/`: one file per game. The contract is in `GAMES.md`. `posters.js` holds each game's lobby poster.
- `public/js/sound.js`: every sound and the looping band, synthesised; no audio files.
- `public/fonts/`: Lilita One and Fredoka (SIL Open Font License).

## Rules

- The server stays ignorant of games. It relays.
- The host screen is the authority. Phones send input; other screens draw the host's state.
- Game state is plain data and `render` reads only `state` and `view`: extra screens depend on it.
- Motion data goes over the direct channel when it is open and through the server when it is not. Anything that must arrive (views, buzzes, signalling) goes through the server.
- Every game must be playable on a phone without motion sensors (touch pad, buttons).
- Works in Safari on iPhone and Chrome on Android. Sensor permission must be asked inside a tap.

## Checks

`make test` (unit) and `make e2e` (hidden browsers: two screens, bot phones, every game, reconnects). Both must pass before a change is done. Neither shows a window.

A real phone needs HTTPS: `make dev` or `make tunnel` (README).
