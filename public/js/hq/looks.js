// What a character can look like: every slot, every option in it, and the colours.
// Plain data and pure functions, so the phone, the screens and the tests share one list.
//
// A look is a flat object: { skin, eyes, mouth, brows, hair, hairC, head, headC, eyewear,
// eyewearC, mask, maskC, upper, upperC, lower, lowerC, feet, feetC }. The phone keeps it
// (localStorage and a cookie) and sends it every time it joins.

export const SKIN = ['#ffdcc2', '#f5c6a0', '#e8b08a', '#d39a6e', '#b97a50', '#8d5a3a', '#6a4028', '#4a2c1c',
  '#ffe4a8', '#b8e0a0', '#a8d8f0', '#d8b8f0', '#ffb8c8', '#c8c8d0'];
export const HAIR = ['#2a1d16', '#4a2f1e', '#7a4a26', '#b0703a', '#e0b060', '#f0e0b0', '#d0d0d8', '#ff7a5c', '#ff5d8f', '#9a6cff', '#4da3ff', '#3ddc97'];
export const CLOTH = ['#ff5d5d', '#ff9547', '#ffc145', '#ffe08a', '#b6e04a', '#3ddc97', '#35c2c2', '#4da3ff', '#3a5bd9', '#8f6bff', '#c77dff',
  '#ff8fc7', '#f5f0e6', '#c9ced8', '#6b7280', '#2e3440', '#1b1d24', '#8a5a3a', '#c9a27a', '#556b2f'];

