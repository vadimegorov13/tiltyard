# Tiltyard

Party games on a big screen, played with phones as motion controllers. Open the site on a computer or TV, people scan the code with their phones, and the phones become pointers, steering trays and shakers. No app to install.

## Run it

```sh
make run      # http://localhost:8080, this computer only
make dev      # HTTPS on your network, for real phones
make tunnel   # a public HTTPS address (needs ngrok or cloudflared)
make test     # unit tests
make e2e      # two screens, phones and every game, in hidden browsers
```

**Phones need HTTPS.** Browsers only hand motion sensors to pages served over HTTPS. Without it a phone still joins, and gets a touch pad instead.

- `make dev` signs its own certificate. Each phone warns once that it is not trusted; choose to continue. Some iPhones accept the page but still refuse the live connection behind it. If a phone sticks at "reconnecting…", use `make tunnel`.
- `make tunnel` gives a real HTTPS address through ngrok (or cloudflared, if ngrok is not installed), with no certificate to accept. Open that address on the big screen. ngrok's free plan shows each visitor a one-time "Visit Site" page first.
- With no phone at hand, "Add a test player" in the lobby adds a bot that waves, tilts and shakes by itself.

## How it plays

1. On the big screen choose **Huddle** (everyone looks at this screen) or **Spread out** (everyone has their own computer).
2. Phones scan the code. Each player appears at their own locker in the **HQ** and gets dressed on their phone (see below).
3. Everyone walks to the **table** in the middle of the lounge. When all are round it the table opens: everyone votes on their phone, or the VIP (first to join) picks, or the screen picks. The big screen's **Who picks the game** setting chooses which; **Open the table now** (or Enter) opens it without waiting.
4. The chosen game comes up as a **minigame card**: everyone lined up, how to hold the phone, what to do, and a READY button on each phone. It starts when all are ready.
5. After the podium, everyone goes back to the HQ.

In a spread-out lobby, the others open the address shown in the lobby on their own computers. Each of those screens shows its own code; the phone that scans it belongs to that screen, and the screen shows the game from that player's side.

On the phone: **Centre** says "I am pointing at the middle of the screen now" (or **Level**, "the phone is flat now", in tilt games). **⋯ → Fine-tune aim** has you aim at two corner marks, after which the pointer lands where the phone points from that seat.

## The games

For a group:

- **Night Shift**: the whole room is one crew keeping a factory running to a beat. Every sixteen seconds everyone is dealt a new job: some are done looking up at the screen (flick rivets, shake the boiler, aim a bin, wind a flywheel, tilt a forklift), some looking down at the phone (tap a punch card, twist a dial, swipe parts into bins), and some in a pair where one phone knows and the other does, so they have to shout. All of it fills one meter against a target. A good shift banks its surplus for a bad one. The run always finishes, in about three minutes, and ends in one to three stars with the gap to the next spelled out, the job to watch next time, and each player's best moment on their own phone. It opens with a few bars of tapping along, which is how it learns the delay of the room's screen and speakers.
- **Spellroad**: a party of mages walks a road through four outdoor stops, drawn in 3D (three.js). Each stop is a job for everyone: drive off an ambush, walk a lantern cart over the mill bridge, wake three standing stones with the right elements, and break the boss's ward together. Spells are mixed from five elements on the phone and cast by moving it: flick to cast forward, lift the phone upright to cast on yourself, shake to get up or break out of ice. The phone also holds that player's health, gold and bag.
- **Heave Ho**: tug of war in two teams. Shake to pull; shaking on the shout counts for much more.
- **Hot Spud**: a lit bomb goes round the circle. Your phone turns red when you hold it: flick to throw it on, tilting to choose the way. Three lives.
- **Splat Wall**: everyone sprays one wall by aiming their phone. The can runs dry; shake it to refill. Most wall at the bell wins.
- **Big Catch**: ninety seconds of fishing, each in their own stretch of lake. Flick to cast, jerk on the bite, wind the phone in circles to reel.
- **Scribble Guess**: one player draws a secret word on their phone; the rest race to pick it from four.
- **Comet Cutter**, **Tilt Derby**, **Freeze Rocket**: aim and swing; tilt and ram; shake on green and freeze on red.

For one:

