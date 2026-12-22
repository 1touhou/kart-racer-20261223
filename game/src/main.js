// Sunset Sprocket GP — entry point: screens, camera, game loop,
// and the ?shot= staging used to take the entry's screenshots.
import { TRACKS, LAPS, SAMPLES, clamp } from './config.js';
import { Race } from './race.js';
import { Input } from './input.js';
import { SoundBoard } from './audio.js';
import { drawWorld } from './render.js';
import { drawHud, drawTitle, drawResults, drawPaused, drawVignette } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = new Input(canvas);
const sound = new SoundBoard();

let view = { w: 1280, h: 720 };
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  view = { w: window.innerWidth, h: window.innerHeight };
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let screen = 'title'; // title | race
let selectedTrack = 0;
let race = new Race(TRACKS[selectedTrack], sound);
let paused = false;
let frozen = false;
const camera = { x: 0, y: 0, zoom: 0.8 };
let elapsed = 0;

function announce(text) { status.textContent = text; }

function startRace() {
  sound.ensure();
  race = new Race(TRACKS[selectedTrack], sound, (Date.now() % 100000) + 7);
  screen = 'race';
  paused = false;
  snapCameraToPlayer(0.82);
  announce(`Race started on ${TRACKS[selectedTrack].name}. ${LAPS} laps.`);
}

function toTitle() {
  screen = 'title';
  paused = false;
  race = new Race(TRACKS[selectedTrack], sound);
  announce('Title screen. Press Enter to race.');
}

function snapCameraToPlayer(zoom) {
  camera.x = race.player.x;
  camera.y = race.player.y;
  if (zoom) camera.zoom = zoom;
}

function playerControls() {
  return {
    steer: input.steer(view.w),
    throttle: input.throttle,
    brake: input.brake,
    drift: input.drift,
    useItem: input.justPressed(' ') || itemSlotClicked(),
  };
}

function itemSlotClicked() {
  if (!input.justPressed('pointer')) return false;
  const slot = 92;
  const sx = view.w - slot - 20, sy = 16;
  return input.pointer.x >= sx && input.pointer.x <= sx + slot &&
    input.pointer.y >= sy && input.pointer.y <= sy + slot + 26;
}

function titleClick() {
  if (!input.justPressed('pointer')) return;
  const cardW = 400, cardH = 128, gap = 28;
  const startX = view.w / 2 - cardW - gap / 2;
  const cardY = view.h - 308;
  for (let i = 0; i < TRACKS.length; i++) {
    const x = startX + i * (cardW + gap);
    if (input.pointer.x >= x && input.pointer.x <= x + cardW &&
        input.pointer.y >= cardY && input.pointer.y <= cardY + cardH) {
      if (selectedTrack !== i) {
        selectedTrack = i;
        race = new Race(TRACKS[selectedTrack], sound);
        sound.ensure();
        sound.pickup();
        return;
      }
      break;
    }
  }
  startRace();
}

function update(dt) {
  elapsed += dt;
  if (input.justPressed('m')) {
    sound.ensure();
    const muted = sound.toggleMute();
    race.showBanner(muted ? 'SOUND OFF' : 'SOUND ON', '', 0.9);
  }

  if (screen === 'title') {
    if (input.justPressed('1') && selectedTrack !== 0) {
      selectedTrack = 0;
      race = new Race(TRACKS[0], sound);
    }
    if (input.justPressed('2') && selectedTrack !== 1) {
      selectedTrack = 1;
      race = new Race(TRACKS[1], sound);
    }
    if (input.justPressed('enter')) startRace();
    else titleClick();
    // Slow orbit over the circuit behind the title.
    const b = race.track.bounds;
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    camera.x = cx + Math.cos(elapsed * 0.07) * 260;
    camera.y = cy + Math.sin(elapsed * 0.07) * 170;
    camera.zoom = Math.min(view.w / (b.maxX - b.minX + 520), view.h / (b.maxY - b.minY + 520)) * 1.35;
    sound.setEngine(0, false, false);
    return;
  }

  // Race screen.
  if (input.justPressed('p', 'escape') && race.state !== 'finished') paused = !paused;
  if (input.justPressed('r')) { startRace(); return; }
  if (input.justPressed('t')) { toTitle(); return; }
  if (race.state === 'finished' && input.justPressed('enter')) { startRace(); return; }
  if (paused) { sound.setEngine(0, false, false); return; }
  if (frozen) return;

  if (input.justPressed('backspace') && race.state === 'racing') race.respawn(race.player);

  const controls = playerControls();
  const steps = 2;
  for (let i = 0; i < steps; i++) race.update(dt / steps, controls);

  // Camera: follow with lookahead, ease out a touch at boost speed.
  const p = race.player;
  const lookX = p.x + p.vx * 0.34;
  const lookY = p.y + p.vy * 0.34;
  const k = 1 - Math.exp(-dt * 4.2);
  camera.x += (lookX - camera.x) * k;
  camera.y += (lookY - camera.y) * k;
  const baseZoom = clamp(Math.min(view.w / 1220, view.h / 800), 0.6, 1.02);
  const speedZoom = baseZoom * (1 - clamp(p.speed / 620, 0, 1) * 0.13);
  camera.zoom += (speedZoom - camera.zoom) * (1 - Math.exp(-dt * 2.4));

  sound.setEngine(clamp(p.speed / 620, 0, 1), p.drifting, race.state !== 'finished');
  sound.updateMusic(dt, race.state === 'racing');
}

