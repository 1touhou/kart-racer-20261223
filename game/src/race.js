// Race simulation: kart physics, drift boost, AI drivers, items,
// projectiles, laps, positions and the countdown / finish flow.
import { RACERS, LAPS, SAMPLES, KART_RADIUS, clamp, angleDelta, mulberry32 } from './config.js';
import { Track } from './track.js';

const BASE_TOP_SPEED = 432;
const BOOST_TOP_SPEED = 612;

class Kart {
  constructor(racer, isPlayer, skill) {
    this.racer = racer;
    this.isPlayer = isPlayer;
    this.skill = skill;
    this.x = 0; this.y = 0; this.angle = 0;
    this.vx = 0; this.vy = 0;
    this.steerVis = 0;
    this.progress = 0;        // unwrapped centreline samples from the start line
    this.lastIndex = 0;
    this.centreDist = 0;
    this.surface = 'road';
    this.lap = 1;
    this.place = 8;
    this.item = null;
    this.itemPopT = 0;
    this.shield = false;
    this.boostT = 0;
    this.spinT = 0;
    this.drifting = false;
    this.driftCharge = 0;
    this.driftTier = 0;
    this.finished = false;
    this.finishTime = Infinity;
    this.lapStart = 0;
    this.bestLap = Infinity;
    this.lastLap = Infinity;
    this.wrongWayT = 0;
    this.padCooldown = 0;
    this.wheelSpin = 0;
    this.lane = 0;
    this.phase = Math.random() * 10;
    this.itemTimer = 2 + Math.random() * 4;
    this.shortcutLap = -1;
    this.takesShortcut = false;
  }

  get forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
}

export class Race {
  constructor(trackDef, sound, seed = 20261223) {
    this.track = new Track(trackDef);
    this.sound = sound;
    this.rand = mulberry32(seed);
    this.state = 'countdown'; // countdown | racing | finished
    this.countdownT = 3.6;
    this.countdownBeep = 4;
    this.time = 0;
    this.banner = null;       // { text, sub, t, dur }
    this.particles = [];
    this.skids = [];
    this.slicks = [];
    this.comets = [];
    this.gasAt = -10;
    this.perfectStart = false;

    // Grid: player starts 4th of 8, two karts per row behind the line.
    const order = [1, 2, 3, 0, 4, 5, 6, 7];
    this.karts = order.map((racerIdx, slot) => {
      const isPlayer = racerIdx === 0;
      const skill = isPlayer ? 1 : 0.918 + this.rand() * 0.078;
      const kart = new Kart(RACERS[racerIdx], isPlayer, skill);
      const row = Math.floor(slot / 2);
      const lateral = slot % 2 === 0 ? -44 : 44;
      kart.progress = -(16 + row * 8);
      const p = this.track.offsetPoint(kart.progress, lateral);
      kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
      kart.lastIndex = ((Math.round(kart.progress) % SAMPLES) + SAMPLES) % SAMPLES;
      kart.lane = (this.rand() - 0.5) * 70;
      return kart;
    });
    this.player = this.karts.find((k) => k.isPlayer);

    this.boxes = [];
    for (const frac of this.track.itemRows) {
      for (const lateral of [-54, 0, 54]) {
        const p = this.track.offsetPoint(frac * SAMPLES, lateral);
        this.boxes.push({ x: p.x, y: p.y, frac, active: true, respawnT: 0, spin: this.rand() * 6 });
      }
    }
    this.updatePlaces();
  }

  showBanner(text, sub = '', dur = 2.2) {
    this.banner = { text, sub, t: 0, dur };
  }

