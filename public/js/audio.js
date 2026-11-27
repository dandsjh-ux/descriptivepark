/*
 * Procedural park ambience with the Web Audio API — no sound files needed.
 * Layers: wind, rustling leaves, swishing grass, babbling stream, fountain splash,
 * birdsong, begging chicks, ducks; plus one-shot effects (splash, plop, skip, creak...).
 */
export class ParkAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.mix = { wind: 0.3, leaves: 0, grass: 0, water: 0, fountain: 0, birds: 0.6, chicks: 0, ducks: 0 };
    this.target = { ...this.mix };
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.75 : 0;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // shared noise buffers
    const len = ctx.sampleRate * 4;
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = white.getChannelData(0), b = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02;
      b[i] = last * 3.5;
    }
    this.white = white; this.brown = brown;
    const loop = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 3); return s; };

    this.layers = {};
    const layer = (name, src, ...nodes) => {
      const g = ctx.createGain(); g.gain.value = 0;
      let n = src;
      for (const node of nodes) { n.connect(node); n = node; }
      n.connect(g).connect(this.master);
      this.layers[name] = g;
      return g;
    };
    // wind: low brown noise with slow swells
    {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
      const swell = ctx.createGain();
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.35; swell.gain.value = 0.65;
      lfo.connect(lfoG).connect(swell.gain); lfo.start();
      layer('wind', loop(brown), lp, swell);
    }
    // leaves: high, airy, gusty
    {
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3800; hp.Q.value = 0.4;
      const g2 = ctx.createGain();
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.06; g2.gain.value = 0.08;
      lfo.connect(lfoG).connect(g2.gain); lfo.start();
      layer('leaves', loop(white), hp, g2);
    }
    // grass swish
    {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.5;
      const g2 = ctx.createGain(); g2.gain.value = 0.1;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.32;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.09;
      lfo.connect(lfoG).connect(g2.gain); lfo.start();
      layer('grass', loop(white), bp, g2);
    }
    // babbling stream: two band-passed noises with fast random modulation
    {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
      this.babble = ctx.createGain(); this.babble.gain.value = 0.4;
      layer('water', loop(white), bp, this.babble);
      this.babbleF = bp;
    }
    // fountain: brighter continuous splash
    {
      const bp = ctx.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = 1200;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      const g2 = ctx.createGain(); g2.gain.value = 0.22;
      layer('fountain', loop(white), bp, lp, g2);
    }
    // event-driven layers are simple gains we schedule notes into
    for (const name of ['birds', 'chicks', 'ducks']) {
      const g = ctx.createGain(); g.gain.value = 0;
      g.connect(this.master);
      this.layers[name] = g;
    }
    this.nextBird = 0; this.nextChick = 0; this.nextDuck = 0;
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.75 : 0, this.ctx.currentTime, 0.2);
  }

  setMix(mix) {
    for (const k of Object.keys(this.target)) this.target[k] = mix?.[k] ?? 0;
  }

  update(dt) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = { wind: 0.5, leaves: 0.9, grass: 0.8, water: 0.5, fountain: 0.6, birds: 0.5, chicks: 0.35, ducks: 0.45 };
    for (const k of Object.keys(this.mix)) {
      this.mix[k] += (this.target[k] - this.mix[k]) * Math.min(1, dt * 0.8);
      this.layers[k]?.gain.setTargetAtTime(this.mix[k] * vol[k], now, 0.1);
    }
    if (this.babble) {
      this.babble.gain.setTargetAtTime(0.25 + Math.random() * 0.35, now, 0.03);
      this.babbleF.frequency.setTargetAtTime(600 + Math.random() * 900, now, 0.05);
    }
    if (now > this.nextBird && this.mix.birds > 0.05) {
      this.birdPhrase(now);
      this.nextBird = now + 0.6 + Math.random() * 2.6 / (0.5 + this.mix.birds);
    }
    if (now > this.nextChick && this.mix.chicks > 0.05) {
      this.peeps(now, 3 + Math.floor(Math.random() * 4));
      this.nextChick = now + 0.4 + Math.random() * 0.8;
    }
    if (now > this.nextDuck && this.mix.ducks > 0.05) {
      if (Math.random() < 0.6) this.quack(now, this.layers.ducks);
      this.nextDuck = now + 2 + Math.random() * 5;
    }
  }

  // --------------------------------------------------- voices
  chirp(t, f0, f1, dur, gain, out) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    const g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = (Math.random() - 0.5) * 1.4; o.connect(g).connect(pan).connect(out); }
    else o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  birdPhrase(t) {
    const out = this.layers.birds;
    const kind = Math.random();
    const base = 2200 + Math.random() * 2400;
    if (kind < 0.35) {          // trill
      const n = 5 + Math.floor(Math.random() * 8);
      for (let i = 0; i < n; i++) this.chirp(t + i * 0.055, base * 1.1, base * 0.9, 0.045, 0.12, out);
    } else if (kind < 0.7) {    // whistled phrase
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const f = base * (0.8 + Math.random() * 0.5);
        this.chirp(t + i * 0.16, f, f * (Math.random() < 0.5 ? 1.3 : 0.75), 0.13, 0.14, out);
      }
    } else {                    // two-note call (like a great tit "tea-cher")
      for (let i = 0; i < 3; i++) {
        this.chirp(t + i * 0.32, base, base * 1.02, 0.1, 0.12, out);
        this.chirp(t + i * 0.32 + 0.13, base * 0.75, base * 0.72, 0.1, 0.1, out);
      }
    }
  }
  peeps(t, n) {
    for (let i = 0; i < n; i++) {
      const f = 3600 + Math.random() * 900;
      this.chirp(t + i * 0.09 + Math.random() * 0.03, f, f * 1.15, 0.06, 0.1, this.layers.chicks);
    }
  }
  quack(t, out, n = 2 + Math.floor(Math.random() * 3)) {
    const ctx = this.ctx;
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.2;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(380, s);
      o.frequency.exponentialRampToValueAtTime(230, s + 0.14);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.35, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.16);
      o.connect(f).connect(g).connect(out);
      o.start(s); o.stop(s + 0.2);
    }
  }
  noiseBurst(t, { freq = 800, q = 1, dur = 0.3, gain = 0.5, type = 'bandpass' } = {}) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  }

  /** one-shot effects triggered by the scenes */
  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.enabled) return;
    const t = this.ctx.currentTime + 0.01;
    const ctx = this.ctx;
    switch (name) {
      case 'splash':
        this.noiseBurst(t, { freq: 1200, q: 0.6, dur: 0.5, gain: 0.6 });
        this.noiseBurst(t + 0.05, { freq: 3000, q: 0.8, dur: 0.35, gain: 0.3 });
        break;
      case 'skip': {
        const o = ctx.createOscillator(); o.type = 'sine';
        const g = ctx.createGain();
        o.frequency.setValueAtTime(1400 - (opts.i || 0) * 80, t);
        o.frequency.exponentialRampToValueAtTime(500, t + 0.06);
        g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.1);
        this.noiseBurst(t, { freq: 2500, dur: 0.08, gain: 0.15 });
        break;
      }
      case 'plop': {
        const o = ctx.createOscillator(); o.type = 'sine';
        const g = ctx.createGain();
        o.frequency.setValueAtTime(700, t);
        o.frequency.exponentialRampToValueAtTime(160, t + 0.12);
        g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.25);
        this.noiseBurst(t, { freq: 900, dur: 0.25, gain: 0.25 });
        break;
      }
      case 'quack': this.quack(t, this.master, 3); break;
      case 'chirp': this.peeps(t, opts.n || 5); break;
      case 'rustle':
        this.noiseBurst(t, { freq: 2600, q: 0.5, dur: 0.6, gain: 0.35 });
        break;
      case 'creak': {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
        const g = ctx.createGain();
        o.frequency.setValueAtTime(90, t);
        for (let i = 1; i < 12; i++) o.frequency.linearRampToValueAtTime(80 + Math.random() * 60, t + i * 0.09);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.1);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 1.2);
        break;
      }
      case 'chime': {
        [880, 1320, 1760].forEach((fq, i) => {
          const o = ctx.createOscillator(); o.type = 'sine';
          const g = ctx.createGain();
          o.frequency.value = fq;
          g.gain.setValueAtTime(0.0001, t + i * 0.08);
          g.gain.exponentialRampToValueAtTime(0.15, t + i * 0.08 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 1.2);
          o.connect(g).connect(this.master); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 1.3);
        });
        break;
      }
      default: break;
    }
  }
}
