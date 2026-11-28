/*
 * Park soundtrack from recorded audio files (looped, crossfaded per scene):
 *   - park-ambience.mp3   : plays everywhere in the park
 *   - fountain.mp3        : layered in for "The Fountain Gate"
 *   - river.mp3           : layered in for "The Babbling Stream"
 *   - wildflower-wind.mp3 : layered in for "The Wildflower Glade"
 *   - pond.mp3 + ducks.mp3: layered in for "The Duck Pond"
 * Only these recordings are used — there are no generated sounds or effects.
 */
const TRACKS = {
  ambience: { src: '/audio/park-ambience.mp3', volume: 0.55 },
  fountain: { src: '/audio/fountain.mp3', volume: 0.75 },
  river: { src: '/audio/river.mp3', volume: 0.8 },
  wind: { src: '/audio/wildflower-wind.mp3', volume: 0.8 },
  pond: { src: '/audio/pond.mp3', volume: 0.7 },
  ducks: { src: '/audio/ducks.mp3', volume: 0.75 },
};
const NAMES = Object.keys(TRACKS);

export class ParkAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.level = Object.fromEntries(NAMES.map(n => [n, n === 'ambience' ? 1 : 0])); // current (smoothed)
    this.target = { ...this.level };                                                 // where we're fading to
    this.tracks = {};
    this.duck = 1;          // lowered while the narrator speaks (story mode)
    // Opened straight from disk (file://): Web Audio can't route local media, so use plain volume.
    this.simple = location.protocol === 'file:';
  }

  /** 0..1 — scales all music, e.g. 0.4 while the narrator is talking */
  setDuck(v) { this.duck = v; }

  /** Must be called from a user gesture (browsers block autoplay). */
  start() {
    if (this.simple) {
      if (!this.started) {
        this.started = true;
        for (const [name, t] of Object.entries(TRACKS)) {
          const el = new Audio(t.src.replace(/^\//, ''));
          el.loop = true;
          el.volume = 0;
          el.addEventListener('loadedmetadata', () => { if (el.duration > 20) el.currentTime = Math.random() * el.duration * 0.5; }, { once: true });
          this.tracks[name] = { el, volume: t.volume, playing: false };
        }
      }
      this.playAll();
      return;
    }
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
    if (this.simple) return;
    if (this.master) this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.25);
  }

  /** mix comes from the active scene: { fountain, water, ... } */
  setMix(mix) {
    this.target.ambience = 1;
    this.target.fountain = mix?.fountain ? Math.min(1, mix.fountain) : 0;
    this.target.river = mix?.water ? Math.min(1, mix.water) : 0;
    this.target.wind = mix?.grass ? Math.min(1, mix.grass) : 0;     // wildflower glade
    this.target.pond = mix?.ducks ? Math.min(1, mix.ducks) : 0;     // duck pond
    this.target.ducks = mix?.ducks ? Math.min(1, mix.ducks) : 0;
  }

  update(dt) {
    if (this.simple) {
      for (const [name, t] of Object.entries(this.tracks)) {
        this.level[name] += (this.target[name] - this.level[name]) * Math.min(1, dt * 0.8);
        t.el.volume = Math.max(0, Math.min(1, this.level[name] * t.volume * this.duck * (this.enabled ? 1 : 0)));
      }
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const [name, t] of Object.entries(this.tracks)) {
      // ~2.5 s crossfade between places
      this.level[name] += (this.target[name] - this.level[name]) * Math.min(1, dt * 0.8);
      t.gain.gain.setTargetAtTime(this.level[name] * t.volume * this.duck, now, 0.1);
    }
  }

}
