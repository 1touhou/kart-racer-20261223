// Canvas rendering: the circuit (asphalt, kerbs, gravel cut, scenery),
// karts with drivers, item boxes, slicks, comets and particles.
import { ROAD_HALF, SAMPLES, mulberry32, clamp } from './config.js';

const patchCache = new WeakMap();

function groundPatches(track) {
  if (patchCache.has(track)) return patchCache.get(track);
  const rand = mulberry32(track.def.id === 'orchard' ? 4242 : 9797);
  const { minX, minY, maxX, maxY } = track.bounds;
  const patches = [];
  for (let i = 0; i < 130; i++) {
    patches.push({
      x: minX - 500 + rand() * (maxX - minX + 1000),
      y: minY - 500 + rand() * (maxY - minY + 1000),
      rx: 90 + rand() * 260, ry: 50 + rand() * 150,
      rot: rand() * Math.PI, alt: rand() < 0.5,
    });
  }
  // Mowing stripes across the whole grounds.
  const stripes = [];
  for (let x = minX - 700; x < maxX + 700; x += 170) stripes.push(x);
  const data = { patches, stripes };
  patchCache.set(track, data);
  return data;
}

function centrelinePath(ctx, track, step = 2) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += step) {
    const s = track.samples[i % SAMPLES];
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
}

