// Spellroad: a party of mages walks a road through four stops, each a job to do together.
// The big screen shows the land in 3D; each phone is that mage's gamepad, spell book and bag.
import { setup, update, phone } from './spellroad/sim.js';
import { render, unmount } from './spellroad/view.js';

export default {
  id: 'spellroad',
  name: 'Spellroad',
  tagline: 'Mix elements, flick your phone to cast, and get the party down the road.',
  hold: 'pad', players: [1, 10], tags: ['co-op', 'spells', '15 min'],
  how: 'Thumb on the stick. Tap elements, then flick the phone to cast or lift it upright to ward yourself.',
  quiet: true,
  setup, update, render, unmount, phone,
};
