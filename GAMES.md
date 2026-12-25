# Writing a game

A game is one file in `public/games/`, listed in `public/games/index.js`. It runs on the host screen. It never touches the network: it is given the players' input and it returns what to draw and what each phone shows.

```js
import { W, H, rank, text, disc } from '../js/kit.js';

export default {
  id: 'my-game',
  name: 'My Game',
  tagline: 'One line for the lobby.',
  how: 'How to hold and move the phone.',
  hold: 'point',            // 'point' | 'flat' | 'shake' | 'pad': which way the phone is held

  setup(players) {          // players: [{ id, name, color }]
    return { t: -3, scores: Object.fromEntries(players.map((p) => [p.id, 0])), over: null };
  },

  update(state, dt, ctx) {  // called every frame on the host
    state.t += dt;
    for (const p of ctx.players) {
      if (p.input.hits.fire) state.scores[p.id]++;
    }
    if (state.t > 30) state.over = rank(state.scores);
  },

  render(c, state, view) {  // called on every screen
    c.fillStyle = '#123'; c.fillRect(0, 0, W, H);
  },

  phone(state, player) {    // what this player's phone shows
    return { title: String(state.scores[player.id]), text: 'Tap!', bg: player.color, buttons: [{ id: 'fire', label: 'FIRE' }] };
  },
};
```

## Team games and timing

- **One result for everyone.** Set `state.summary` when you set `state.over`, and the end screen shows a team card in place of the podium: `{ team: true, stars: 0..3, total, par, line, hits, shifts, combo, worst: { name, icon, tip }, personal: { playerId: 'a line for that phone' } }`. `state.over` is still needed (one entry per player), but its order is not shown. `public/games/nightshift.js` is the example.
- **`input.lat`** is how long that phone's messages take to arrive, in milliseconds. A game that judges timing should take it off, so an action is judged where it was made.
- **Music led by the game.** `follow(name, beat, bpm, layers)` from `public/js/sound.js`, called every frame from `render`, holds the band to the game's own clock (`beat` is how many beats in the game is). `layers` from 0 to 3 is how full it plays. `follow(null)` stops it. Mark the game `quiet: true` so the lobby does not start its own band underneath.
- A phone button may be `tall: true`: a large button that still sits beside others.

## How it appears in the lobby

Beside `id`, `name`, `tagline`, `how` and `hold`, a game may give:

- `players: [min, max]`: the lobby will not start it with fewer than `min`.
- `tags: ['teams', '1 min']`: short labels shown with it.
- `quiet: true`: no band under this game (it has its own sound, or needs silence).

Give it a poster in `public/games/posters.js`: a function `(c, w, h, t)` that draws a small moving picture. It is shown full-screen behind the game's name, on its card on the shelf, and on the phone of whoever is picking.

## The rules

- **State is plain data.** Everything `render` needs is in `state`, because other screens draw from a copy of it sent over the network. No functions, no classes, nothing kept outside it.
- **Give moving things an `id`.** Other screens slide between the states they receive: lists of objects with an `id` are matched by it and their numbers blended. Whole numbers are treated as counts (scores, lives) and never blended; lists without ids are shown as they arrive.
- **The stage is 1600 × 900.** The screen scales it.
- **`render` draws from `state` and `view` only.** `view` is `{ players, pov, t }`. `pov` is the id of the player this screen belongs to in a spread-out lobby, and `null` in a huddle: use it to follow, highlight or hide.
- **The game ends** when `state.over` is set to `[{ id, score }]`, best first (`rank(scores)` builds it).
- Players can join mid-game: `ctx.players` may hold someone `setup` never saw.

## Input

`ctx.players[i].input`:

| Field | Meaning |
|---|---|
| `x`, `y` | Where the phone points on the screen, 0 to 1. Can run a little past the edges. |
| `roll` | Twist of the phone, radians. |
| `tx`, `ty` | Tilt as a joystick, -1 to 1, the phone held flat. |
| `energy` | How hard it is being shaken, m/s². About 20 is flat out. |
| `spin` | How fast it is turning, degrees a second. |
| `hits` | `{ buttonId: n }`: presses since the last frame. A press is never lost. |
| `held` | `{ buttonId: true }` for buttons held down now. |
| `live` | `false` when the phone has gone quiet (asleep, or out of the page). |

Phones without motion sensors send `x`, `y`, `tx`, `ty` from a touch pad, and `energy` stays 0: give a shake game a button as well.

`ctx.buzz(id, ms)` vibrates and flashes a phone.

## The phone's view

