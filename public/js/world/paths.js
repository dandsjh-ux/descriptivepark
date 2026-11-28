import * as THREE from 'three';
import { SPOTS } from './layout.js';

/** Smooth (cubic Hermite / Catmull-Rom) interpolation through timed keys. */
export class KeyTrack {
  constructor(keys) {
    this.keys = keys.map(([t, x, y, z]) => ({ t, v: new THREE.Vector3(x, y, z) }));
    const k = this.keys;
    this.tan = k.map((key, i) => {
      const a = k[Math.max(0, i - 1)], b = k[Math.min(k.length - 1, i + 1)];
      const dt = b.t - a.t || 1;
      return b.v.clone().sub(a.v).divideScalar(dt);
    });
  }
  at(t, out = new THREE.Vector3()) {
    const k = this.keys;
    if (t <= k[0].t) return out.copy(k[0].v);
    if (t >= k[k.length - 1].t) return out.copy(k[k.length - 1].v);
    let i = 0;
    while (i < k.length - 2 && t > k[i + 1].t) i++;
    const a = k[i], b = k[i + 1];
    const h = b.t - a.t;
    const s = (t - a.t) / h;
    const s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    out.set(0, 0, 0)
      .addScaledVector(a.v, h00)
      .addScaledVector(this.tan[i], h10 * h)
      .addScaledVector(b.v, h01)
      .addScaledVector(this.tan[i + 1], h11 * h);
    return out;
  }
}

// ------------------------------------------------------------ Great Oak spiral
export const OAK = SPOTS.oak;
export const OAK_SPIRAL_R = 5.3;
const a0 = Math.atan2(SPOTS.fountain.z - OAK.z, SPOTS.fountain.x - OAK.x);        // facing the fountain
const aExit = Math.atan2(SPOTS.stream.z - OAK.z, SPOTS.stream.x - OAK.x);         // towards the stream
let spin = (aExit - 0.35 - a0) % (Math.PI * 2);
if (spin < 0) spin += Math.PI * 2;
spin += Math.PI * 2;                                                                // ~1.6 turns
export const OAK_SPIN = { a0, aExit, spin, y0: 2.0, y1: 19.6, t0: 0.08, t1: 0.84 };

const polar = (a, r, y) => [OAK.x + Math.cos(a) * r, y, OAK.z + Math.sin(a) * r];
/** camera azimuth/height on the spiral for a spiral parameter u∈[0,1] */
export const oakSpiral = u => ({
  a: a0 + spin * u,
  y: OAK_SPIN.y0 + (OAK_SPIN.y1 - OAK_SPIN.y0) * u,
});
/** Where interesting things sit (used by the tree builder & scene). */
export const OAK_FEATURES = (() => {
  const s = u => oakSpiral(u);
  return {
    squirrel: { u: 0.2, ...s(0.2) },
    nest: { u: 0.5, ...s(0.5) },
    kite: { u: 0.82, ...s(0.82) },
  };
})();

function oakKeys() {
  const pos = [], look = [];
  pos.push([0, ...polar(a0, 11, 1.7)]);
  look.push([0, ...polar(a0, 0, 2.6)]);
  pos.push([OAK_SPIN.t0, ...polar(a0, OAK_SPIRAL_R + 0.6, OAK_SPIN.y0)]);
  look.push([OAK_SPIN.t0, ...polar(a0 + 0.3, 0.5, 3.6)]);
  const N = 26;
  for (let i = 1; i <= N; i++) {
    const u = i / N;
    const t = OAK_SPIN.t0 + (OAK_SPIN.t1 - OAK_SPIN.t0) * u;
    const { a, y } = oakSpiral(u);
    let pr = OAK_SPIRAL_R + Math.sin(u * 9) * 0.25, py = y;
    // gaze: slightly ahead along the spiral and up the trunk
    let la = a + 0.75, lr = 2.2, ly = y + 1.6;
    // linger on features, drifting a little closer to them
    for (const [key, f] of Object.entries(OAK_FEATURES)) {
      const d = Math.abs(u - (f.u - 0.02));
      if (d < 0.1) {
        const w = Math.sin((1 - d / 0.1) * Math.PI / 2);
        const fr = key === 'kite' ? 8.5 : key === 'nest' ? 2.8 : 2.6;
        const fy = key === 'kite' ? f.y + 0.5 : f.y - 0.35;
        la = la * (1 - w) + (f.a + 0.18) * w;
        lr = lr * (1 - w) + fr * w;
        ly = ly * (1 - w) + fy * w;
        if (key !== 'kite') { pr -= 0.6 * w; py += (fy + 0.7 - py) * 0.4 * w; }
      }
    }
    pos.push([t, ...polar(a, pr, py)]);
    look.push([t, ...polar(la, lr, ly)]);
  }
  // drift out through the gap in the leaves to overlook the park
  pos.push([0.93, ...polar(aExit - 0.12, 11, 20.6)]);
  pos.push([1, ...polar(aExit - 0.05, 16, 21.2)]);
  look.push([0.93, ...polar(aExit, 40, 12)]);
  look.push([1, ...polar(aExit + 0.05, 60, 6)]);
  return { pos, look };
}

