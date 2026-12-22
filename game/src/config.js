// Sunset Sprocket GP — shared constants: racers, items, tracks and palettes.
// Everything here is original: names, colours and layouts were invented for this game.

export const LAPS = 3;
export const ROAD_HALF = 96;          // half the asphalt width, world units
export const SAMPLES = 720;           // centreline samples per lap
export const KART_RADIUS = 21;

export const RACERS = [
  { name: 'YOU',     driver: 'Pip',    body: '#ffcf3f', trim: '#e2543e', helmet: '#fff3d6' },
  { name: 'MABEL',   driver: 'Mabel',  body: '#e2543e', trim: '#7c2d12', helmet: '#ffe9e0' },
  { name: 'JUNIPER', driver: 'Juniper',body: '#3fae6a', trim: '#14532d', helmet: '#e7f7df' },
  { name: 'COBALT',  driver: 'Cobalt', body: '#3e7fe2', trim: '#172554', helmet: '#e0ecff' },
  { name: 'VIOLET',  driver: 'Violet', body: '#9b5de5', trim: '#4c1d95', helmet: '#f3e8ff' },
  { name: 'PEACH',   driver: 'Peach',  body: '#ff9e6d', trim: '#9a3412', helmet: '#fff1e6' },
  { name: 'TEAL',    driver: 'Teal',   body: '#19b8a6', trim: '#134e4a', helmet: '#e0fff8' },
  { name: 'SLATE',   driver: 'Slate',  body: '#8d99ae', trim: '#2b2d42', helmet: '#edf2f4' },
];

// The four pickups. `icon` is drawn by render.js; `blurb` shows on the title screen.
export const ITEMS = {
  pepper: { label: 'Turbo Pepper', icon: 'pepper', blurb: 'a fiery burst of speed' },
  bubble: { label: 'Bubble Shield', icon: 'bubble', blurb: 'pops to cancel one hit' },
  soap:   { label: 'Soap Slick',   icon: 'soap',   blurb: 'dropped behind you — spin city' },
  comet:  { label: 'Seeker Comet', icon: 'comet',  blurb: 'homes in on the kart ahead' },
};

// Two hand-laid circuits. Points are a closed loop, driven in order.
// `shortcut` joins two centreline fractions with a narrow gravel cut.
export const TRACKS = [
  {
    id: 'orchard',
    name: 'Sunset Orchard',
    tagline: 'Hairpins through the apple rows — mind the gravel cut.',
    points: [
      [-350, 710], [250, 650], [800, 560], [1150, 300], [1050, -50],
      [700, -180], [760, -520], [430, -820], [-80, -760], [-420, -980],
      [-900, -820], [-1150, -420], [-900, -80], [-1150, 300],
      [-1120, 600], [-900, 650],
    ],
    shortcut: { from: 0.2525, to: 0.3525 },
    boostPads: [0.14, 0.4575, 0.7675],
    itemRows: [0.0375, 0.2075, 0.4075, 0.5975, 0.8375],
    palette: {
      ground: '#5d9c4e', groundAlt: '#549145', patch: '#6cab58',
      road: '#4a4a55', roadAlt: '#51515e', shoulder: '#e8dcc3',
      kerbA: '#e2543e', kerbB: '#f7f3e8', line: '#f7f3e8',
      gravel: '#c9a86a', tree: '#2e6b34', treeTop: '#3f8a44', trunk: '#6b4632',
      accent: '#ffb703', water: '#57b6c9', sky: '#2b1e3f',
    },
  },
  {
    id: 'harbor',
    name: 'Harbor Lights',
    tagline: 'Dusk on the docks — fast sweepers, one sneaky pier cut.',
    points: [
      [-300, 640], [420, 600], [1020, 430], [1180, 40], [880, -260],
      [980, -640], [520, -900], [-60, -800], [-380, -1010], [-880, -880],
      [-1180, -480], [-920, -120], [-1180, 240], [-1120, 520], [-950, 560],
    ],
    shortcut: { from: 0.2333, to: 0.3383 },
    boostPads: [0.15, 0.3833, 0.7133],
    itemRows: [0.0533, 0.1833, 0.4333, 0.6333, 0.8533],
    palette: {
      ground: '#3d6b5e', groundAlt: '#356154', patch: '#477a68',
      road: '#3c414e', roadAlt: '#434957', shoulder: '#cfd8dc',
      kerbA: '#19b8a6', kerbB: '#f7f3e8', line: '#f7f3e8',
      gravel: '#b8a888', tree: '#1f4d3a', treeTop: '#2a6b4f', trunk: '#4a3628',
      accent: '#ffd166', water: '#1d6f8e', sky: '#101a33',
    },
  },
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

// Smallest signed angle from a to b, in (-PI, PI].
export function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Deterministic PRNG so decorations and shot staging are stable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