`phone(state, player)` returns `{ title, text, bg, buttons }`. `buttons` is a list of `{ id, label, big }`. It is sent only when it changes, so it can be called every frame. This is how a phone becomes part of the game: a secret word, a role, a colour that turns red.

### A gamepad on the phone

For a game played with thumbs, set `hold: 'pad'` and return `layout: 'gamepad'` from `phone`. The phone then shows a stick, round action buttons, and the player's own status and bag. `public/games/spellroad/sim.js` is the example.

| Field | Meaning |
|---|---|
| `stick: true` | Show the stick. It arrives as `input.tx`, `input.ty`. |
| `bars` | `[{ label, v, max, color, thin }]`: health, experience. |
| `gold` | A number shown beside the bars. |
| `buttons` | `[{ id, label, big, hold, cool, badge, off, name }]`. `cool` is a cool-down in seconds that the phone runs itself, so the button answers at once; enforce it in the game too. `hold` sends `input.held[id]` while pressed. |
| `equip`, `bag`, `bagSize` | Items as `{ id, icon, name, r, kind, stat, desc }`. Tapping one opens its card; its buttons arrive as presses named `eq:<id>` and `drop:<id>`. |
| `note`, `toast` | A line of text; `toast` is `{ n, text }` and pops up when `n` changes. |

| `elements`, `queue`, `queueSize` | Things to combine: `elements` is `[{ id, label, color, name }]`, each a button; `queue` is what the game has so far. The phone shows a tap at once and takes the game's word when they differ. |
| `gestures` | Movements of the phone to report as presses: `'flick'` (a sharp push) and `'raise'` (brought upright). Always give a button that does the same, for phones without sensors. |
| `slots` | Names for the `equip` keys, e.g. `{ staff: 'Staff' }`. |

Return only what changes rarely. A countdown in seconds is fine; a timer in milliseconds would resend the view every frame.

### Everything the phone senses

Return `raw: true` and `input.raw` holds the readings themselves: `o` (the orientation angles alpha, beta, gamma), `a` (the hardest push since the last reading, m/s², gravity taken out), `g` (acceleration with gravity), `r` (turning speed, deg/s), `h` (compass heading, or `null`), `mic` (loudness 0 to 1), `cam` (the colour the camera sees, `[r, g, b]`), `t` (fingers on the touch surface, each `[x, y]` from 0 to 1) and `vib` (can this phone vibrate).

- `surface: 'Draw here'` puts a bare touch surface on the phone; its fingers arrive in `raw.t`.
- `ask: ['mic']` or `['cam']` shows a button that switches that on. Nothing listens or looks until the player taps it, and it is switched off when the game stops asking.
- `smooth: 0..10` makes the pointer quicker or steadier.
- `poster: gameId` shows that game's poster on the phone.

`public/games/playground/lab.js` has the sums most games need on these: `push()` finds one hard shove and reports its strength once, `faceUp()` says whether the screen faces the sky.

## Drawing in 3D

The HQ's shared 3D canvas is in `public/js/hq/gl.js`: call `show(stage, scene, camera)` from `render` (it sizes and places the canvas under the stage and hides it again on the first frame nobody draws). `makeAvatar(look)` in `public/js/hq/avatar.js` gives a player's character; `view.players[i].look` is their look. `public/games/nightshift/floor.js` is the example.


`render` may draw with three.js into a canvas of its own, placed under the stage, and clear the stage so it shows through; the 2D drawing then goes over the top (names, bars, the party's status). `public/games/spellroad/view.js` does this. Give the game an `unmount()` that hides that canvas: the screen calls it when the game leaves. Do not copy a WebGL canvas onto the stage each frame; it stalls the graphics card. `three` and `three/addons/` are importable as they are.

## Sound

Call `sfx(state, 'coin')` in `update` when something happens, and `hear(state)` at the top of `render` (both from `public/js/kit.js`): every screen then plays what it has not heard. Give the state a `run: Math.random()` in `setup`, so a new play-through is not mistaken for the last one. The kinds are the keys of `FX` in `public/js/sound.js`.

`buddy(c, x, y, size, color, { kind, mood, lean })` in `kit.js` draws a player: on the big screen it draws that player's own character (the one they dressed in the HQ), found by colour; elsewhere a little person. Use it for players so they look like themselves.

Every game is introduced by a minigame card (the players lined up, `how` and `hold`, a READY on each phone), so write `how` as the one or two sentences a player needs before starting.

## Checking it

`test/games.test.js` runs every listed game against the contract and plays it to its end. `make e2e` plays every game with two bot phones and two screens.
