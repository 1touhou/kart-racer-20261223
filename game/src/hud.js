// Screen-space UI: HUD (lap, position, item slot, minimap, speedometer,
// live standings), countdown lights, banners, title and results screens.
import { LAPS, ITEMS, clamp, formatTime } from './config.js';
import { roundRect, drawItemIcon } from './render.js';

const INK = '#fff7e6';
const PANEL = 'rgba(18,18,32,0.78)';

function panel(ctx, x, y, w, h, r = 14, fill = PANEL) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,230,0.22)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function ordinal(n) {
  return `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`;
}

export function drawMinimap(ctx, race, x, y, w, h) {
  const { track } = race;
  const b = track.bounds;
  const pad = 130;
  const sx = w / (b.maxX - b.minX + pad * 2);
  const sy = h / (b.maxY - b.minY + pad * 2);
  const s = Math.min(sx, sy);
  const ox = x + (w - (b.maxX - b.minX) * s) / 2;
  const oy = y + (h - (b.maxY - b.minY) * s) / 2;
  const px = (wx) => ox + (wx - b.minX) * s;
  const py = (wy) => oy + (wy - b.minY) * s;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, 16);
  // Shortcut first, then the circuit ribbon.
  const sc = track.shortcut;
  ctx.beginPath();
  ctx.moveTo(px(sc.from.x), py(sc.from.y));
  ctx.quadraticCurveTo(px(sc.ctrl.x), py(sc.ctrl.y), px(sc.to.x), py(sc.to.y));
  ctx.strokeStyle = 'rgba(255,183,3,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  track.samples.forEach((sm, i) => {
    if (i === 0) ctx.moveTo(px(sm.x), py(sm.y)); else ctx.lineTo(px(sm.x), py(sm.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,247,230,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#4a4a55';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start line tick.
  const start = track.samples[0];
  ctx.fillStyle = '#ffb703';
  ctx.beginPath(); ctx.arc(px(start.x), py(start.y), 4, 0, Math.PI * 2); ctx.fill();
  for (const kart of race.karts) {
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawSpeedometer(ctx, race, x, y, r) {
  const speed = Math.abs(race.player.forwardSpeed);
  const kmh = Math.round(speed * 0.32);
  const frac = clamp(speed / 620, 0, 1);
  panel(ctx, x - r - 12, y - r - 12, (r + 12) * 2, (r + 12) * 2, 18);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.78, Math.PI * 2.22);
  ctx.strokeStyle = 'rgba(255,247,230,0.22)';
  ctx.lineWidth = 10;
  ctx.stroke();
  const grad = ctx.createLinearGradient(-r, 0, r, 0);
  grad.addColorStop(0, '#3fae6a');
  grad.addColorStop(0.6, '#ffb703');
  grad.addColorStop(1, '#e2543e');
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac));
  ctx.strokeStyle = grad;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), 0, 8);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,230,0.75)';
  ctx.fillText('km/h', 0, 28);
  if (race.player.boostT > 0) {
    ctx.fillStyle = '#ffb703';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText('BOOST!', 0, 48);
  }
  ctx.restore();
}

