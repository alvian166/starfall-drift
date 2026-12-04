'use strict';
/*
 * audio.js — a tiny WebAudio synth: soft blips and chimes for scans, finds
 * and mishaps, created lazily on the first key press or click so the
 * browser's autoplay rules are honoured. No audio files, everything is
 * synthesised from oscillators.
 */

const AudioSys = {
  ctx: null,
  master: null,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  tone(freqA, freqB, dur, type, vol, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqA, t0);
    if (freqB && freqB !== freqA) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.5, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  scanTick(p) { this.tone(520 + p * 640, 520 + p * 640, 0.07, 'sine', 0.20); },
  scanDone() { this.tone(660, 660, 0.09, 'sine', 0.3); this.tone(990, 990, 0.14, 'sine', 0.3, 0.09); },
  collect() { this.tone(523, 523, 0.1, 'triangle', 0.4); this.tone(784, 784, 0.16, 'triangle', 0.4, 0.08); },
  artifact() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.35, i * 0.09)); },
  thud() { this.tone(120, 45, 0.25, 'sawtooth', 0.5); },
  alarm() { this.tone(220, 180, 0.3, 'square', 0.25); },
  win() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, f, 0.3, 'triangle', 0.32, i * 0.11)); },
};
