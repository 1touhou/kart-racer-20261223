// Keyboard + mouse input. Arrows/WASD drive, Space uses the item,
// Shift drifts, P/Esc pauses, M mutes. Holding the mouse steers toward
// the pointer and accelerates; clicking the item slot fires the item.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();   // edge-triggered, cleared each frame
    this.pointer = { down: false, x: 0, y: 0 };
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.pointer.down = false; });
    canvas.addEventListener('pointerdown', (e) => {
      this.pointer.down = true;
      this.pointer.x = e.clientX; this.pointer.y = e.clientY;
      this.pressed.add('pointer');
    });
    window.addEventListener('pointermove', (e) => {
      this.pointer.x = e.clientX; this.pointer.y = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.pointer.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }
  justPressed(...names) { return names.some((n) => this.pressed.has(n)); }
  endFrame() { this.pressed.clear(); }

  // -1 (left) .. 1 (right), from keys or a held pointer.
  steer(viewWidth) {
    let s = 0;
    if (this.down('arrowleft', 'a')) s -= 1;
    if (this.down('arrowright', 'd')) s += 1;
    if (s === 0 && this.pointer.down) {
      const rel = (this.pointer.x / viewWidth - 0.5) * 2;
      if (Math.abs(rel) > 0.12) s = Math.max(-1, Math.min(1, rel * 1.6));
    }
    return s;
  }

  get throttle() { return this.down('arrowup', 'w') || this.pointer.down; }
  get brake() { return this.down('arrowdown', 's'); }
  get drift() { return this.down('shift'); }
}
