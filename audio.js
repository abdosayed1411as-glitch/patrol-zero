// Procedural audio — no sound files, everything synthesised on the phone.
export class GameAudio {
  constructor() { this.ctx = null; this.on = true; this.master = null; }
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // noise buffer reused by shots and explosions
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.5 : 0; }
  _noise(dur, freq, q, gain, type = 'bandpass') {
    if (!this.ctx || !this.on) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type; filt.frequency.value = freq; filt.Q.value = q;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + dur);
  }
  _tone(freq, dur, gain = 0.15, type = 'square', slideTo = null) {
    if (!this.ctx || !this.on) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    const now = this.ctx.currentTime;
    o.frequency.setValueAtTime(freq, now);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(this.master);
    o.start(now); o.stop(now + dur);
  }
  shoot() { this._noise(0.09, 1400, 1.2, 0.28); this._tone(180, 0.08, 0.12, 'sawtooth', 60); }
  hit() { this._tone(320, 0.05, 0.08, 'square', 140); }
  explode() { this._noise(0.5, 320, 0.7, 0.5, 'lowpass'); this._tone(90, 0.4, 0.18, 'sawtooth', 35); }
  hurt() { this._tone(140, 0.18, 0.16, 'sawtooth', 70); }
  transform() { this._tone(120, 0.7, 0.2, 'sawtooth', 420); this._noise(0.6, 900, 0.6, 0.18); }
  lock() { this._tone(880, 0.06, 0.08, 'square'); this._tone(1320, 0.06, 0.06, 'square'); }
  ui() { this._tone(520, 0.05, 0.06, 'triangle'); }
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone(f, 0.22, 0.12, 'triangle'), i * 130)); }
  fail() { [330, 262, 196].forEach((f, i) => setTimeout(() => this._tone(f, 0.35, 0.14, 'sawtooth'), i * 180)); }
}