export function drawHud(ctx, race, view, time, opts = {}) {
  const p = race.player;
  // Lap + race clock, top-left.
  panel(ctx, 18, 16, 196, 76);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 34, 52);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,230,0.85)';
  ctx.fillText(`⏱ ${formatTime(race.time)}`, 34, 78);
  if (p.bestLap < Infinity) {
    ctx.fillText(`best ${formatTime(p.bestLap)}`, 122, 78);
  }

  // Big position, top-centre.
  const posText = ordinal(p.place);
  ctx.font = '900 54px system-ui, sans-serif';
  const pw = ctx.measureText(posText).width + 44;
  panel(ctx, view.w / 2 - pw / 2, 14, pw, 72, 18);
  ctx.fillStyle = p.place === 1 ? '#ffb703' : INK;
  ctx.textAlign = 'center';
  ctx.fillText(posText, view.w / 2, 68);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,230,0.8)';
  ctx.fillText(`of ${race.karts.length}`, view.w / 2, 82);

  // Item slot, top-right.
  const slot = 92;
  const sx = view.w - slot - 20, sy = 16;
  panel(ctx, sx, sy, slot, slot + 26, 16);
  ctx.strokeStyle = p.item ? '#ffb703' : 'rgba(255,247,230,0.25)';
  ctx.lineWidth = p.item ? 3 : 1.6;
  roundRect(ctx, sx + 8, sy + 8, slot - 16, slot - 16, 12);
  ctx.stroke();
  if (p.item) {
    const pop = 1 + p.itemPopT * 0.55;
    drawItemIcon(ctx, p.item, sx + slot / 2, sy + slot / 2 - 4, 58 * pop);
    ctx.fillStyle = INK;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ITEMS[p.item].label, sx + slot / 2, sy + slot + 14);
  } else {
    ctx.fillStyle = 'rgba(255,247,230,0.4)';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', sx + slot / 2, sy + slot / 2 + 8);
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('grab a crate', sx + slot / 2, sy + slot + 14);
  }
  if (p.shield) {
    ctx.fillStyle = '#9be7ff';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText('🫧 shield up', sx + slot / 2, sy + slot + 44);
  }

  // Live standings, left under the lap panel.
  const rows = race.standings;
  panel(ctx, 18, 104, 172, rows.length * 24 + 16);
  ctx.textAlign = 'left';
  rows.forEach((kart, i) => {
    const y = 132 + i * 24;
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(38, y - 5, 7, 0, Math.PI * 2); ctx.fill();
    ctx.font = kart.isPlayer ? '900 16px system-ui, sans-serif' : '700 15px system-ui, sans-serif';
    ctx.fillStyle = kart.isPlayer ? '#ffb703' : 'rgba(255,247,230,0.92)';
    ctx.fillText(`${i + 1}. ${kart.racer.name}`, 52, y);
    if (kart.finished) {
      ctx.fillStyle = '#3fae6a';
      ctx.fillText('🏁', 158, y);
    }
  });

  drawMinimap(ctx, race, 26, view.h - 196, 196, 164);
  drawSpeedometer(ctx, race, view.w - 92, view.h - 92, 62);

  // Drift charge meter above the speedometer.
  if (p.drifting || p.driftTier > 0) {
    const w = 150, x = view.w - w - 26, y = view.h - 196;
    panel(ctx, x, y, w, 34, 10);
    ctx.fillStyle = 'rgba(255,247,230,0.25)';
    roundRect(ctx, x + 10, y + 12, w - 20, 10, 5); ctx.fill();
    const frac = clamp(p.driftCharge / 1.35, 0, 1);
    ctx.fillStyle = p.driftTier === 2 ? '#ff9e3d' : p.driftTier === 1 ? '#57c7ff' : '#e8e8e8';
    if (frac > 0) { roundRect(ctx, x + 10, y + 12, (w - 20) * frac, 10, 5); ctx.fill(); }
    ctx.fillStyle = INK;
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DRIFT — release Shift to boost', x + w / 2, y + 10);
  }

  if (p.wrongWayT > 0.35 && Math.floor(time * 3) % 2 === 0) {
    ctx.fillStyle = '#e2543e';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WRONG WAY!', view.w / 2, 150);
  }
  if (p.surface === 'grass' && race.state === 'racing' && p.speed > 60) {
    ctx.fillStyle = 'rgba(255,247,230,0.85)';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('off-road! Backspace resets you to the track', view.w / 2, view.h - 26);
  }

  // Controls reminder + mute state, bottom-centre.
  ctx.fillStyle = 'rgba(255,247,230,0.66)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`WASD / arrows drive · Space item · Shift drift · P pause · R restart · M sound ${opts.muted ? 'off' : 'on'}`,
    view.w / 2, view.h - 8);

  if (race.banner) drawBanner(ctx, race.banner, view);
  if (race.state === 'countdown') drawCountdown(ctx, race, view);
}