// Each slot: its id, a name for the phone, the key of its colour (if it has one), the palette,
// and its options. `none: true` means the option is "nothing there".
export const SLOTS = [
  { id: 'skin', name: 'Skin', icon: '🎨', palette: SKIN, colorOnly: true },
  { id: 'eyes', name: 'Eyes', icon: '👀', options: [
    { id: 'round', name: 'Round' }, { id: 'happy', name: 'Happy' }, { id: 'sleepy', name: 'Sleepy' }, { id: 'googly', name: 'Googly' },
    { id: 'beady', name: 'Beady' }, { id: 'star', name: 'Starry' }, { id: 'wink', name: 'Wink' }, { id: 'angry', name: 'Fierce' },
    { id: 'lashes', name: 'Lashes' }, { id: 'dots', name: 'Dots' }] },
  { id: 'mouth', name: 'Mouth', icon: '👄', options: [
    { id: 'smile', name: 'Smile' }, { id: 'grin', name: 'Grin' }, { id: 'open', name: 'Open' }, { id: 'flat', name: 'Flat' },
    { id: 'cat', name: 'Cat' }, { id: 'tongue', name: 'Tongue' }, { id: 'teeth', name: 'Buck teeth' }, { id: 'o', name: 'Oh!' }, { id: 'smirk', name: 'Smirk' }] },
  { id: 'brows', name: 'Brows', icon: '〰️', options: [
    { id: 'none', name: 'None', none: true }, { id: 'soft', name: 'Soft' }, { id: 'thick', name: 'Thick' }, { id: 'angry', name: 'Angry' }, { id: 'worried', name: 'Worried' }, { id: 'raised', name: 'Raised' }] },
  { id: 'hair', name: 'Hair', icon: '💇', color: 'hairC', palette: HAIR, options: [
    { id: 'none', name: 'Bald', none: true }, { id: 'tuft', name: 'Tuft' }, { id: 'bob', name: 'Bob' }, { id: 'spiky', name: 'Spiky' },
    { id: 'bun', name: 'Bun' }, { id: 'curly', name: 'Curly' }, { id: 'mohawk', name: 'Mohawk' }, { id: 'long', name: 'Long' },
    { id: 'pigtails', name: 'Pigtails' }, { id: 'swoop', name: 'Swoop' }] },
  { id: 'head', name: 'Headwear', icon: '🧢', color: 'headC', palette: CLOTH, options: [
    { id: 'none', name: 'Nothing', none: true }, { id: 'beanie', name: 'Beanie' }, { id: 'cap', name: 'Cap' }, { id: 'backcap', name: 'Backwards cap' },
    { id: 'hardhat', name: 'Hard hat' }, { id: 'chef', name: 'Chef hat' }, { id: 'crown', name: 'Crown' }, { id: 'wizard', name: 'Wizard' },
    { id: 'cowboy', name: 'Cowboy' }, { id: 'bucket', name: 'Bucket hat' }, { id: 'headphones', name: 'Headphones' }, { id: 'party', name: 'Party hat' },
    { id: 'propeller', name: 'Propeller' }, { id: 'frog', name: 'Frog hat' }, { id: 'viking', name: 'Viking' }, { id: 'tophat', name: 'Top hat' },
    { id: 'bunny', name: 'Bunny ears' }, { id: 'catears', name: 'Cat ears' }, { id: 'beret', name: 'Beret' }, { id: 'halo', name: 'Halo' },
    { id: 'flower', name: 'Flower' }, { id: 'sprout', name: 'Sprout' }] },
  { id: 'eyewear', name: 'Eyewear', icon: '👓', color: 'eyewearC', palette: CLOTH, options: [
    { id: 'none', name: 'Nothing', none: true }, { id: 'round', name: 'Round glasses' }, { id: 'square', name: 'Square glasses' }, { id: 'sun', name: 'Sunglasses' },
    { id: 'shades', name: 'Visor shades' }, { id: 'goggles', name: 'Goggles' }, { id: 'monocle', name: 'Monocle' }, { id: 'heart', name: 'Heart glasses' },
    { id: 'star', name: 'Star glasses' }, { id: '3d', name: '3D glasses' }, { id: 'patch', name: 'Eye patch' }] },
  { id: 'mask', name: 'Mask', icon: '😷', color: 'maskC', palette: CLOTH, options: [
    { id: 'none', name: 'Nothing', none: true }, { id: 'surgical', name: 'Face mask' }, { id: 'bandana', name: 'Bandana' }, { id: 'gas', name: 'Respirator' },
    { id: 'moustache', name: 'Moustache' }, { id: 'beard', name: 'Beard' }, { id: 'clown', name: 'Clown nose' }, { id: 'ninja', name: 'Ninja wrap' },
    { id: 'snorkel', name: 'Snorkel' }, { id: 'blush', name: 'Blush' }] },
  { id: 'upper', name: 'Upper body', icon: '👕', color: 'upperC', palette: CLOTH, options: [
    { id: 'tee', name: 'T-shirt' }, { id: 'hoodie', name: 'Hoodie' }, { id: 'jacket', name: 'Jacket' }, { id: 'overalls', name: 'Overalls' },
    { id: 'apron', name: 'Apron' }, { id: 'hivis', name: 'Hi-vis vest' }, { id: 'sweater', name: 'Striped jumper' }, { id: 'tank', name: 'Tank top' },
    { id: 'suit', name: 'Suit & tie' }, { id: 'labcoat', name: 'Lab coat' }, { id: 'puffer', name: 'Puffer' }, { id: 'scarf', name: 'Scarf & tee' },
    { id: 'none', name: 'Nothing', none: true }] },
  { id: 'lower', name: 'Lower body', icon: '👖', color: 'lowerC', palette: CLOTH, options: [
    { id: 'trousers', name: 'Trousers' }, { id: 'jeans', name: 'Jeans' }, { id: 'shorts', name: 'Shorts' }, { id: 'skirt', name: 'Skirt' },
    { id: 'cargo', name: 'Cargo' }, { id: 'joggers', name: 'Joggers' }, { id: 'kilt', name: 'Kilt' }, { id: 'none', name: 'Nothing', none: true }] },
  { id: 'feet', name: 'Feet', icon: '👟', color: 'feetC', palette: CLOTH, options: [
    { id: 'sneakers', name: 'Sneakers' }, { id: 'boots', name: 'Boots' }, { id: 'workboots', name: 'Work boots' }, { id: 'hightops', name: 'High-tops' },
    { id: 'slippers', name: 'Slippers' }, { id: 'flippers', name: 'Flippers' }, { id: 'skates', name: 'Roller skates' }, { id: 'sandals', name: 'Sandals' },
    { id: 'none', name: 'Bare feet', none: true }] },
];
export const slotById = (id) => SLOTS.find((s) => s.id === id);

const pick = (list, r) => list[Math.floor(r() * list.length) % list.length];