function draw() {
  drawWorld(ctx, race, camera, view, elapsed);
  const boostFrac = screen === 'race' ? clamp(race.player.boostT, 0, 1) : 0;
  drawVignette(ctx, view, boostFrac);
  if (screen === 'title') {
    drawTitle(ctx, view, TRACKS, selectedTrack, elapsed);
  } else {
    drawHud(ctx, race, view, elapsed, { muted: sound.muted });
    if (race.state === 'finished') drawResults(ctx, race, view);
    if (paused) drawPaused(ctx, view);
  }
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  update(dt);
  draw();
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- Screenshot staging (?shot=grid|race|items|finish) ----
// Places the pack in a real race situation, simulates it with the game's
// own physics/AI, then freezes for the camera. Screenshots are unedited
// renders of exactly this state.
function placeKart(kart, progress, lateral, speed) {
  const p = race.track.offsetPoint(progress, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.progress = progress;
  kart.lastIndex = ((Math.round(progress) % SAMPLES) + SAMPLES) % SAMPLES;
  kart.lap = clamp(Math.floor(progress / SAMPLES) + 1, 1, LAPS);
  kart.lapStart = race.time - 24;
}

function simulate(seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    const controls = { ...race.aiControls(race.player, 1 / 60), useItem: false };
    race.update(1 / 60, controls);
  }
}

function stageShot(name) {
  screen = 'race';
  selectedTrack = 0;
  race = new Race(TRACKS[0], sound, 20261223);
  const others = race.karts.filter((k) => !k.isPlayer);

  if (name === 'grid') {
    race.state = 'countdown';
    race.countdownT = 2.35;
    const line = race.track.sampleAt(0);
    camera.x = line.x + Math.cos(line.angle) * 60;
    camera.y = line.y + Math.sin(line.angle) * 60 - 40;
    camera.zoom = 0.80;
  } else if (name === 'race' || name === 'items') {
    race.state = 'racing';
    race.time = name === 'race' ? 96.4 : 41.2;
    const base = (name === 'race' ? 2 : 0) * SAMPLES + (name === 'race' ? 0.322 : -0.048) * SAMPLES;
    // A tight pack: leader just ahead, player second, rivals all around.
    placeKart(others[0], base + 17, -30, 405);
    placeKart(race.player, base + 6, 26, 418);
    placeKart(others[1], base - 2, -48, 398);
    placeKart(others[2], base - 9, 44, 392);
    placeKart(others[3], base - 18, -12, 388);
    placeKart(others[4], base - 27, 30, 380);
    placeKart(others[5], base - 38, -40, 372);
    placeKart(others[6], base - 50, 8, 365);
    others[1].shield = true;
    others[2].item = 'soap';
    others[3].item = 'pepper';
    race.updatePlaces();
    simulate(1.15);
    // Dress the moment: player boosting with a comet ready, a comet already
    // flying at the leader, soap behind, banner up.
    race.player.item = name === 'race' ? 'comet' : 'pepper';
    race.player.itemPopT = 0.3;
    race.player.boostT = 0.85;
    const leader = race.standings[0];
    race.comets.push({
      x: race.player.x + Math.cos(race.player.angle) * 95,
      y: race.player.y + Math.sin(race.player.angle) * 95,
      angle: race.player.angle, owner: race.player, target: leader, life: 6,
    });
    const behind = others[3];
    race.slicks.push({
      x: behind.x - Math.cos(behind.angle) * 52,
      y: behind.y - Math.sin(behind.angle) * 52,
      owner: behind, age: 1.5, life: 22,
    });
    race.showBanner(name === 'race' ? 'FINAL LAP!' : 'ITEM CRATES AHEAD!',
      name === 'race' ? 'comet away — catch Mabel!' : 'Space fires your Turbo Pepper', 30);
    race.banner.t = 0.6; // fully faded in for the still
    camera.x = race.player.x + race.player.vx * 0.30;
    camera.y = race.player.y + race.player.vy * 0.30;
    camera.zoom = name === 'race' ? 0.94 : 1.04;
  } else if (name === 'finish') {
    race.state = 'racing';
    race.time = 148.6;
    const line = LAPS * SAMPLES;
    placeKart(race.player, line + 26, -18, 410);
    placeKart(others[0], line + 9, 34, 398);
    placeKart(others[1], line - 6, -44, 402);
    placeKart(others[2], line - 34, 16, 390);
    placeKart(others[3], line - 62, -26, 382);
    placeKart(others[4], line - 95, 40, 375);
    placeKart(others[5], line - 130, -8, 368);
    placeKart(others[6], line - 168, 24, 360);
    race.player.finished = true;
    race.player.finishTime = 148.6;
    race.player.bestLap = 47.9;
    others[0].finished = true;
    others[0].finishTime = 149.4;
    race.state = 'finished';
    race.updatePlaces();
    race.banner = null;
    camera.x = race.player.x + 60;
    camera.y = race.player.y;
    camera.zoom = 0.9;
  }
  frozen = true;
  elapsed = 12.5;
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);

// Exposed for automated play-testing (console checks, simulated driving).
window.__sprocket = {
  get race() { return race; },
  get screen() { return screen; },
  startRace,
  stageShot,
};

announce('Sunset Sprocket GP. Press Enter to race.');
requestAnimationFrame(frame);
