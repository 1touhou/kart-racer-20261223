// Track geometry: a closed Catmull-Rom centreline, surface queries,
// the gravel shortcut, boost pads, item rows and scenery placement.
import { SAMPLES, ROAD_HALF, mulberry32, clamp } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(def) {
    this.def = def;
    this.palette = def.palette;
    const pts = def.points;
    const n = pts.length;
    this.samples = [];
    for (let i = 0; i < SAMPLES; i++) {
      const f = (i / SAMPLES) * n;
      const seg = Math.floor(f) % n;
      const t = f - Math.floor(f);
      const [x, y] = catmullRom(
        pts[(seg - 1 + n) % n], pts[seg], pts[(seg + 1) % n], pts[(seg + 2) % n], t);
      this.samples.push({ x, y, angle: 0, curve: 0 });
    }
    for (let i = 0; i < SAMPLES; i++) {
      const a = this.samples[(i - 2 + SAMPLES) % SAMPLES];
      const b = this.samples[(i + 2) % SAMPLES];
      this.samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    for (let i = 0; i < SAMPLES; i++) {
      const a = this.samples[i].angle;
      const b = this.samples[(i + 26) % SAMPLES].angle;
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.samples[i].curve = d; // signed bend over the next stretch
    }
    // Bounds for the minimap and scenery scatter.
    this.bounds = { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
    for (const s of this.samples) {
      this.bounds.minX = Math.min(this.bounds.minX, s.x);
      this.bounds.minY = Math.min(this.bounds.minY, s.y);
      this.bounds.maxX = Math.max(this.bounds.maxX, s.x);
      this.bounds.maxY = Math.max(this.bounds.maxY, s.y);
    }
    // Shortcut: a gently bowed gravel lane between two centreline points.
    const from = this.at(def.shortcut.from), to = this.at(def.shortcut.to);
    const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    this.shortcut = {
      from, to,
      ctrl: { x: mx - (dy / len) * len * 0.10, y: my + (dx / len) * len * 0.10 },
      half: 52,
    };
    this.boostPads = def.boostPads.map((f) => ({ ...this.at(f), frac: f }));
    this.itemRows = def.itemRows.map((f) => f);
    this.scenery = this.scatterScenery();
  }

  // Centreline point at lap fraction f (0 = start line), with heading.
  at(f) {
    const i = ((Math.round(f * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
    return { ...this.samples[i], index: i };
  }

  sampleAt(indexFloat) {
    const i = ((Math.floor(indexFloat) % SAMPLES) + SAMPLES) % SAMPLES;
    const j = (i + 1) % SAMPLES;
    const t = indexFloat - Math.floor(indexFloat);
    const a = this.samples[i], b = this.samples[j];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: a.angle, curve: a.curve };
  }

  // Point offset sideways from the centreline (positive = left of travel).
  offsetPoint(indexFloat, lateral) {
    const p = this.sampleAt(indexFloat);
    return {
      x: p.x - Math.sin(p.angle) * lateral,
      y: p.y + Math.cos(p.angle) * lateral,
      angle: p.angle,
    };
  }

  // Nearest centreline sample, searched in a window around `hint` so a kart
  // on a parallel stretch never snaps across the infield — but the window
  // reaches far enough forward to credit the shortcut when it rejoins.
  nearestIndex(x, y, hint) {
    let best = hint, bestD = Infinity;
    for (let k = -70; k <= 210; k++) {
      const i = ((hint + k) % SAMPLES + SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  distanceToShortcut(x, y) {
    const { from, ctrl, to } = this.shortcut;
    let best = Infinity;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      const px = u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x;
      const py = u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y;
      best = Math.min(best, Math.hypot(px - x, py - y));
    }
    return best;
  }

  // 'road' | 'gravel' | 'grass' under a point, given its centreline distance.
  surfaceAt(x, y, centreDist) {
    if (centreDist <= ROAD_HALF) return 'road';
    if (this.distanceToShortcut(x, y) <= this.shortcut.half) return 'gravel';
    return 'grass';
  }

  scatterScenery() {
    const rand = mulberry32(this.def.id === 'orchard' ? 1234567 : 7654321);
    const items = [];
    const { minX, minY, maxX, maxY } = this.bounds;
    for (let tries = 0; tries < 2600 && items.length < 240; tries++) {
      const x = minX - 420 + rand() * (maxX - minX + 840);
      const y = minY - 420 + rand() * (maxY - minY + 840);
      let clear = true;
      for (let i = 0; i < SAMPLES; i += 6) {
        const s = this.samples[i];
        if ((s.x - x) ** 2 + (s.y - y) ** 2 < (ROAD_HALF + 95) ** 2) { clear = false; break; }
      }
      if (!clear) continue;
      if (this.distanceToShortcut(x, y) < this.shortcut.half + 80) continue;
      const roll = rand();
      const kind = roll < 0.62 ? 'tree' : roll < 0.78 ? 'bush' : roll < 0.90 ? 'flowers' : 'hay';
      items.push({ kind, x, y, r: 16 + rand() * 26, seed: rand() * 1000, hue: rand() });
    }
    // Grandstand + tents beside the start straight, banners on the infield.
    const start = this.at(0.005);
    const side = (lat, along) => this.offsetPoint(along * SAMPLES, lat);
    const stand = side(-(ROAD_HALF + 150), 0.995);
    items.push({ kind: 'grandstand', x: stand.x, y: stand.y, angle: start.angle, r: 90, seed: 7 });
    for (const [lat, along] of [[-(ROAD_HALF + 120), 0.03], [ROAD_HALF + 130, 0.965], [ROAD_HALF + 120, 0.55]]) {
      const p = side(lat, along);
      items.push({ kind: 'tent', x: p.x, y: p.y, angle: p.angle, r: 46, seed: along * 100 });
    }
    for (const f of [0.18, 0.38, 0.58, 0.74, 0.88]) {
      const p = side(ROAD_HALF + 70, f);
      items.push({ kind: 'banner', x: p.x, y: p.y, angle: p.angle, r: 30, seed: f * 100 });
    }
    // A pond in the infield.
    items.push({
      kind: 'pond',
      x: clamp((minX + maxX) / 2 - 160, minX + 200, maxX - 200),
      y: clamp((minY + maxY) / 2 + 60, minY + 200, maxY - 200),
      r: 150, seed: 42,
    });
    return items;
  }
}
