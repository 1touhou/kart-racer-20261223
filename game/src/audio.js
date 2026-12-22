// All sound is synthesised with WebAudio — no audio files, no network.
// Engine hum, drift squeal, item jingles, hits, countdown and a little
// original bass-and-arp loop while racing.
export class SoundBoard {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Player engine: two detuned saws through a lowpass.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 600;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Drift / skid noise loop.
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    this.skid = this.ctx.createBufferSource();
    this.skid.buffer = buffer;
    this.skid.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 900;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skid.connect(this.skidFilter).connect(this.skidGain).connect(this.master);
    this.skid.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  setEngine(speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speedRatio * 165;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(400 + speedRatio * 1400, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 + speedRatio * 0.05 : 0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, t, 0.06);
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.2, freq = 800, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (slide) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  countdown(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, { type: 'square', gain: 0.12 }); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.14, { type: 'triangle', gain: 0.14, delay: i * 0.06 })); }
  boost() { this.noise(0.55, { gain: 0.22, freq: 500, slide: 1600 }); this.tone(220, 0.5, { type: 'sawtooth', gain: 0.06, slide: 520 }); }
  driftBoost(tier) { this.noise(0.4, { gain: 0.18, freq: 700 + tier * 400, slide: 1200 }); }
  spin() { this.tone(700, 0.6, { type: 'triangle', gain: 0.16, slide: -560 }); this.noise(0.4, { gain: 0.12, freq: 600, slide: -300 }); }
  bump() { this.tone(120, 0.12, { type: 'sine', gain: 0.22, slide: -50 }); this.noise(0.08, { gain: 0.1, freq: 300 }); }
  shieldPop() { this.tone(980, 0.25, { type: 'sine', gain: 0.16, slide: 700 }); }
  launchComet() { this.noise(0.7, { gain: 0.14, freq: 1400, slide: -700 }); }
  lap(finalLap) {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', gain: 0.15, delay: i * 0.09 }));
    if (finalLap) this.tone(1046, 0.45, { type: 'triangle', gain: 0.16, delay: 0.3 });
  }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, { type: 'triangle', gain: 0.17, delay: i * 0.16 }));
  }
  wrongWay() { this.tone(196, 0.22, { type: 'square', gain: 0.07 }); }

  // A bouncy 8-step loop in C major pentatonic, scheduled from the game loop.
  updateMusic(dt, racing) {
    if (!this.ctx || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.21;
    const bass = [131, 0, 196, 0, 147, 0, 196, 0, 165, 0, 220, 0, 196, 0, 147, 0];
    const arp = [523, 659, 784, 659, 587, 784, 880, 784, 659, 784, 1046, 880, 784, 659, 587, 523];
    const i = this.step % 16;
    if (bass[i]) this.tone(bass[i], 0.19, { type: 'triangle', gain: 0.10 });
    if (this.step % 2 === 0) this.tone(arp[i], 0.16, { type: 'sine', gain: 0.045 });
    this.step++;
  }
}
