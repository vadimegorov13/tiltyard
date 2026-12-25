// The games on offer. To add one, write a module like the others (see GAMES.md) and list it here.
import cometCutter from './comet-cutter.js';
import tiltDerby from './tilt-derby.js';
import freezeRocket from './freeze-rocket.js';
import spellroad from './spellroad.js';
import playground from './playground.js';
import tug from './tug.js';
import spud from './spud.js';
import splat from './splat.js';
import derby from './derby.js';
import scribble from './scribble.js';
import nightshift from './nightshift.js';

export const GAMES = [nightshift, spellroad, tug, spud, splat, derby, scribble, cometCutter, tiltDerby, freezeRocket, playground];
export const gameById = (id) => GAMES.find((g) => g.id === id);