function drawRoad(ctx, track) {
  const pal = track.palette;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Shoulder, then kerbs, then asphalt.
  centrelinePath(ctx, track);
  ctx.strokeStyle = pal.shoulder;
  ctx.lineWidth = (ROAD_HALF + 17) * 2;
  ctx.stroke();
  for (const side of [-1, 1]) {
    for (let i = 0; i < SAMPLES; i += 6) {
      const a = track.offsetPoint(i, side * (ROAD_HALF + 4));
      const b = track.offsetPoint(i + 6, side * (ROAD_HALF + 4));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = (i / 6) % 2 === 0 ? pal.kerbA : pal.kerbB;
      ctx.lineWidth = 17;
      ctx.stroke();
    }
  }
  centrelinePath(ctx, track);
  ctx.strokeStyle = pal.road;
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  // Worn racing line sheen.
  centrelinePath(ctx, track, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = ROAD_HALF * 1.25;
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 3) {
      const p = track.offsetPoint(i % SAMPLES, side * (ROAD_HALF - 7));
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(247,243,232,0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Centre dashes.
  ctx.save();
  ctx.setLineDash([26, 34]);
  centrelinePath(ctx, track, 3);
  ctx.strokeStyle = 'rgba(247,243,232,0.5)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
  // Direction chevrons painted on the asphalt.
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  for (let i = 40; i < SAMPLES; i += 90) {
    const p = track.sampleAt(i);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.beginPath();
    ctx.moveTo(26, 0); ctx.lineTo(-14, -30); ctx.lineTo(-2, 0); ctx.lineTo(-14, 30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Gravel shortcut.
  const sc = track.shortcut;
  ctx.beginPath();
  ctx.moveTo(sc.from.x, sc.from.y);
  ctx.quadraticCurveTo(sc.ctrl.x, sc.ctrl.y, sc.to.x, sc.to.y);
  ctx.strokeStyle = pal.gravel;
  ctx.lineWidth = sc.half * 2;
  ctx.stroke();
  ctx.save();
  ctx.setLineDash([14, 18]);
  ctx.strokeStyle = 'rgba(90,64,32,0.55)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
  // Shortcut sign.
  const sign = track.offsetPoint(track.def.shortcut.from * SAMPLES - 14, ROAD_HALF + 46);
  ctx.save();
  ctx.translate(sign.x, sign.y);
  ctx.rotate(sign.angle);
  ctx.fillStyle = '#6b4632';
  ctx.fillRect(-3, 0, 6, 30);
  ctx.fillStyle = '#ffb703';
  roundRect(ctx, -52, -34, 104, 36, 7);
  ctx.fill();
  ctx.fillStyle = '#3a2a12';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHORTCUT →', 0, -16);
  ctx.restore();
  drawStartLine(ctx, track);
  drawBoostPads(ctx, track);
}

function drawStartLine(ctx, track) {
  const p = track.sampleAt(0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const rows = 3, cols = 10;
  const w = (ROAD_HALF * 2) / cols, h = 13;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#15151c' : '#f7f3e8';
      ctx.fillRect(-h * rows / 2 + r * h, -ROAD_HALF + c * w, h, w);
    }
  }
  ctx.restore();
  // Start gantry: two posts and a banner across the track.
  const left = track.offsetPoint(0, ROAD_HALF + 26);
  const right = track.offsetPoint(0, -(ROAD_HALF + 26));
  ctx.strokeStyle = '#2b2d42';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.stroke();
  const mid = track.sampleAt(0);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(mid.angle + Math.PI / 2);
  ctx.fillStyle = '#e2543e';
  roundRect(ctx, -124, -21, 248, 42, 9);
  ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNSET SPROCKET GP', 0, 1);
  ctx.restore();
  for (const post of [left, right]) {
    ctx.fillStyle = '#2b2d42';
    ctx.beginPath(); ctx.arc(post.x, post.y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(post.x, post.y, 5.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBoostPads(ctx, track) {
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? '#ffb703' : '#fb8500';
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      const x = -34 + i * 30;
      ctx.moveTo(x + 24, 0); ctx.lineTo(x - 8, -42); ctx.lineTo(x + 2, 0); ctx.lineTo(x - 8, 42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSceneryItem(ctx, item, pal, time) {
  ctx.save();
  ctx.translate(item.x, item.y);
  if (item.kind === 'pond') {
    ctx.fillStyle = pal.water;
    ctx.beginPath();
    ctx.ellipse(0, 0, item.r, item.r * 0.62, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const y = -item.r * 0.35 + i * item.r * 0.22;
      const wob = Math.sin(time * 1.4 + i * 2) * 8;
      ctx.beginPath();
      ctx.moveTo(-item.r * 0.5 + wob, y);
      ctx.quadraticCurveTo(0, y - 9, item.r * 0.5 + wob, y);
      ctx.stroke();
    }
  } else if (item.kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(10, 12, item.r * 1.05, item.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.trunk;
    ctx.beginPath(); ctx.arc(0, 4, item.r * 0.22, 0, Math.PI * 2); ctx.fill();
    const rand = mulberry32(Math.floor(item.seed * 977));
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * item.r * 0.55;
      ctx.fillStyle = i % 2 ? pal.tree : pal.treeTop;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d - 4, item.r * (0.5 + rand() * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.arc(-item.r * 0.3, -item.r * 0.42, item.r * 0.42, 0, Math.PI * 2); ctx.fill();
    // Orchard fruit dots.
    ctx.fillStyle = '#ff8fa3';
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2, d = rand() * item.r * 0.8;
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (item.kind === 'bush') {
    ctx.fillStyle = pal.tree;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc((i - 1.5) * item.r * 0.4, (i % 2) * 6 - 3, item.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.treeTop;
    ctx.beginPath(); ctx.arc(-4, -7, item.r * 0.42, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'flowers') {
    const cols = ['#ff8fa3', '#ffe66d', '#ffffff', '#c77dff'];
    const rand = mulberry32(Math.floor(item.seed * 613));
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
      ctx.beginPath();
      ctx.arc((rand() - 0.5) * item.r * 2.4, (rand() - 0.5) * item.r * 1.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item.kind === 'hay') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(6, 8, item.r, item.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9c46a';
    ctx.beginPath(); ctx.arc(0, 0, item.r * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 3;
    for (const rr of [0.55, 0.32]) {
      ctx.beginPath(); ctx.arc(0, 0, item.r * rr, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (item.kind === 'tent') {
    ctx.rotate(item.angle || 0);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(8, 10, 52, 34, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f7f3e8' : '#e2543e';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 48, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'banner') {
    ctx.rotate(item.angle || 0);
    ctx.strokeStyle = '#4a3628';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-44, 16); ctx.lineTo(-44, -26); ctx.moveTo(44, 16); ctx.lineTo(44, -26); ctx.stroke();
    const wave = Math.sin(time * 3 + item.seed) * 3;
    ctx.fillStyle = '#3e7fe2';
    ctx.beginPath();
    ctx.moveTo(-44, -26);
    ctx.quadraticCurveTo(0, -32 + wave, 44, -26);
    ctx.lineTo(44, -2);
    ctx.quadraticCurveTo(0, -8 + wave, -44, -2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPROCKET GP', 0, -9);
  } else if (item.kind === 'grandstand') {
    ctx.rotate(item.angle || 0);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    roundRect(ctx, -104, -44, 224, 104, 10); ctx.fill();
    for (let row = 0; row < 5; row++) {
      ctx.fillStyle = row % 2 ? '#d8dee9' : '#b8c4d6';
      roundRect(ctx, -112, -56 + row * 19, 224, 17, 4); ctx.fill();
      const rand = mulberry32(row * 31 + 7);
      const cols = ['#e2543e', '#ffb703', '#3e7fe2', '#3fae6a', '#9b5de5', '#ffffff'];
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
        ctx.beginPath();
        ctx.arc(-104 + rand() * 208, -48 + row * 19 + rand() * 6, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#e2543e';
    roundRect(ctx, -118, -78, 236, 24, 8); ctx.fill();
    ctx.fillStyle = '#fff7e6';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ SPROCKET GRANDSTAND ★', 0, -61);
  }
  ctx.restore();
}

export function drawItemIcon(ctx, item, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 40;
  ctx.scale(s, s);
  if (item === 'pepper') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(15, -6, 9, 10);
    ctx.quadraticCurveTo(4, 20, -4, 19);
    ctx.quadraticCurveTo(-13, 8, -9, -7);
    ctx.quadraticCurveTo(-5, -15, 0, -14);
    ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(-2, 4, 4.5, 9, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(3, -22, 10, -21); ctx.stroke();
  } else if (item === 'bubble') {
    const g = ctx.createRadialGradient(-6, -7, 2, 0, 0, 19);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(155,231,255,0.55)');
    g.addColorStop(1, 'rgba(62,127,226,0.65)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(-7, -8, 5, 3, -0.7, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'soap') {
    ctx.fillStyle = '#a8dadc';
    roundRect(ctx, -17, -11, 34, 22, 9); ctx.fill();
    ctx.fillStyle = '#f1faee';
    roundRect(ctx, -13, -8, 26, 7, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const [bx, by, br] of [[-10, -15, 5], [2, -18, 6.5], [13, -14, 4.5]]) {
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    }
  } else if (item === 'comet') {
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(-18, -9); ctx.lineTo(-9, 0); ctx.lineTo(-18, 9);
    ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(8, -3, 1, 8, 0, 13);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#ffd166');
    g.addColorStop(1, '#fb8500');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(8, 0, 12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawKart(ctx, kart, time, isPlayerKart) {
  const { body, trim, helmet } = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(5, 8, 27, 19, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);
  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#1b1b22';
    roundRect(ctx, -9, -5.5, 18, 11, 4); ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.6;
    const a = kart.wheelSpin % (Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -4, Math.sin(a) * -4);
    ctx.lineTo(Math.cos(a) * 4, Math.sin(a) * 4);
    ctx.stroke();
    ctx.restore();
  };
  wheel(16, -17, kart.steerVis * 0.45);
  wheel(16, 17, kart.steerVis * 0.45);
  wheel(-16, -18, 0);
  wheel(-16, 18, 0);
  // Rear spoiler.
  ctx.fillStyle = trim;
  roundRect(ctx, -27, -19, 9, 38, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -26, -19, 3, 38, 2); ctx.fill();
  // Body: tapered nose, wide side pods.
  const grad = ctx.createLinearGradient(-24, 0, 28, 0);
  grad.addColorStop(0, trim);
  grad.addColorStop(0.35, body);
  grad.addColorStop(1, body);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(29, 0);
  ctx.quadraticCurveTo(27, -11, 14, -13);
  ctx.lineTo(-6, -17);
  ctx.quadraticCurveTo(-22, -18, -23, -9);
  ctx.lineTo(-23, 9);
  ctx.quadraticCurveTo(-22, 18, -6, 17);
  ctx.lineTo(14, 13);
  ctx.quadraticCurveTo(27, 11, 29, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose stripe + number roundel.
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(28, 0); ctx.lineTo(10, -5.5); ctx.lineTo(10, 5.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(17, 0, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22222e';
  ctx.font = '900 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.place), 17, 0.5);
  // Cockpit, seat and driver.
  ctx.fillStyle = '#22222e';
  ctx.beginPath(); ctx.ellipse(-4, 0, 13, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.ellipse(-9, 0, 8, 8.5, 0, 0, Math.PI * 2); ctx.fill(); // suit
  // Arms to the wheel.
  ctx.strokeStyle = trim;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(4, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, 7); ctx.lineTo(4, 6); ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#111118';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(6, 0, 6, 0, Math.PI * 2); ctx.stroke();
  // Helmet with stripe and visor.
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(-7, 0, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(-7, 0, 8.6, 3.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22304a';
  ctx.beginPath(); ctx.ellipse(-1.5, 0, 3.4, 5.6, 0, 0, Math.PI * 2); ctx.fill();
  // Exhausts.
  ctx.fillStyle = '#9aa3b2';
  roundRect(ctx, -27, -9, 6, 4.5, 2); ctx.fill();
  roundRect(ctx, -27, 4.5, 6, 4.5, 2); ctx.fill();
  ctx.restore();

  // Shield bubble + held-item pip + player marker (screen-aligned).
  if (kart.shield) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const pulse = 1 + Math.sin(time * 5) * 0.04;
    const g = ctx.createRadialGradient(-10, -12, 4, 0, 0, 38 * pulse);
    g.addColorStop(0, 'rgba(255,255,255,0.30)');
    g.addColorStop(0.7, 'rgba(155,231,255,0.16)');
    g.addColorStop(1, 'rgba(62,127,226,0.38)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 38 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(190,240,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }
  if (kart.item && !isPlayerKart) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,20,32,0.72)';
    ctx.beginPath(); ctx.arc(kart.x, kart.y - 40, 13, 0, Math.PI * 2); ctx.fill();
    drawItemIcon(ctx, kart.item, kart.x, kart.y - 40, 21);
    ctx.restore();
  }
  if (isPlayerKart) {
    const bob = Math.sin(time * 4.2) * 4;
    ctx.save();
    ctx.translate(kart.x, kart.y - 52 + bob);
    ctx.fillStyle = '#ffb703';
    ctx.strokeStyle = '#7c4a03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 12); ctx.lineTo(-11, -4); ctx.lineTo(-4, -4); ctx.lineTo(-4, -13);
    ctx.lineTo(4, -13); ctx.lineTo(4, -4); ctx.lineTo(11, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (kart.spinT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 34);
    ctx.fillStyle = '#ffe66d';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * (Math.PI * 2 / 3);
      ctx.fillText('★', Math.cos(a) * 17, Math.sin(a) * 7);
    }
    ctx.restore();
  }
}

export function drawWorld(ctx, race, camera, view, time) {
  const { track } = race;
  const pal = track.palette;
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Visible world rect, for culling scenery.
  const halfW = view.w / camera.zoom / 2 + 220;
  const halfH = view.h / camera.zoom / 2 + 220;
  const vis = {
    minX: camera.x - halfW, maxX: camera.x + halfW,
    minY: camera.y - halfH, maxY: camera.y + halfH,
  };
  const { patches, stripes } = groundPatches(track);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (const x of stripes) {
    if (x + 85 < vis.minX || x > vis.maxX) continue;
    ctx.fillRect(x, vis.minY, 85, vis.maxY - vis.minY);
  }
  for (const p of patches) {
    if (p.x + p.rx < vis.minX || p.x - p.rx > vis.maxX || p.y + p.ry < vis.minY || p.y - p.ry > vis.maxY) continue;
    ctx.fillStyle = p.alt ? pal.groundAlt : pal.patch;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Pond under everything else, then the road over the grounds.
  for (const item of track.scenery) {
    if (item.kind === 'pond') drawSceneryItem(ctx, item, pal, time);
  }
  drawRoad(ctx, track);

  // Skid marks.
  ctx.strokeStyle = 'rgba(20,20,26,0.4)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const s of race.skids) {
    if (s.x < vis.minX || s.x > vis.maxX || s.y < vis.minY || s.y > vis.maxY) continue;
    ctx.globalAlpha = clamp(0.5 - s.age * 0.06, 0, 0.5);
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 7, s.y - Math.sin(s.angle) * 7);
    ctx.lineTo(s.x + Math.cos(s.angle) * 7, s.y + Math.sin(s.angle) * 7);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Soap slicks: iridescent blobs.
  for (const slick of race.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    const fade = clamp(slick.life - slick.age, 0, 1);
    ctx.globalAlpha = 0.85 * fade;
    const g = ctx.createRadialGradient(-5, -5, 2, 0, 0, 24);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(168,218,220,0.8)');
    g.addColorStop(1, 'rgba(199,125,255,0.55)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 17, slick.age, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [bx, by] of [[-9, -6], [4, -9], [11, 3]]) {
      ctx.beginPath(); ctx.arc(bx, by, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Item boxes: spinning gift crates with a star.
  for (const box of race.boxes) {
    if (!box.active) continue;
    if (box.x < vis.minX || box.x > vis.maxX || box.y < vis.minY || box.y > vis.maxY) continue;
    const bob = Math.sin(time * 3.2 + box.spin) * 3.5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(3, 16 - bob, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(box.spin) * 0.35);
    const g = ctx.createLinearGradient(-16, -16, 16, 16);
    g.addColorStop(0, '#ffe66d');
    g.addColorStop(0.55, '#ffb703');
    g.addColorStop(1, '#fb8500');
    ctx.fillStyle = g;
    roundRect(ctx, -17, -17, 34, 34, 7);
    ctx.fill();
    ctx.strokeStyle = '#7c4a03';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#e2543e';
    ctx.fillRect(-17, -4, 34, 8);
    ctx.fillRect(-4, -17, 8, 34);
    ctx.fillStyle = '#fff7e6';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }

  // Scenery above the road edges, sorted so nearer things overlap.
  const scenery = track.scenery
    .filter((i) => i.kind !== 'pond' && i.x > vis.minX - 160 && i.x < vis.maxX + 160 && i.y > vis.minY - 160 && i.y < vis.maxY + 160)
    .sort((a, b) => a.y - b.y);
  for (const item of scenery) drawSceneryItem(ctx, item, pal, time);

  // Comets.
  for (const comet of race.comets) {
    ctx.save();
    ctx.translate(comet.x, comet.y);
    ctx.rotate(comet.angle);
    ctx.fillStyle = 'rgba(255,143,163,0.75)';
    ctx.beginPath();
    ctx.moveTo(6, 0); ctx.lineTo(-34, -10); ctx.lineTo(-22, 0); ctx.lineTo(-34, 10);
    ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(2, -3, 1, 0, 0, 15);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#ffd166');
    g.addColorStop(1, '#fb8500');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Particles under karts, then karts sorted by y.
  for (const p of race.particles) {
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const karts = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of karts) drawKart(ctx, kart, time, kart.isPlayer);

  // Name tags for rivals (small, readable at a glance).
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const kart of race.karts) {
    if (kart.isPlayer) continue;
    const label = kart.racer.name;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(18,18,30,0.62)';
    roundRect(ctx, kart.x - w / 2, kart.y - 58, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, kart.x, kart.y - 45.5);
  }
  ctx.restore();
}
