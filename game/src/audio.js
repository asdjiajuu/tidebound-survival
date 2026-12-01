// All SFX synthesized with WebAudio — no external audio assets.
// Safe to construct before any user gesture: the AudioContext is created
// lazily on the first user interaction; every play() is a no-op until then
// (and in headless runs), so the game never throws on audio.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  // Call from a user gesture (keydown / pointerdown).
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.35;
  }

  _tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch { /* audio must never break the game */ }
  }

  _noise(dur, vol = 0.4, freq = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t0);
    } catch { /* audio must never break the game */ }
  }

  chop() { this._noise(0.09, 0.5, 900); this._tone(140, 0.08, 'triangle', 0.4, 70); }
  pickup() { this._tone(520, 0.09, 'sine', 0.4, 780); }
  craft() { this._tone(330, 0.12, 'triangle', 0.4); this._tone(495, 0.14, 'triangle', 0.4, null, 0.09); }
  denied() { this._tone(160, 0.18, 'square', 0.25, 110); }
  eat() { this._tone(300, 0.1, 'sine', 0.45, 420); this._tone(380, 0.1, 'sine', 0.35, 500, 0.1); }
  drink() { this._tone(500, 0.12, 'sine', 0.35, 300); this._tone(420, 0.14, 'sine', 0.3, 260, 0.11); }
  hurt() { this._tone(220, 0.2, 'sawtooth', 0.35, 90); }
  swing() { this._noise(0.12, 0.25, 2400); }
  crabDie() { this._tone(600, 0.15, 'square', 0.3, 180); this._noise(0.1, 0.3, 700, 0.05); }
  splash() { this._noise(0.25, 0.35, 800); }
  fishBite() { this._tone(880, 0.1, 'sine', 0.5); this._tone(1174, 0.12, 'sine', 0.5, null, 0.1); }
  fishCaught() { this._tone(660, 0.1, 'triangle', 0.45); this._tone(880, 0.12, 'triangle', 0.45, null, 0.09); this._tone(1108, 0.16, 'triangle', 0.45, null, 0.18); }
  thunder() { this._noise(0.7, 0.5, 220); this._tone(55, 0.6, 'sine', 0.5, 35); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 0.25, 'triangle', 0.45, null, i * 0.14)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.3, 'triangle', 0.4, null, i * 0.16)); }
  click() { this._tone(700, 0.05, 'sine', 0.3); }
}