- **Playground**: twenty-two small toys, each built round one thing a phone can sense (pointing, tilt, steering, twisting, balance, holding a pose, face up or down, shake, flick, swing direction, chop, cast and reel, stillness, rhythm, jumping, touch, slingshot, microphone, camera colour, compass, vibration, a private second screen). The phone's live readings are across the top of the screen, with a graph and the level that counts.

## The HQ

The lobby is a place: a cut-away building on a street, drawn in 3D and seen from above with a tilt (after PlateUp's headquarters). Everyone walks about in it with a stick on their phone, and one **USE** button does whatever is nearest. There are wave, dance and cheer buttons too.

- **Locker room**: a locker each, where you start. The phone shows your character in 3D, which you can spin; the big screen shows the locker open and you changing. Slots: skin, eyes, mouth, brows, hair, headwear, eyewear, mask, upper body, lower body, feet, most with colours. The look is kept on the phone (localStorage and a cookie) and worn again on the next join, in any lobby. Also a mirror and a combination safe (twist to dial).
- **Lounge**: sofas, armchairs, a TV showing the games, a jukebox that starts a dance party, and the game table, whose top is a screen.
- **Training**: an aim range, a marble table (tilt), a punch bag (shake) and darts (flick). Each station's card on the phone teaches that way of playing; doing it marks the skill as learned on the phone.
- **Snack bar**: a coffee machine (hold to brew, let go in time), a fridge (shake a can, then open it), stools and a café table.
- **Garden**: a hot spring to soak in with the **capybara** (pet it and it gets an orange on its head), and flowers that grow when you water them (tip the phone). The **cat** wanders everywhere, follows people about, sleeps in its bed and can be petted.

Every game shows the players' own characters: the 3D ones in Night Shift and on the minigame card and podium, and a picture of each character wherever a 2D game used to draw its little person. Night Shift is played on a 3D factory floor: each player's character runs to their machine at every switch and acts out the job on the beat.

`public/dev/hq.html` shows the HQ with pretend players (`?n=6&plan=table`, `&focus=x,z,distance` for a close look) and `public/dev/avatars.html` a row of characters (`?n=16&seed=3&anim=walk`).

## How it sounds

All sound is made in the browser (`public/js/sound.js`): struck bars, bells, brass, drums and whooshes through a small reverb, and a band that loops under the lobby, the games and the results. `M` mutes everything; `N` mutes only the band.

`make load` checks the host keeps its frame rate with ten phones (`GPU=1 make load` uses the graphics card, which is what 3D needs to be judged by). `node scripts/look.mjs <folder>` and `node scripts/tour.mjs <folder>` save pictures of the HQ, the games and every Playground station.

The furniture, plants, street, cat and capybara are free models; see `CREDITS.md`.

## How it works

- `server/` is a small Node server: static files, QR codes, and rooms over WebSocket. It relays messages and knows nothing about games.
- The **host** screen runs the game. Phones send it their motion 60 times a second.
- Each phone first talks through the server, then opens a direct WebRTC channel to the host and moves its motion data there. The channel is unordered with no resends, since a late reading is worthless. If the direct channel cannot open, the relay carries on. The lobby shows which path each phone uses and its delay.
- Other screens receive the game's state from the host every frame over their own direct channel (every second frame through the server if that cannot open) and draw it themselves. They draw a few hundredths of a second in the past and slide between states, so uneven arrival does not show.
- The host draws each pointer slightly ahead of its last reading, along its motion, by as long as the reading took to arrive. That hides the delay and keeps pointers moving evenly (`public/js/smooth.js`).
- The phone works out where it points from its orientation sensors (`public/js/sensors.js`): pointing, tilt and shake, with a One Euro filter to steady the pointer.

`ICE_SERVERS` sets the WebRTC servers (default: Google's public STUN server, which phones on different networks need to find each other; `ICE_SERVERS='[]'` uses none, which is enough on one Wi-Fi network). `PUBLIC_URL` sets the address put in the code when the server sits behind another one.

## What a phone can and cannot know

A phone knows its **angle** well and its **place in the room** not at all: motion sensors drift too fast to track position. So "where is the phone relative to the screen" is answered by angle: Centre and Fine-tune aim tell the phone where the screen is from where you sit. Knowing the true position would take the phone's camera watching marks on the screen. That is not built.

Heading drifts slowly on phones without a compass in the mix. Tap Centre when the pointer has wandered.

## Writing a game

See [GAMES.md](GAMES.md).
