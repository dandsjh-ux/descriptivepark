/*
 * Park soundtrack from recorded audio files (looped, crossfaded per scene):
 *   - park-ambience.mp3 : plays everywhere in the park
 *   - fountain.mp3      : layered in for "The Fountain Gate"
 *   - river.mp3         : layered in for "The Babbling Stream"
 * The old procedurally generated ambience and sound effects are disabled;
 * play() is kept as a no-op so scene code can still call it.
 */
const TRACKS = {
  ambience: { src: '/audio/park-ambience.mp3', volume: 0.55 },
  fountain: { src: '/audio/fountain.mp3', volume: 0.75 },
  river: { src: '/audio/river.mp3', volume: 0.8 },
};

export class ParkAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.level = { ambience: 1, fountain: 0, river: 0 };   // current (smoothed)
    this.target = { ambience: 1, fountain: 0, river: 0 };  // where we're fading to
    this.tracks = {};
  }

  /** Must be called from a user gesture (browsers block autoplay). */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.playAll();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 1 : 0;
    this.master.connect(ctx.destination);
    for (const [name, t] of Object.entries(TRACKS)) {
      const el = new Audio(t.src);
      el.loop = true;
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      const src = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.master);
      // start each loop at a different point so layers don't line up identically every time
      el.addEventListener('loadedmetadata', () => { if (el.duration > 20) el.currentTime = Math.random() * el.duration * 0.5; }, { once: true });
      this.tracks[name] = { el, gain, volume: t.volume, playing: false };
    }
    this.playAll();
  }

  playAll() {
    for (const t of Object.values(this.tracks)) {
      if (t.playing) continue;
      t.el.play().then(() => { t.playing = true; }).catch(() => { /* retried on next gesture */ });
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.25);
  }

  /** mix comes from the active scene: { fountain, water, ... } */
  setMix(mix) {
    this.target.ambience = 1;
    this.target.fountain = mix?.fountain ? Math.min(1, mix.fountain) : 0;
    this.target.river = mix?.water ? Math.min(1, mix.water) : 0;
  }

  update(dt) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const [name, t] of Object.entries(this.tracks)) {
      // ~2.5 s crossfade between places
      this.level[name] += (this.target[name] - this.level[name]) * Math.min(1, dt * 0.8);
      t.gain.gain.setTargetAtTime(this.level[name] * t.volume, now, 0.1);
    }
  }

  /** Generated sound effects are disabled. */
  play() {}
}