// ------------------------------------------------------------ all five scenes
const oak = oakKeys();

export const SCENES = [
  {
    key: 'fountain',
    title: 'The Fountain Gate',
    subtitle: 'Birds sip from the fountain as the evening sun spills through the gates.',
    pos: new KeyTrack([
      [0.00, 0, 2.4, 143], [0.10, 0, 2.1, 127], [0.24, 0.4, 1.95, 106], [0.36, 2.6, 1.8, 92.5],
      [0.48, 9.0, 1.7, 85], [0.58, 10.6, 1.55, 76.5], [0.68, 7.6, 1.5, 67.6], [0.78, -0.6, 1.6, 64.6],
      [0.88, -7.4, 1.7, 69], [1.00, -5.4, 1.65, 74.2],
    ]),
    look: new KeyTrack([
      [0.00, 0, 2.6, 110], [0.10, 0, 2.2, 92], [0.24, 0, 2.6, 78], [0.36, 0, 2.2, 76],
      [0.48, 3.4, 1.25, 76.8], [0.58, 4.4, 1.05, 75], [0.68, 2.6, 0.95, 72], [0.78, -3.6, 1.2, 71.5],
      [0.88, -11.6, 1.0, 77.5], [1.00, -12.4, 1.0, 79.2],
    ]),
  },
  {
    key: 'oak',
    title: 'The Great Oak',
    subtitle: 'Float up through the branches of the oldest tree in the park.',
    pos: new KeyTrack(oak.pos),
    look: new KeyTrack(oak.look),
  },
  {
    key: 'stream',
    title: 'The Babbling Stream',
    subtitle: 'Drift down to the water where fish dart and insects skim.',
    pos: new KeyTrack([
      [0.00, -37, 5.2, -21], [0.12, -31.5, 2.2, -26.8], [0.26, -27, 0.45, -30.2], [0.40, -22.2, 0.3, -30.8],
      [0.56, -17.6, 0.55, -29.2], [0.70, -12.6, 1.0, -27.8], [0.84, -8.4, 1.45, -26.6], [1.00, -6.6, 1.7, -24.2],
    ]),
    look: new KeyTrack([
      [0.00, -27, -0.4, -30], [0.12, -24, -0.6, -30.6], [0.26, -21, -0.62, -30.8], [0.40, -18.5, -0.55, -31],
      [0.56, -15.2, 0.6, -33.0], [0.70, -14.6, 0.7, -33.3], [0.84, -6, 0.3, -29.5], [1.00, -3.4, 0.7, -28.6],
    ]),
  },
  {
    key: 'glade',
    title: 'The Wildflower Glade',
    subtitle: 'Wind ripples through the flowers. Something is hunting…',
    pos: new KeyTrack([
      [0.00, 19, 2.8, -56], [0.14, 19.5, 1.8, -66], [0.28, 16.5, 1.6, -78], [0.44, 20.5, 1.65, -79.8],
      [0.58, 25, 1.7, -80.6], [0.70, 28.2, 1.7, -83.2], [0.82, 33, 1.75, -85.2], [1.00, 34.2, 1.8, -87.4],
    ]),
    look: new KeyTrack([
      [0.00, 20, 1.0, -70], [0.14, 14, 0.5, -82], [0.28, 12.5, 0.35, -84.6], [0.44, 17, 0.35, -85.4],
      [0.56, 22.5, 0.4, -86], [0.6, 25.5, 0.4, -92], [0.66, 27.5, 0.5, -103], [0.74, 30, 0.7, -97], [0.82, 38, 0.8, -91], [1.00, 40.5, 0.9, -92],
    ]),
  },
  {
    key: 'pond',
    title: 'The Duck Pond',
    subtitle: 'Ducks glide, a stone skips… and it’s time to go home.',
    // after t≈0.55 the camera follows the boy to the gate (see scenes.js)
    pos: new KeyTrack([
      [0.00, 62, 2.4, 2], [0.12, 71, 1.8, 7], [0.2, 81, 1.6, 15.5], [0.3, 84.5, 1.5, 21], [0.42, 86.5, 1.6, 23.5], [0.55, 88.5, 1.7, 25.5],
      [1.00, 123, 1.8, 30.4],
    ]),
    look: new KeyTrack([
      [0.00, 70, 0, 22], [0.12, 74, -0.1, 25], [0.22, 93.6, 1.0, 29.5], [0.30, 86, 0, 28.5], [0.38, 76, -0.2, 27],
      [0.47, 93.6, 1.0, 29.5], [0.55, 97, 1.0, 29.2], [1.00, 140, 1.4, 30.6],
    ]),
  },
];

/** Idle establishing shot: slow orbit above the park */
export function idlePose(time, outPos, outLook) {
  const a = time * 0.02 + 1.2;
  outPos.set(Math.cos(a) * 95, 42 + Math.sin(time * 0.05) * 4, 20 + Math.sin(a) * 95);
  outLook.set(0, 2, 15);
}