// A starting look for the player in seat `idx` wearing `color`: different enough between seats
// that a room of new players is not a row of twins.
export function defaultLook(idx = 0, color = CLOTH[7]) {
  const k = Math.abs(idx | 0);
  return sanitize({
    skin: SKIN[[1, 3, 0, 5, 2, 4, 6, 1][k % 8]],
    eyes: ['round', 'happy', 'dots', 'beady', 'sleepy', 'round', 'lashes', 'googly'][k % 8],
    mouth: ['smile', 'grin', 'cat', 'smile', 'open', 'smirk', 'smile', 'tongue'][k % 8],
    brows: ['soft', 'none', 'thick', 'soft', 'raised', 'soft', 'none', 'worried'][k % 8],
    hair: ['tuft', 'bob', 'spiky', 'curly', 'bun', 'swoop', 'pigtails', 'mohawk'][k % 8], hairC: HAIR[[1, 0, 4, 2, 7, 3, 0, 8][k % 8]],
    head: ['beanie', 'none', 'cap', 'none', 'headphones', 'bucket', 'none', 'backcap'][k % 8], headC: CLOTH[[16, 0, 8, 0, 15, 4, 0, 1][k % 8]],
    eyewear: ['none', 'round', 'none', 'none', 'none', 'sun', 'none', 'none'][k % 8], eyewearC: '#1b1d24',
    mask: 'none', maskC: CLOTH[12],
    upper: ['hoodie', 'tee', 'jacket', 'overalls', 'sweater', 'tee', 'puffer', 'hivis'][k % 8], upperC: color,
    lower: ['trousers', 'jeans', 'shorts', 'cargo', 'skirt', 'joggers', 'jeans', 'trousers'][k % 8], lowerC: CLOTH[[15, 8, 16, 18, 15, 13, 9, 16][k % 8]],
    feet: ['sneakers', 'hightops', 'boots', 'workboots', 'sneakers', 'slippers', 'sneakers', 'workboots'][k % 8], feetC: CLOTH[[12, 0, 17, 18, 7, 11, 12, 16][k % 8]],
  });
}

// Something random, for a "surprise me" button and for test players.
export function randomLook(r = Math.random) {
  const out = {};
  for (const s of SLOTS) {
    if (s.colorOnly) { out[s.id] = pick(s.palette, r); continue; }
    // Lean towards wearing something: "nothing" only comes up a fair share for accessories.
    const opts = ['eyewear', 'mask'].includes(s.id) && r() < 0.6 ? [s.options[0]] : s.options.filter((o) => !o.none || r() < 0.25);
    out[s.id] = pick(opts.length ? opts : s.options, r).id;
    if (s.color) out[s.color] = pick(s.palette, r);
  }
  return sanitize(out);
}

const HEX = /^#[0-9a-f]{6}$/i;
// Whatever arrives (an old phone, a hand-edited cookie, nothing at all) becomes a valid look.
export function sanitize(look, fallback) {
  const base = fallback || null, out = {};
  const src = look && typeof look === 'object' ? look : {};
  for (const s of SLOTS) {
    if (s.colorOnly) { out[s.id] = HEX.test(src[s.id]) ? src[s.id].toLowerCase() : base?.[s.id] || s.palette[1]; continue; }
    out[s.id] = s.options.some((o) => o.id === src[s.id]) ? src[s.id] : base?.[s.id] || s.options[0].id;
    if (s.color) out[s.color] = HEX.test(src[s.color]) ? src[s.color].toLowerCase() : base?.[s.color] || s.palette[0];
  }
  return out;
}

// A short form for the cookie: slot values joined in a fixed order.
const KEYS = SLOTS.flatMap((s) => (s.colorOnly ? [s.id] : s.color ? [s.id, s.color] : [s.id]));
export const encode = (look) => KEYS.map((k) => String(look[k] || '').replace('#', '')).join('.');
export function decode(str) {
  if (typeof str !== 'string' || !str) return null;
  const parts = str.split('.');
  if (parts.length !== KEYS.length) return null;
  const o = {};
  KEYS.forEach((k, i) => { o[k] = /C$|^skin$/.test(k) ? `#${parts[i]}` : parts[i]; });
  return sanitize(o);
}

// How many different characters the wardrobe can make (for the phone to brag about).
export function combinations() {
  let n = 1;
  for (const s of SLOTS) n *= s.colorOnly ? s.palette.length : s.options.length * (s.color ? s.palette.length : 1);
  return n;
}