function drawBanner(ctx, banner, view) {
  const inT = clamp(banner.t / 0.18, 0, 1);
  const outT = clamp((banner.dur - banner.t) / 0.3, 0, 1);
  const alpha = Math.min(inT, outT);
  const scale = 0.8 + 0.2 * inT;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(view.w / 2, view.h * 0.30);
  ctx.scale(scale, scale);
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(18,18,32,0.85)';
  ctx.strokeText(banner.text, 0, 0);
  ctx.fillStyle = '#ffb703';
  ctx.fillText(banner.text, 0, 0);
  if (banner.sub) {
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(banner.sub, 0, 36);
    ctx.fillStyle = INK;
    ctx.fillText(banner.sub, 0, 36);
  }
  ctx.restore();
}

function drawCountdown(ctx, race, view) {
  const n = Math.ceil(race.countdownT);
  // Start lights.
  const cx = view.w / 2, cy = 138;
  panel(ctx, cx - 86, cy - 30, 172, 60, 16);
  for (let i = 0; i < 3; i++) {
    const lit = race.countdownT <= 3 - i;
    ctx.fillStyle = lit ? '#e2543e' : 'rgba(255,247,230,0.18)';
    ctx.beginPath(); ctx.arc(cx - 48 + i * 48, cy, 17, 0, Math.PI * 2); ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(cx - 54 + i * 48, cy - 6, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(18,18,32,0.85)';
  const label = n >= 1 && n <= 3 ? String(n) : 'READY';
  ctx.strokeText(label, cx, view.h * 0.36);
  ctx.fillStyle = INK;
  ctx.fillText(label, cx, view.h * 0.36);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeText('tap the gas right at GO for a rocket start — holding it spins your wheels', cx, view.h * 0.36 + 42);
  ctx.fillText('tap the gas right at GO for a rocket start — holding it spins your wheels', cx, view.h * 0.36 + 42);
}

export function drawTitle(ctx, view, tracks, selected, time) {
  // Sunset wash over the live circuit overview behind.
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, 'rgba(43,30,63,0.55)');
  g.addColorStop(0.55, 'rgba(43,30,63,0.18)');
  g.addColorStop(1, 'rgba(18,18,32,0.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.textAlign = 'center';
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.lineWidth = 13;
  ctx.strokeStyle = 'rgba(18,18,32,0.9)';
  ctx.strokeText('SUNSET SPROCKET GP', view.w / 2, 104);
  const titleGrad = ctx.createLinearGradient(view.w / 2 - 340, 0, view.w / 2 + 340, 0);
  titleGrad.addColorStop(0, '#ffb703');
  titleGrad.addColorStop(0.55, '#fb8500');
  titleGrad.addColorStop(1, '#e2543e');
  ctx.fillStyle = titleGrad;
  ctx.fillText('SUNSET SPROCKET GP', view.w / 2, 104);
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('8 karts · 3 laps · turbo peppers, soap slicks and one sneaky shortcut', view.w / 2, 140);

  // Track cards.
  const cardW = 400, cardH = 128, gap = 28;
  const startX = view.w / 2 - cardW - gap / 2;
  const cardY = view.h - 308;
  tracks.forEach((track, i) => {
    const x = startX + i * (cardW + gap);
    const isSel = i === selected;
    ctx.fillStyle = isSel ? 'rgba(255,183,3,0.92)' : PANEL;
    roundRect(ctx, x, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = isSel ? '#fff7e6' : 'rgba(255,247,230,0.3)';
    ctx.lineWidth = isSel ? 4 : 1.6;
    ctx.stroke();
    ctx.fillStyle = isSel ? '#3a2a12' : INK;
    ctx.textAlign = 'left';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(`${i + 1}  ${track.name}`, x + 24, cardY + 44);
    ctx.font = '600 16.5px system-ui, sans-serif';
    ctx.fillStyle = isSel ? '#5c4310' : 'rgba(255,247,230,0.85)';
    wrapText(ctx, track.tagline, x + 24, cardY + 74, cardW - 48, 22);
  });

  // Item legend.
  const items = Object.entries(ITEMS);
  const legendY = view.h - 150;
  panel(ctx, view.w / 2 - 430, legendY, 860, 62, 16);
  items.forEach(([key, item], i) => {
    const x = view.w / 2 - 430 + 26 + i * 212;
    drawItemIcon(ctx, key, x + 20, legendY + 31, 42);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(item.label, x + 48, legendY + 27);
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,247,230,0.78)';
    ctx.fillText(item.blurb, x + 48, legendY + 46);
  });

  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffb703';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', view.w / 2, view.h - 48);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,247,230,0.85)';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText('WASD / arrows drive · Space item · Shift drift-boost · 1/2 pick track · mouse hold steers too', view.w / 2, view.h - 20);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
}