  updatePlaces() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => { k.place = i + 1; });
    this.standings = sorted;
  }

  // Weighted by race position: leaders get defence, trailers get comebacks.
  rollItem(place) {
    const r = this.rand();
    if (place <= 2) return r < 0.45 ? 'soap' : r < 0.8 ? 'bubble' : 'pepper';
    if (place <= 5) return r < 0.35 ? 'pepper' : r < 0.6 ? 'bubble' : r < 0.85 ? 'soap' : 'comet';
    return r < 0.4 ? 'comet' : r < 0.75 ? 'pepper' : 'bubble';
  }

  useItem(kart) {
    if (!kart.item || kart.spinT > 0 || kart.finished) return;
    const item = kart.item;
    kart.item = null;
    if (item === 'pepper') {
      kart.boostT = Math.max(kart.boostT, 1.7);
      if (kart.isPlayer) this.sound.boost();
    } else if (item === 'bubble') {
      kart.shield = true;
      if (kart.isPlayer) this.sound.pickup();
    } else if (item === 'soap') {
      this.slicks.push({
        x: kart.x - Math.cos(kart.angle) * 34,
        y: kart.y - Math.sin(kart.angle) * 34,
        owner: kart, age: 0, life: 22,
      });
    } else if (item === 'comet') {
      const ahead = this.standings.filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
        .sort((a, b) => a.progress - b.progress)[0] || null;
      this.comets.push({
        x: kart.x + Math.cos(kart.angle) * 30,
        y: kart.y + Math.sin(kart.angle) * 30,
        angle: kart.angle, owner: kart, target: ahead, life: 7,
      });
      if (kart.isPlayer) this.sound.launchComet();
    }
  }

  hitKart(kart, source) {
    if (kart.finished || kart.spinT > 0) return;
    if (kart.shield) {
      kart.shield = false;
      this.burst(kart.x, kart.y, '#9be7ff', 16, 160);
      if (kart.isPlayer) { this.sound.shieldPop(); this.showBanner('SHIELD POPPED!', 'the bubble took the hit', 1.4); }
      return;
    }
    kart.spinT = 1.15;
    kart.boostT = 0;
    kart.driftCharge = 0;
    this.burst(kart.x, kart.y, '#ffd166', 14, 190);
    if (kart.isPlayer) {
      this.sound.spin();
      this.showBanner(source === 'soap' ? 'SOAPED!' : 'COMET HIT!', 'shake it off — go, go, go', 1.5);
    } else if (source === 'comet' && this.player.place > kart.place) {
      this.showBanner('COMET CONNECTS!', `${kart.racer.name} is spinning`, 1.4);
    }
  }

  burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.3 + this.rand() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45 + this.rand() * 0.4, age: 0, colour, r: 2.5 + this.rand() * 3.5,
      });
    }
  }

  aiControls(kart, dt) {
    const speed = kart.forwardSpeed;
    const look = 16 + Math.max(0, speed) * 0.055;
    // Shortcut decision, once per lap: bolder drivers cut the gravel.
    const frac = (((kart.progress % SAMPLES) + SAMPLES) % SAMPLES) / SAMPLES;
    const cut = this.track.def.shortcut;
    if (kart.shortcutLap !== kart.lap && frac > cut.from - 0.05 && frac < cut.from) {
      kart.shortcutLap = kart.lap;
      kart.takesShortcut = this.rand() < 0.38;
    }
    let target;
    if (kart.takesShortcut && frac >= cut.from - 0.012 && frac < cut.to - 0.01) {
      const sc = this.track.shortcut;
      const dCtrl = Math.hypot(sc.ctrl.x - kart.x, sc.ctrl.y - kart.y);
      target = dCtrl > 90 ? sc.ctrl : sc.to;
    } else {
      const lane = kart.lane + Math.sin(this.time * 0.35 + kart.phase) * 16;
      target = this.track.offsetPoint(kart.lastIndex + look, lane);
    }
    const want = Math.atan2(target.y - kart.y, target.x - kart.x);
    const steer = clamp(angleDelta(kart.angle, want) / 0.42, -1, 1);
    const curveAhead = Math.abs(this.track.sampleAt(kart.lastIndex + 34).curve);
    const cornerSpeed = BASE_TOP_SPEED * kart.skill - Math.min(215, curveAhead * 250);
    const throttle = speed < cornerSpeed + 55;
    const brake = speed > cornerSpeed + 85 && curveAhead > 0.35;
    const drift = Math.abs(steer) > 0.75 && speed > 300 && curveAhead > 0.5;
    // Items: boost on straights, comet at a kart ahead, soap for a chaser.
    kart.itemTimer -= dt;
    let useItem = false;
    if (kart.item && kart.itemTimer <= 0) {
      if (kart.item === 'bubble') useItem = true;
      else if (kart.item === 'pepper' && curveAhead < 0.25) useItem = true;
      else if (kart.item === 'comet') useItem = this.karts.some((k) => k !== kart && k.progress > kart.progress && k.progress - kart.progress < 260);
      else if (kart.item === 'soap') useItem = this.karts.some((k) => k !== kart && kart.progress > k.progress && kart.progress - k.progress < 90);
      if (useItem) kart.itemTimer = 2.5 + this.rand() * 4;
    }
    return { steer, throttle, brake, drift, useItem };
  }

  stepKart(kart, controls, dt) {
    const cos = Math.cos(kart.angle), sin = Math.sin(kart.angle);
    let fwd = kart.vx * cos + kart.vy * sin;
    let lat = -kart.vx * sin + kart.vy * cos;

    // Top speed by surface, boost and (for AI) gentle rubber-banding.
    let top = BASE_TOP_SPEED * kart.skill;
    if (!kart.isPlayer && !this.player.finished) {
      const gap = this.player.progress - kart.progress;
      top *= clamp(1 + gap * 0.00032, 0.935, 1.065);
    }
    if (kart.boostT > 0) top = BOOST_TOP_SPEED * (kart.isPlayer ? 1 : kart.skill + 0.04);
    if (kart.surface === 'grass') top = Math.min(top, 195);
    if (kart.surface === 'gravel') top = Math.min(top, 345);
    kart.boostT = Math.max(0, kart.boostT - dt);
    kart.padCooldown = Math.max(0, kart.padCooldown - dt);
    kart.itemPopT = Math.max(0, kart.itemPopT - dt);

    if (kart.spinT > 0) {
      kart.spinT -= dt;
      kart.angle += 8.5 * dt * Math.min(1, kart.spinT + 0.25);
      fwd *= Math.exp(-2.6 * dt);
      lat *= Math.exp(-2.6 * dt);
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      const steerAuthority = clamp(Math.abs(fwd) / 150, 0, 1) * (fwd < -5 ? -1 : 1);
      const wasDrifting = kart.drifting;
      kart.drifting = controls.drift && Math.abs(controls.steer) > 0.25 && fwd > 210;
      const turnRate = 2.3 * (kart.drifting ? 1.5 : 1);
      kart.angle += controls.steer * turnRate * steerAuthority * dt;
      kart.steerVis += (controls.steer - kart.steerVis) * Math.min(1, dt * 12);

      if (kart.drifting) {
        kart.driftCharge += dt;
        kart.driftTier = kart.driftCharge > 1.35 ? 2 : kart.driftCharge > 0.65 ? 1 : 0;
        if (this.rand() < 0.75) {
          this.particles.push({
            x: kart.x - cos * 18, y: kart.y - sin * 18,
            vx: -cos * 40 + (this.rand() - 0.5) * 60, vy: -sin * 40 + (this.rand() - 0.5) * 60,
            life: 0.5, age: 0, colour: kart.driftTier === 2 ? '#ff9e3d' : kart.driftTier === 1 ? '#57c7ff' : '#e8e8e8',
            r: 3 + this.rand() * 3,
          });
        }
        this.skids.push({ x: kart.x, y: kart.y, angle: kart.angle, age: 0 });
        if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
      } else {
        if (wasDrifting && kart.driftTier > 0) {
          kart.boostT = Math.max(kart.boostT, 0.45 + kart.driftTier * 0.45);
          if (kart.isPlayer) this.sound.driftBoost(kart.driftTier);
          if (kart.isPlayer) this.showBanner(kart.driftTier === 2 ? 'ORANGE DRIFT BOOST!' : 'DRIFT BOOST!', '', 0.9);
        }
        kart.driftCharge = 0;
        kart.driftTier = 0;
      }

      if (controls.throttle) {
        const accel = kart.boostT > 0 ? 640 : 355;
        fwd += accel * dt * clamp(1 - fwd / (top * 1.12), 0.08, 1);
      } else if (controls.brake) {
        fwd -= (fwd > 10 ? 520 : 240) * dt;
        fwd = Math.max(fwd, -150);
      } else {
        fwd *= Math.exp(-0.55 * dt);
      }
      if (kart.surface === 'grass' && fwd > top) fwd *= Math.exp(-1.7 * dt);
      if (fwd > top && kart.boostT <= 0) fwd *= Math.exp(-0.8 * dt);
      const grip = kart.drifting ? 2.1 : 8.5;
      lat *= Math.exp(-grip * dt);
    }

    const ncos = Math.cos(kart.angle), nsin = Math.sin(kart.angle);
    kart.vx = ncos * fwd - nsin * lat;
    kart.vy = nsin * fwd + ncos * lat;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.wheelSpin += fwd * dt * 0.06;

    // Progress along the centreline (windowed search credits the shortcut).
    const near = this.track.nearestIndex(kart.x, kart.y, kart.lastIndex);
    let delta = near.index - kart.lastIndex;
    if (delta > SAMPLES / 2) delta -= SAMPLES;
    if (delta < -SAMPLES / 2) delta += SAMPLES;
    kart.progress += clamp(delta, -70, 215);
    kart.lastIndex = near.index;
    kart.centreDist = near.dist;
    kart.surface = this.track.surfaceAt(kart.x, kart.y, near.dist);
    kart.wrongWayT = delta < -0.15 && fwd > 90 ? kart.wrongWayT + dt : 0;

    // Boost pads.
    if (kart.padCooldown <= 0 && fwd > 60) {
      for (const pad of this.track.boostPads) {
        if (Math.hypot(pad.x - kart.x, pad.y - kart.y) < 58) {
          kart.boostT = Math.max(kart.boostT, 1.0);
          kart.padCooldown = 2.5;
          if (kart.isPlayer) { this.sound.boost(); this.showBanner('BOOST PAD!', '', 0.8); }
          break;
        }
      }
    }

    // Lap + finish bookkeeping.
    const lapNow = clamp(Math.floor(kart.progress / SAMPLES) + 1, 1, LAPS);
    if (lapNow > kart.lap && !kart.finished) {
      kart.lastLap = this.time - kart.lapStart;
      kart.bestLap = Math.min(kart.bestLap, kart.lastLap);
      kart.lapStart = this.time;
      kart.lap = lapNow;
      if (kart.isPlayer) {
        const final = lapNow === LAPS;
        this.sound.lap(final);
        this.showBanner(final ? 'FINAL LAP!' : `LAP ${lapNow} / ${LAPS}`,
          `last lap ${kart.lastLap.toFixed(1)}s`, 1.8);
      }
    }
    if (!kart.finished && kart.progress >= LAPS * SAMPLES) {
      kart.finished = true;
      kart.finishTime = this.time;
      kart.lastLap = this.time - kart.lapStart;
      kart.bestLap = Math.min(kart.bestLap, kart.lastLap);
      if (kart.isPlayer) {
        this.state = 'finished';
        this.sound.fanfare();
        const p = kart.place;
        this.showBanner(p === 1 ? 'YOU WIN!' : `FINISHED ${p}${['st', 'nd', 'rd'][p - 1] || 'th'}!`,
          'results below — Enter races again', 4);
      }
    }
  }

  collideKarts() {
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i], b = this.karts[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = KART_RADIUS * 2 - 4;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rel < 0) {
            a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
            b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
            if ((a.isPlayer || b.isPlayer) && rel < -70) this.sound.bump();
          }
        }
      }
    }
  }

  update(dt, playerControls) {
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    // Particles and skids always animate.
    for (const p of this.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const s of this.skids) s.age += dt;
    this.skids = this.skids.filter((s) => s.age < 7);

    if (this.state === 'countdown') {
      if (playerControls.throttle && this.gasAt < -1) this.gasAt = this.countdownT;
      if (!playerControls.throttle) this.gasAt = -10;
      this.countdownT -= dt;
      const beep = Math.ceil(this.countdownT);
      if (beep !== this.countdownBeep && beep >= 1 && beep <= 3) {
        this.countdownBeep = beep;
        this.sound.countdown(false);
      }
      if (this.countdownT <= 0) {
        this.state = 'racing';
        this.sound.countdown(true);
        // Launch timing: gas first pressed in the last moments = rocket start.
        if (this.gasAt > 0 && this.gasAt < 0.45) {
          this.player.boostT = 1.15;
          this.perfectStart = true;
          this.showBanner('PERFECT START!', 'rocket launch off the grid', 1.6);
          this.sound.boost();
        } else if (this.gasAt >= 0.45) {
          this.player.spinT = 0; // held gas: wheelspin, handled by a brief stall
          this.player.wheelspinT = 0.55;
          this.showBanner('WHEELSPIN!', 'ease onto the gas next time', 1.4);
        } else {
          this.showBanner('GO!', '', 0.9);
        }
        for (const k of this.karts) k.lapStart = 0;
      }
      return;
    }

    this.time += dt;
    for (const kart of this.karts) {
      let controls;
      if (kart.isPlayer && this.state !== 'finished') controls = playerControls;
      else controls = this.aiControls(kart, dt);
      if (kart.wheelspinT > 0) {
        kart.wheelspinT -= dt;
        controls = { ...controls, throttle: false };
        if (this.rand() < 0.8) {
          this.particles.push({
            x: kart.x - Math.cos(kart.angle) * 16, y: kart.y - Math.sin(kart.angle) * 16,
            vx: (this.rand() - 0.5) * 70, vy: (this.rand() - 0.5) * 70,
            life: 0.6, age: 0, colour: '#dddddd', r: 4 + this.rand() * 4,
          });
        }
      }
      if (controls.useItem) this.useItem(kart);
      this.stepKart(kart, controls, dt);
      // Exhaust flames while boosting.
      if (kart.boostT > 0 && this.rand() < 0.9) {
        this.particles.push({
          x: kart.x - Math.cos(kart.angle) * 24, y: kart.y - Math.sin(kart.angle) * 24,
          vx: -Math.cos(kart.angle) * 190 + (this.rand() - 0.5) * 50,
          vy: -Math.sin(kart.angle) * 190 + (this.rand() - 0.5) * 50,
          life: 0.28, age: 0, colour: this.rand() < 0.5 ? '#ffb703' : '#fb8500', r: 4 + this.rand() * 5,
        });
      }
      if (kart.surface === 'grass' && kart.speed > 130 && this.rand() < 0.5) {
        this.particles.push({
          x: kart.x, y: kart.y + 8, vx: (this.rand() - 0.5) * 90, vy: (this.rand() - 0.5) * 90,
          life: 0.5, age: 0, colour: '#7a9a4e', r: 3 + this.rand() * 3,
        });
      }
    }
    this.collideKarts();
    this.updatePlaces();

    // Item boxes.
    for (const box of this.boxes) {
      box.spin += dt * 2.4;
      if (!box.active) {
        box.respawnT -= dt;
        if (box.respawnT <= 0) box.active = true;
        continue;
      }
      for (const kart of this.karts) {
        if (!kart.item && !kart.finished && Math.hypot(box.x - kart.x, box.y - kart.y) < 36) {
          kart.item = this.rollItem(kart.place);
          kart.itemPopT = 0.45;
          kart.itemTimer = 1.6 + this.rand() * 3.5;
          box.active = false;
          box.respawnT = 6;
          this.burst(box.x, box.y, '#ffe66d', 10, 130);
          if (kart.isPlayer) this.sound.pickup();
          break;
        }
      }
    }

    // Soap slicks.
    for (const slick of this.slicks) slick.age += dt;
    this.slicks = this.slicks.filter((s) => s.age < s.life);
    for (const slick of [...this.slicks]) {
      for (const kart of this.karts) {
        if (kart === slick.owner && slick.age < 1.2) continue;
        if (Math.hypot(slick.x - kart.x, slick.y - kart.y) < 27) {
          this.hitKart(kart, 'soap');
          this.slicks.splice(this.slicks.indexOf(slick), 1);
          break;
        }
      }
    }

    // Seeker comets.
    for (const comet of [...this.comets]) {
      comet.life -= dt;
      if (comet.target && !comet.target.finished) {
        const want = Math.atan2(comet.target.y - comet.y, comet.target.x - comet.x);
        comet.angle += clamp(angleDelta(comet.angle, want), -2.6 * dt, 2.6 * dt);
      }
      comet.x += Math.cos(comet.angle) * 575 * dt;
      comet.y += Math.sin(comet.angle) * 575 * dt;
      this.particles.push({
        x: comet.x, y: comet.y, vx: (this.rand() - 0.5) * 40, vy: (this.rand() - 0.5) * 40,
        life: 0.35, age: 0, colour: '#ff8fa3', r: 3.5 + this.rand() * 3,
      });
      let dead = comet.life <= 0;
      for (const kart of this.karts) {
        if (kart === comet.owner) continue;
        if (Math.hypot(comet.x - kart.x, comet.y - kart.y) < 30) {
          this.hitKart(kart, 'comet');
          dead = true;
          break;
        }
      }
      if (dead) this.comets.splice(this.comets.indexOf(comet), 1);
    }
  }

  // Put a kart back on the centreline (Backspace), at a standstill.
  respawn(kart) {
    const p = this.track.offsetPoint(kart.lastIndex, 0);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = 0; kart.vy = 0; kart.spinT = 0;
    this.burst(kart.x, kart.y, '#ffffff', 12, 120);
  }
}