export function drawResults(ctx, race, view) {
  const w = 560, rowH = 40;
  const h = 150 + race.standings.length * rowH + 56;
  const x = view.w / 2 - w / 2, y = view.h / 2 - h / 2 + 26;
  ctx.fillStyle = 'rgba(10,10,22,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  panel(ctx, x, y, w, h, 22, 'rgba(16,16,30,0.94)');
  const p = race.player;
  ctx.textAlign = 'center';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillStyle = p.place === 1 ? '#ffb703' : INK;
  ctx.fillText(p.place === 1 ? '🏆 YOU WIN!' : `🏁 ${ordinal(p.place)} PLACE`, view.w / 2, y + 62);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,230,0.88)';
  ctx.fillText(`${race.track.def.name} · your time ${formatTime(p.finishTime)} · best lap ${formatTime(p.bestLap)}`,
    view.w / 2, y + 92);
  const leader = race.standings[0];
  race.standings.forEach((kart, i) => {
    const ry = y + 122 + i * rowH;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.22)';
      roundRect(ctx, x + 16, ry - 27, w - 32, 36, 10);
      ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 52, ry - 9, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = kart.isPlayer ? '900 20px system-ui, sans-serif' : '700 19px system-ui, sans-serif';
    ctx.fillStyle = kart.isPlayer ? '#ffb703' : INK;
    ctx.fillText(`${i + 1}.  ${kart.racer.driver}`, x + 76, ry);
    ctx.textAlign = 'right';
    ctx.font = '700 18px system-ui, sans-serif';
    let right;
    if (kart.finished) right = formatTime(kart.finishTime);
    else {
      const gapSamples = Math.max(0, leader.progress - kart.progress);
      right = `+${(gapSamples * 10 / 400).toFixed(1)}s …`;
    }
    ctx.fillText(right, x + w - 36, ry);
    if (i === 0) ctx.fillText('👑', x + w - 130, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb703';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('ENTER — race again      T — title / change track', view.w / 2, y + h - 24);
}

export function drawPaused(ctx, view) {
  ctx.fillStyle = 'rgba(10,10,22,0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', view.w / 2, view.h / 2 - 16);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('P / Esc resume · R restart · T title', view.w / 2, view.h / 2 + 30);
}

export function drawVignette(ctx, view, boostFrac) {
  const g = ctx.createRadialGradient(
    view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42,
    view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(24,12,36,${0.34 + boostFrac * 0.18})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  if (boostFrac > 0.05) {
    // Speed lines at the edges while boosting.
    ctx.strokeStyle = `rgba(255,247,230,${boostFrac * 0.35})`;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const rand = Math.random;
    for (let i = 0; i < 14; i++) {
      const edge = i % 4;
      const t = rand();
      let x, y, dx, dy;
      if (edge === 0) { x = t * view.w; y = 8; dx = 0; dy = 46; }
      else if (edge === 1) { x = t * view.w; y = view.h - 8; dx = 0; dy = -46; }
      else if (edge === 2) { x = 8; y = t * view.h; dx = 46; dy = 0; }
      else { x = view.w - 8; y = t * view.h; dx = -46; dy = 0; }
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();
    }
  }
}
