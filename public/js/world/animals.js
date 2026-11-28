import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex } from './util.js';

/*
 * Cute, chibi-style animals: big heads, round bodies, stubby legs, glossy eyes with
 * white catchlights and a touch of rosy blush.
 */
const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const sph = (r, mat, ws = 14, hs = 10) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
  m.castShadow = false;
  return m;
};
const castAll = g => g.traverse(o => { if (o.isMesh && o.material !== blushMat && o.material !== hiMat) o.castShadow = true; });
const eyeMat = M('#140f0c', { roughness: 0.12 });
const hiMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const blushMat = new THREE.MeshBasicMaterial({ color: '#ff8a9a', transparent: true, opacity: 0.5, depthWrite: false });
const SG = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

/** Big glossy eye with two catchlights. `out` turns it toward the side (0 = straight ahead). */
function addEye(parent, x, y, z, r, out = 0.35) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = Math.atan2(Math.sign(x) * out, 1);
  const e = sph(r, eyeMat);
  e.scale.set(1, 1.12, 0.72);
  g.add(e);
  const h = new THREE.Mesh(SG(r * 0.36, 8, 6), hiMat);
  h.position.set(r * 0.3 * Math.sign(x || 1), r * 0.4, r * 0.56);
  g.add(h);
  const h2 = new THREE.Mesh(SG(r * 0.16, 6, 4), hiMat);
  h2.position.set(-r * 0.22 * Math.sign(x || 1), -r * 0.34, r * 0.62);
  g.add(h2);
  parent.add(g);
  return g;
}
function addBlush(parent, x, y, z, r, out = 0.6) {
  const b = new THREE.Mesh(SG(r, 10, 6), blushMat);
  b.scale.set(1, 0.62, 0.22);
  b.position.set(x, y, z);
  b.rotation.y = Math.atan2(Math.sign(x) * out, 1);
  b.renderOrder = 2;
  parent.add(b);
  return b;
}
/** little curved smile (u-shape) */
function addSmile(parent, x, y, z, r, mat = eyeMat, tube = 0.18) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * tube, 4, 12, Math.PI), mat);
  m.position.set(x, y, z);
  m.rotation.z = Math.PI;
  parent.add(m);
  return m;
}

// ------------------------------------------------------------ merged, vertex-coloured parts (few draw calls)
const VC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
const VCshiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 });
/** geometry helper: returns a non-indexed geometry with a baked colour */
function part(geo, color, { s = [1, 1, 1], r = [0, 0, 0], p = [0, 0, 0] } = {}) {
  geo.scale(...s);
  geo.rotateX(r[0]); geo.rotateY(r[1]); geo.rotateZ(r[2]);
  geo.translate(...p);
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** eye + catchlight as merged parts */
function eyeParts(x, y, z, r, out = 0.35) {
  const th = Math.atan2(Math.sign(x) * out, 1);
  const rot = (ox, oy, oz) => [x + ox * Math.cos(th) + oz * Math.sin(th), y + oy, z - ox * Math.sin(th) + oz * Math.cos(th)];
  const sx = Math.sign(x) || 1;
  return [
    part(SG(r, 10, 8), '#120d0a', { s: [1, 1.12, 0.72], r: [0, th, 0], p: [x, y, z] }),
    part(SG(r * 0.38, 6, 5), '#ffffff', { p: rot(r * 0.3 * sx, r * 0.4, r * 0.55) }),
    part(SG(r * 0.17, 5, 4), '#ffffff', { p: rot(-r * 0.22 * sx, -r * 0.34, r * 0.62) }),
  ];
}
function merged(parts, mat = VC, cast = false) {
  const m = new THREE.Mesh(mergeGeometries(parts), mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------ small songbird (sparrow / robin / blue tit / finch ...)
export const BIRD_STYLES = {
  sparrow: { back: '#8a6440', belly: '#e6d6b4', head: '#94704c', beak: '#3a3028', cheek: '#efe2c8' },
  robin: { back: '#7a6446', belly: '#f07a32', head: '#7a6446', beak: '#2a2420', cheek: '#f07a32' },
  bluetit: { back: '#7aa84e', belly: '#f6d84a', head: '#3f86dc', beak: '#222', cheek: '#ffffff' },
  finch: { back: '#946e4c', belly: '#f0a878', head: '#62749a', beak: '#9a8a7a', cheek: '#f0a878' },
  blackbird: { back: '#232328', belly: '#2c2c32', head: '#232328', beak: '#f2a422', cheek: '#232328' },
  kingfisher: { back: '#1d92e0', belly: '#f07c2e', head: '#1a80cc', beak: '#151515', cheek: '#f6f2ea', longBeak: true, shiny: true },
  pigeon: { back: '#9497a6', belly: '#a4a7b6', head: '#868a9c', beak: '#4a4a4a', cheek: '#6a9a80', neckSheen: true },
};
export class Bird {
  constructor(style = 'sparrow', scale = 1) {
    const s = BIRD_STYLES[style] ?? BIRD_STYLES.sparrow;
    const mat = s.shiny ? VCshiny : VC;
    const g = this.group = new THREE.Group();
    g.scale.setScalar(scale);
    const body = this.body = new THREE.Group();
    body.position.y = 0.052;
    g.add(body);
    const bodyParts = [
      part(SG(0.05, 14, 10), s.back, { s: [0.92, 0.86, 1.08] }),
      part(SG(0.046, 12, 8), s.belly, { s: [0.86, 0.8, 1.0], p: [0, -0.012, 0.014] }),
      part(new THREE.BoxGeometry(0.034, 0.006, 0.05), s.back, { r: [-0.45, 0, 0], p: [0, 0.022, -0.062] }),
      part(new THREE.CylinderGeometry(0.003, 0.003, 0.026, 4), '#e0956a', { p: [0.014, -0.042, 0.006] }),
      part(new THREE.CylinderGeometry(0.003, 0.003, 0.026, 4), '#e0956a', { p: [-0.014, -0.042, 0.006] }),
      part(SG(0.006, 6, 4), '#e0956a', { s: [1, 0.5, 1.6], p: [0.014, -0.055, 0.01] }),
      part(SG(0.006, 6, 4), '#e0956a', { s: [1, 0.5, 1.6], p: [-0.014, -0.055, 0.01] }),
    ];
    if (s.neckSheen) bodyParts.push(part(SG(0.032), '#6a9a80', { p: [0, 0.03, 0.036] }));
    body.add(merged(bodyParts, mat));
    this.tail = new THREE.Object3D();
    this.wings = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.04, 0.014, 0.0);
      pivot.add(merged([part(SG(0.036, 8, 6), s.back, { s: [0.28, 0.55, 1.1], p: [sx * 0.006, -0.004, -0.01] })], mat));
      body.add(pivot);
      this.wings.push(pivot);
    }
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 0.03, 0.04);
    body.add(neck);
    const headParts = [
      part(SG(0.04, 14, 10), s.head, { p: [0, 0.016, 0.01] }),
      part(SG(0.018, 8, 6), s.cheek, { p: [0.022, 0.004, 0.026] }),
      part(SG(0.018, 8, 6), s.cheek, { p: [-0.022, 0.004, 0.026] }),
      part(new THREE.ConeGeometry(0.009, s.longBeak ? 0.058 : 0.02, 8), s.beak, { r: [Math.PI / 2, 0, 0], p: [0, 0.01, s.longBeak ? 0.07 : 0.056] }),
      ...eyeParts(0.024, 0.024, 0.036, 0.0095, 0.9),
      ...eyeParts(-0.024, 0.024, 0.036, 0.0095, 0.9),
      part(SG(0.007, 6, 4), '#ff9aa6', { s: [1, 0.6, 0.4], p: [0.031, 0.008, 0.032] }),
      part(SG(0.007, 6, 4), '#ff9aa6', { s: [1, 0.6, 0.4], p: [-0.031, 0.008, 0.032] }),
    ];
    neck.add(merged(headParts, mat));
    this.phase = Math.random() * 10;
  }
  /** amount 0..1 of head lowered to drink/peck */
  peck(amount) {
    this.body.rotation.x = amount * 0.55;
    this.neck.rotation.x = amount * 0.6;
  }
  /** birds drink by dipping, then tipping the head back to swallow */
  drink(t) {
    const c = t % 3.2;
    let dip = 0, tip = 0;
    if (c < 0.5) dip = Math.sin((c / 0.5) * Math.PI * 0.5);
    else if (c < 0.9) dip = 1;
    else if (c < 1.3) dip = 1 - (c - 0.9) / 0.4;
    if (c > 1.3 && c < 2.2) tip = Math.sin(((c - 1.3) / 0.9) * Math.PI);
    this.body.rotation.x = dip * 0.6 - tip * 0.15;
    this.neck.rotation.x = dip * 0.7 - tip * 0.7;
  }
  flap(phase, amount = 1) {
    const a = Math.sin(phase) * 1.1 * amount;
    this.wings[0].rotation.z = -a - 0.1 * amount;
    this.wings[1].rotation.z = a + 0.1 * amount;
  }
  fold() { this.wings[0].rotation.z = 0; this.wings[1].rotation.z = 0; }
  /** bathing: rapid flutter + dunk */
  bathe(time) {
    const f = Math.sin(time * 30) * 0.7;
    this.wings[0].rotation.z = -Math.abs(f) - 0.3;
    this.wings[1].rotation.z = Math.abs(f) + 0.3;
    this.body.rotation.x = 0.3 + Math.sin(time * 6) * 0.15;
    this.body.rotation.z = Math.sin(time * 9) * 0.2;
  }
}

// ------------------------------------------------------------ pigeon
export class Pigeon extends Bird {
  constructor() { super('pigeon', 1.9); }
}

// ------------------------------------------------------------ hungry chick: a fluffy ball with a huge beak
export class Chick {
  constructor() {
    const g = this.group = new THREE.Group();
    const fluff = M('#a8946e', { roughness: 1 });
    const light = M('#d8c89a', { roughness: 1 });
    const body = sph(0.05, fluff);
    body.scale.set(1, 0.92, 1);
    body.position.y = 0.045;
    g.add(body);
    const belly = sph(0.04, light);
    belly.position.set(0, 0.036, 0.02);
    g.add(belly);
    for (const sx of [-1, 1]) {
      const w = sph(0.022, fluff, 8, 6);
      w.scale.set(0.4, 0.8, 1.1);
      w.position.set(sx * 0.047, 0.045, -0.004);
      w.rotation.z = sx * 0.3;
      g.add(w);
    }
    // neck pivot sits inside the body so the head never floats free
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 0.072, 0.004);
    g.add(neck);
    const head = sph(0.042, fluff);
    head.position.y = 0.026;
    neck.add(head);
    for (let i = 0; i < 5; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.03, 4), fluff);
      t.position.set((i - 2) * 0.008, 0.07, -0.008 + Math.abs(i - 2) * 0.003);
      t.rotation.z = (i - 2) * 0.35;
      neck.add(t);
    }
    addEye(neck, 0.022, 0.036, 0.03, 0.009, 0.9);
    addEye(neck, -0.022, 0.036, 0.03, 0.009, 0.9);
    addBlush(neck, 0.03, 0.02, 0.026, 0.008, 1.1);
    addBlush(neck, -0.03, 0.02, 0.026, 0.008, 1.1);
    const gape = M('#ffc030', { roughness: 0.4, emissive: '#b06000', emissiveIntensity: 0.2 });
    this.upper = new THREE.Group();
    this.upper.position.set(0, 0.024, 0.034);
    neck.add(this.upper);
    const ub = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.036, 8), gape);
    ub.rotation.x = Math.PI / 2; ub.position.z = 0.016; ub.scale.set(1.4, 1, 0.5);
    this.upper.add(ub);
    this.lower = new THREE.Group();
    this.lower.position.set(0, 0.02, 0.034);
    neck.add(this.lower);
    this.lower.add(ub.clone());
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.015, 12), M('#ff4a2a', { side: THREE.DoubleSide, emissive: '#c02000', emissiveIntensity: 0.35 }));
    mouth.position.set(0, 0.022, 0.042);
    this.mouthDisk = mouth;
    neck.add(mouth);
    this.seed = Math.random() * 10;
  }
  /** beg: amount 0..1 how frantic */
  beg(time, amount) {
    const t = time * (6 + this.seed * 0.3) + this.seed;
    const open = (0.35 + 0.35 * Math.max(0, Math.sin(t))) * amount;
    this.upper.rotation.x = -open;
    this.lower.rotation.x = open * 0.8;
    this.mouthDisk.scale.setScalar(0.2 + open * 1.2);
    this.neck.rotation.x = -0.7 * amount + Math.sin(t * 0.5) * 0.12;
    this.neck.position.y = 0.072 + amount * 0.012 + Math.max(0, Math.sin(t * 0.5)) * 0.01 * amount;
    this.neck.rotation.z = Math.sin(t * 0.37) * 0.2 * amount;
  }
}

// ------------------------------------------------------------ squirrel
export class Squirrel {
  constructor() {
    const g = this.group = new THREE.Group();
    const fur = M('#b25e2c', { roughness: 0.95 });
    const light = M('#f6e6cc', { roughness: 0.95 });
    const body = this.body = new THREE.Group();
    g.add(body);
    const torso = sph(0.07, fur);
    torso.scale.set(0.95, 1.1, 0.9);
    torso.position.y = 0.085;
    body.add(torso);
    const belly = sph(0.056, light);
    belly.scale.set(0.82, 1.05, 0.7);
    belly.position.set(0, 0.08, 0.03);
    body.add(belly);
    const haunch = sph(0.058, fur);
    haunch.scale.set(1.15, 0.7, 1.05);
    haunch.position.set(0, 0.04, -0.005);
    body.add(haunch);
    for (const sx of [-1, 1]) {
      const foot = sph(0.022, fur);
      foot.scale.set(0.8, 0.5, 1.6);
      foot.position.set(sx * 0.042, 0.01, 0.04);
      body.add(foot);
    }
    // big round head
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.185, 0.02);
    body.add(head);
    const skull = sph(0.058, fur);
    skull.scale.set(1, 0.95, 1.0);
    head.add(skull);
    const muzzle = sph(0.03, light);
    muzzle.scale.set(1.15, 0.85, 0.9);
    muzzle.position.set(0, -0.018, 0.045);
    head.add(muzzle);
    const nose = sph(0.009, M('#3a2018', { roughness: 0.3 }), 8, 6);
    nose.position.set(0, -0.006, 0.072);
    head.add(nose);
    addSmile(head, 0, -0.026, 0.07, 0.008);
    addEye(head, 0.026, 0.012, 0.045, 0.014, 0.5);
    addEye(head, -0.026, 0.012, 0.045, 0.014, 0.5);
    addBlush(head, 0.04, -0.012, 0.038, 0.011);
    addBlush(head, -0.04, -0.012, 0.038, 0.011);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 8), fur);
      ear.position.set(sx * 0.034, 0.058, -0.008);
      ear.rotation.z = -sx * 0.3;
      head.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.03, 6), M('#f2b8a0'));
      inner.position.set(sx * 0.034, 0.054, -0.0);
      inner.rotation.z = -sx * 0.3;
      head.add(inner);
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.026, 5), M('#8a3a1a'));
      tuft.position.set(sx * 0.042, 0.088, -0.008);
      tuft.rotation.z = -sx * 0.35;
      head.add(tuft);
    }
    // little paws holding an acorn
    this.arms = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(sx * 0.034, 0.128, 0.042);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.035, 3, 6), fur);
      fore.position.y = -0.018;
      a.add(fore);
      a.rotation.x = -1.1;
      body.add(a);
      this.arms.push(a);
    }
    const acorn = this.acorn = new THREE.Group();
    const nut = sph(0.017, M('#c49a44', { roughness: 0.35 }), 10, 8);
    nut.scale.set(1, 1.25, 1);
    acorn.add(nut);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), M('#6a4a2a', { roughness: 1 }));
    cup.position.y = 0.008;
    acorn.add(cup);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.012, 4), M('#6a4a2a'));
    stalk.position.y = 0.026;
    acorn.add(stalk);
    acorn.position.set(0, 0.15, 0.08);
    body.add(acorn);
    // big fluffy plume of a tail (overlapping puffs read as one soft shape)
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.04, -0.06);
    body.add(this.tail);
    this.tailSegs = [];
    let parent = this.tail;
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.Group();
      seg.position.y = i === 0 ? 0 : 0.03;
      const k = Math.sin((i / 8) * Math.PI * 0.85 + 0.25);
      const tm = M(i > 6 ? '#c87a3c' : '#b25e2c', { roughness: 1 });
      // two overlapping puffs per segment so the plume looks continuous
      for (const [dy, f] of [[0, 1], [0.015, 0.97]]) {
        const puff = sph((0.042 + k * 0.026) * f, tm, 12, 9);
        puff.scale.set(1.2, 1, 0.95);
        puff.position.y = dy;
        seg.add(puff);
      }
      parent.add(seg);
      this.tailSegs.push(seg);
      parent = seg;
    }
    castAll(g);
  }
  pose(time, { nibble = 1, alert = 0 } = {}) {
    const n = Math.sin(time * 14) * 0.5 + 0.5;
    this.head.rotation.x = 0.2 * nibble + n * 0.08 * nibble - alert * 0.3;
    this.head.rotation.y = Math.sin(time * 0.7) * 0.25 * alert;
    this.head.rotation.z = Math.sin(time * 0.5) * 0.08 * (1 - alert);
    this.arms.forEach(a => (a.rotation.x = -1.1 - n * 0.12 * nibble));
    this.acorn.position.y = 0.15 + n * 0.006 * nibble;
    this.acorn.rotation.y = time * 1.3;
    const flick = Math.pow(Math.max(0, Math.sin(time * 1.7)), 12);
    this.tailSegs.forEach((s, i) => {
      s.rotation.x = (i < 3 ? -0.55 : i < 6 ? 0.35 : 0.5) + Math.sin(time * 2 + i * 0.6) * 0.04 + flick * 0.25 * (i / 9);
    });
  }
  /** running on all fours (for dashing up the trunk) */
  run(time) {
    this.head.rotation.x = 0;
    this.arms.forEach((a, i) => (a.rotation.x = -0.4 + Math.sin(time * 20 + i * Math.PI) * 0.7));
    this.tailSegs.forEach((s, i) => (s.rotation.x = -0.35 + Math.sin(time * 10 + i) * 0.08));
  }
}

// ------------------------------------------------------------ fish
export class Fish {
  constructor(color = '#8a7a5a', size = 0.18) {
    const g = this.group = new THREE.Group();
    const tailGeo = () => {
      const t = new THREE.BufferGeometry();
      t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.24, -0.3, 0, -0.24, -0.3, 0, 0, 0, 0, -0.24, -0.3, 0, 0.24, -0.3], 3));
      t.computeVertexNormals();
      return t;
    };
    g.add(merged([
      part(SG(0.5, 14, 10), color, { s: [0.4, 0.5, 0.9] }),
      part(SG(0.46, 12, 8), '#f0e8d0', { s: [0.34, 0.34, 0.8], p: [0, -0.08, 0.02] }),
      part(tailGeo(), color, { s: [1, 0.5, 0.6], r: [Math.PI / 2 + 0.6, 0, 0], p: [0, 0.24, 0.05] }),
      ...eyeParts(0.15, 0.08, 0.3, 0.075, 1.6),
      ...eyeParts(-0.15, 0.08, 0.3, 0.075, 1.6),
      part(new THREE.TorusGeometry(0.05, 0.012, 4, 10, Math.PI), '#3a2018', { r: [0, 0, Math.PI], p: [0, -0.04, 0.44] }),
    ], VCshiny));
    this.tail = new THREE.Group();
    this.tail.position.z = -0.4;
    this.tail.add(merged([part(tailGeo(), color)], VCshiny));
    g.add(this.tail);
    g.scale.setScalar(size);
    this.phase = Math.random() * 10;
  }
  swim(time, speed = 1) {
    this.tail.rotation.y = Math.sin(time * (8 + speed * 10) + this.phase) * 0.5;
  }
}

// ------------------------------------------------------------ ducks
export class Duck {
  constructor(kind = 'drake') {
    const g = this.group = new THREE.Group();
    const duckling = kind === 'duckling';
    const s = duckling ? 0.45 : 1;
    const bodyCol = kind === 'drake' ? '#9a9a9a' : duckling ? '#f2d35a' : '#9a7650';
    const body = this.body = new THREE.Group();
    g.add(body);
    const bp = [part(SG(0.16, 16, 12), bodyCol, { s: duckling ? [0.85, 0.75, 1.0] : [0.82, 0.62, 1.2], p: [0, 0.04, 0] })];
    if (kind === 'drake') {
      bp.push(part(SG(0.12, 12, 8), '#7a4030', { p: [0, 0.06, 0.13] }));
      bp.push(part(SG(0.09, 10, 8), '#1a1a1a', { p: [0, 0.07, -0.18] }));
      bp.push(part(new THREE.TorusGeometry(0.02, 0.006, 4, 8, Math.PI * 1.5), '#1a1a1a', { p: [0, 0.14, -0.22] }));
      for (const sx of [-1, 1]) bp.push(part(new THREE.BoxGeometry(0.01, 0.025, 0.08), '#3a4ad0', { p: [sx * 0.125, 0.07, -0.04] }));
    } else if (!duckling) {
      for (let i = 0; i < 8; i++) bp.push(part(SG(0.04, 6, 5), '#6a5236', { s: [0.3, 0.6, 1], p: [(i % 2 ? 1 : -1) * 0.12, 0.06, -0.12 + i * 0.03] }));
    } else {
      for (const sx of [-1, 1]) bp.push(part(SG(0.06, 8, 6), '#e8c440', { s: [0.35, 0.6, 1], p: [sx * 0.12, 0.07, -0.02] }));
    }
    bp.push(part(new THREE.ConeGeometry(duckling ? 0.04 : 0.06, duckling ? 0.07 : 0.12, 6), kind === 'drake' ? '#dddddd' : bodyCol, { r: [-Math.PI / 2 - 0.7, 0, 0], p: [0, 0.1, duckling ? -0.16 : -0.22] }));
    body.add(merged(bp, VC, !duckling));
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 0.1, duckling ? 0.1 : 0.15);
    body.add(neck);
    const headCol = kind === 'drake' ? '#1d7040' : duckling ? '#f6da64' : '#8a6644';
    const hr = duckling ? 0.1 : 0.075;
    const np = [
      part(new THREE.CylinderGeometry(0.045, 0.06, 0.12, 10), kind === 'drake' ? '#1d5a32' : bodyCol, { r: [0.25, 0, 0], p: [0, 0.06, 0] }),
      part(SG(hr, 14, 12), headCol, { p: [0, 0.15, 0.03] }),
      part(new THREE.BoxGeometry(duckling ? 0.06 : 0.055, 0.02, duckling ? 0.065 : 0.08), kind === 'drake' ? '#f2d040' : duckling ? '#f59a3a' : '#e0943e', { r: [0.15, 0, 0], p: [0, 0.13, 0.03 + hr + 0.02] }),
      part(SG(0.028, 8, 6), kind === 'drake' ? '#f2d040' : duckling ? '#f59a3a' : '#e0943e', { s: [1, 0.35, 0.7], p: [0, 0.125, 0.03 + hr + 0.04] }),
      ...eyeParts(hr * 0.6, 0.17, 0.03 + hr * 0.62, hr * 0.2, 0.9),
      ...eyeParts(-hr * 0.6, 0.17, 0.03 + hr * 0.62, hr * 0.2, 0.9),
      part(SG(hr * 0.15, 6, 4), '#ff9aa6', { s: [1, 0.6, 0.4], p: [hr * 0.74, 0.135, 0.03 + hr * 0.55] }),
      part(SG(hr * 0.15, 6, 4), '#ff9aa6', { s: [1, 0.6, 0.4], p: [-hr * 0.74, 0.135, 0.03 + hr * 0.55] }),
    ];
    if (kind === 'drake') np.push(part(new THREE.TorusGeometry(0.05, 0.01, 6, 12), '#f4f4f0', { r: [Math.PI / 2 + 0.25, 0, 0], p: [0, 0.02, 0] }));
    if (duckling) np.push(part(new THREE.ConeGeometry(0.012, 0.04, 4), '#f6da64', { r: [-0.4, 0, 0], p: [0, 0.15 + hr, 0.02] }));
    neck.add(merged(np, kind === 'drake' ? VCshiny : VC, !duckling));
    g.scale.setScalar(s);
    this.phase = Math.random() * 10;
  }
  bob(time) {
    this.body.position.y = Math.sin(time * 1.8 + this.phase) * 0.008;
    this.body.rotation.z = Math.sin(time * 1.3 + this.phase) * 0.04;
    this.neck.rotation.x = Math.sin(time * 0.9 + this.phase) * 0.06;
  }
  /** tip up to feed, amount 0..1 */
  dabble(amount) {
    this.body.rotation.x = amount * 1.35;
    this.neck.rotation.x = amount * 0.4;
    this.body.position.y = -amount * 0.06;
  }
}

// ------------------------------------------------------------ fox: round, fluffy, stubby-legged, huge tail
function stubbyLeg(len, r, top, sock) {
  const pivot = new THREE.Group();
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.35, 3, 8), top);
  upper.position.y = -len * 0.25;
  pivot.add(upper);
  const knee = new THREE.Group();
  knee.position.y = -len * 0.5;
  pivot.add(knee);
  const lower = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.9, len * 0.25, 3, 8), sock);
  lower.position.y = -len * 0.2;
  knee.add(lower);
  const paw = sph(r * 1.15, sock, 10, 8);
  paw.scale.set(1, 0.7, 1.25);
  paw.position.set(0, -len * 0.46, r * 0.3);
  knee.add(paw);
  pivot.userData.knee = knee;
  return pivot;
}

export class Fox {
  constructor() {
    const g = this.group = new THREE.Group();
    const orange = M('#e06a22', { roughness: 0.85 });
    const white = M('#fbf3e6', { roughness: 0.9 });
    const dark = M('#3a2418', { roughness: 0.8 });
    this.baseY = 0.27;
    const body = this.body = new THREE.Group();
    body.position.y = this.baseY;
    g.add(body);
    const torso = sph(0.15, orange, 18, 14);
    torso.scale.set(0.88, 0.82, 1.35);
    body.add(torso);
    const chest = sph(0.11, white, 14, 10);
    chest.scale.set(0.9, 1.0, 0.8);
    chest.position.set(0, -0.02, 0.15);
    body.add(chest);
    // head: big and round with a short snout
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.13, 0.24);
    body.add(head);
    const skull = sph(0.13, orange, 18, 14);
    skull.scale.set(1.05, 0.95, 0.95);
    head.add(skull);
    for (const sx of [-1, 1]) {
      const cheek = sph(0.07, white, 12, 10);
      cheek.scale.set(1, 0.75, 0.8);
      cheek.position.set(sx * 0.07, -0.05, 0.06);
      head.add(cheek);
    }
    const muzzle = sph(0.055, white, 12, 10);
    muzzle.scale.set(1.0, 0.75, 1.15);
    muzzle.position.set(0, -0.045, 0.11);
    head.add(muzzle);
    const nose = sph(0.02, dark, 10, 8);
    nose.scale.set(1.2, 0.85, 1);
    nose.position.set(0, -0.03, 0.172);
    head.add(nose);
    const noseHi = new THREE.Mesh(SG(0.006, 6, 4), hiMat);
    noseHi.position.set(0.005, -0.022, 0.188);
    head.add(noseHi);
    addSmile(head, -0.012, -0.068, 0.15, 0.012, dark, 0.2);
    addSmile(head, 0.012, -0.068, 0.15, 0.012, dark, 0.2);
    addEye(head, 0.056, 0.012, 0.106, 0.03, 0.4);
    addEye(head, -0.056, 0.012, 0.106, 0.03, 0.4);
    addBlush(head, 0.09, -0.035, 0.085, 0.022);
    addBlush(head, -0.09, -0.035, 0.085, 0.022);
    this.ears = [];
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(sx * 0.072, 0.1, -0.01);
      ear.rotation.z = -sx * 0.28;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 12), orange);
      outer.position.y = 0.05;
      outer.scale.z = 0.55;
      ear.add(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 10), white);
      inner.position.set(0, 0.04, 0.014);
      inner.scale.z = 0.4;
      ear.add(inner);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.04, 10), dark);
      tip.position.y = 0.1;
      tip.scale.z = 0.55;
      ear.add(tip);
      head.add(ear);
      this.ears.push(ear);
    }
    // stubby legs with dark socks
    this.legs = [];
    for (const [x, z] of [[0.075, 0.13], [-0.075, 0.13], [0.08, -0.13], [-0.08, -0.13]]) {
      const l = stubbyLeg(0.2, 0.038, orange, dark);
      l.position.set(x, -0.06, z);
      body.add(l);
      this.legs.push(l);
    }
    // enormous fluffy tail with a white tip
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.04, -0.17);
    body.add(this.tail);
    // many overlapping puffs along a curve read as one smooth, fluffy brush
    const tailCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, -0.02), new THREE.Vector3(0, 0.02, -0.26), new THREE.Vector3(0, 0.24, -0.3));
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const r = 0.05 + 0.058 * Math.sin(Math.PI * Math.min(1, t * 1.05)) + (t > 0.9 ? -0.02 : 0);
      const p = sph(Math.max(0.03, r), t > 0.76 ? white : orange, 14, 10);
      p.position.copy(tailCurve.getPoint(t));
      this.tail.add(p);
    }
    castAll(g);
  }
  /** gait: phase radians, amount 0..1, crouch 0..1 */
  gait(phase, amount, crouch = 0) {
    const sw = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
    this.legs.forEach((l, i) => {
      const s = Math.sin(phase + sw[i]);
      l.rotation.x = s * 0.6 * amount - crouch * (i < 2 ? 0.4 : -0.2);
      l.userData.knee.rotation.x = (i < 2 ? -1 : 1) * (Math.max(0, Math.cos(phase + sw[i])) * 0.6 * amount + crouch * 0.7);
    });
    this.body.position.y = this.baseY - crouch * 0.1 + Math.abs(Math.sin(phase)) * 0.025 * amount;
    this.body.rotation.x = 0;
    this.tail.rotation.x = -0.15 + crouch * 0.45 + Math.sin(phase * 0.5) * 0.06;
    this.tail.rotation.y = Math.sin(phase * 0.5) * 0.18;
    this.head.rotation.x = crouch * 0.2;
    this.head.position.set(0, 0.13, 0.24);
  }
  /**
   * Stalking: belly low, head level and pushed forward, ears pricked, tail held low and
   * straight. Slow four-beat steps; when it freezes one front paw stays lifted.
   * phase: step cycle (radians), moving 0..1, pawLift 0..1, wiggle 0..1 (pre-chase bottom wiggle)
   */
  stalk(phase, moving, pawLift = 0, wiggle = 0, time = 0) {
    const offs = [0, 0.5, 0.75, 0.25];
    this.legs.forEach((l, i) => {
      const front = i < 2;
      const c = ((phase / (Math.PI * 2) + offs[i]) % 1 + 1) % 1;
      const lift = c < 0.25 ? Math.sin((c / 0.25) * Math.PI) * moving : 0;
      const drift = (c < 0.25 ? -1 + (c / 0.25) * 2 : 1 - ((c - 0.25) / 0.75) * 2) * 0.22 * moving;
      if (front) {
        l.rotation.x = -0.15 - drift - lift * 0.35;
        l.userData.knee.rotation.x = -0.75 - lift * 0.8;
      } else {
        l.rotation.x = 0.55 - drift * 0.8 - lift * 0.2;
        l.userData.knee.rotation.x = 0.95 + lift * 0.5;
      }
    });
    if (pawLift > 0) {
      const l = this.legs[0];
      l.rotation.x = l.rotation.x * (1 - pawLift) + -0.7 * pawLift;
      l.userData.knee.rotation.x = l.userData.knee.rotation.x * (1 - pawLift) + -1.6 * pawLift;
    }
    this.body.position.y = this.baseY - 0.1 + Math.sin(phase * 2) * 0.006 * moving;
    this.body.rotation.x = 0.05;
    this.body.rotation.z = Math.sin(time * 22) * 0.06 * wiggle;
    this.head.position.set(0, 0.075, 0.29);
    this.head.rotation.x = -0.1;
    this.ears.forEach(e => (e.rotation.x = 0.22));
    this.tail.rotation.x = -0.6;
    this.tail.rotation.y = Math.sin(time * 1.5) * 0.06 + Math.sin(time * 22) * 0.25 * wiggle;
  }
  /** full gallop */
  run(phase) {
    this.legs.forEach((l, i) => {
      const s = Math.sin(phase + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.35);
      l.rotation.x = s * 0.95;
      l.userData.knee.rotation.x = (i < 2 ? -1 : 1) * Math.max(0, -s) * 0.9;
    });
    this.body.position.y = this.baseY + Math.abs(Math.sin(phase)) * 0.06;
    this.body.rotation.x = Math.sin(phase) * 0.12;
    this.body.rotation.z = 0;
    this.head.position.set(0, 0.11, 0.26);
    this.head.rotation.x = -Math.sin(phase) * 0.1;
    this.ears.forEach(e => (e.rotation.x = -0.45));
    this.tail.rotation.x = -0.35 + Math.sin(phase) * 0.1;
    this.tail.rotation.y = 0;
  }
  pounce(k) {
    this.legs.forEach((l, i) => {
      l.rotation.x = i < 2 ? -1.1 + k * 0.6 : 0.9 - k * 0.4;
      l.userData.knee.rotation.x = 0.1;
    });
    this.body.rotation.x = -0.5 + k * 1.0;
    this.head.rotation.x = 0.3 + k * 0.3;
    this.tail.rotation.x = 0.3;
  }
}

// ------------------------------------------------------------ rabbit
export class Rabbit {
  constructor() {
    const g = this.group = new THREE.Group();
    const fur = M('#9a8068', { roughness: 0.95 });
    const light = M('#f6eee2', { roughness: 0.95 });
    const pink = M('#f2a8a8', { roughness: 0.8 });
    const body = this.body = new THREE.Group();
    g.add(body);
    const torso = sph(0.105, fur, 16, 12);
    torso.scale.set(0.95, 0.92, 1.08);
    torso.position.set(0, 0.1, -0.01);
    body.add(torso);
    const belly = sph(0.08, light, 12, 10);
    belly.scale.set(0.85, 0.9, 0.7);
    belly.position.set(0, 0.09, 0.05);
    body.add(belly);
    const tail = sph(0.042, light, 10, 8);
    tail.position.set(0, 0.11, -0.115);
    body.add(tail);
    for (const sx of [-1, 1]) {
      const foot = sph(0.04, fur, 10, 8);
      foot.scale.set(0.65, 0.4, 1.6);
      foot.position.set(sx * 0.07, 0.016, 0.01);
      body.add(foot);
      const paw = sph(0.022, light, 8, 6);
      paw.scale.set(0.9, 0.7, 1.2);
      paw.position.set(sx * 0.035, 0.018, 0.085);
      body.add(paw);
    }
    // big round head
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.2, 0.08);
    body.add(head);
    const skull = sph(0.08, fur, 16, 12);
    skull.scale.set(1.02, 0.95, 0.98);
    head.add(skull);
    for (const sx of [-1, 1]) {
      const puff = sph(0.028, light, 10, 8);
      puff.position.set(sx * 0.02, -0.03, 0.066);
      head.add(puff);
    }
    this.nose = sph(0.011, M('#e07a8a', { roughness: 0.4 }), 8, 6);
    this.nose.scale.set(1.3, 0.9, 1);
    this.nose.position.set(0, -0.012, 0.085);
    head.add(this.nose);
    addEye(head, 0.04, 0.014, 0.06, 0.02, 0.55);
    addEye(head, -0.04, 0.014, 0.06, 0.02, 0.55);
    addBlush(head, 0.058, -0.022, 0.05, 0.015);
    addBlush(head, -0.058, -0.022, 0.05, 0.015);
    this.ears = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.03, 0.06, -0.015);
      const ear = sph(0.03, fur, 10, 8);
      ear.scale.set(0.8, 2.9, 0.42);
      ear.position.y = 0.08;
      pivot.add(ear);
      const inner = sph(0.02, pink, 8, 6);
      inner.scale.set(0.7, 2.7, 0.2);
      inner.position.set(0, 0.08, 0.008);
      pivot.add(inner);
      head.add(pivot);
      this.ears.push(pivot);
    }
    this.legs = [];
    castAll(g);
  }
  pose(time, { nibble = 0, alert = 0, hop = 0 }) {
    this.nose.position.y = -0.012 + Math.sin(time * 18) * 0.0025;
    this.head.rotation.x = nibble * 0.55 - alert * 0.2;
    this.head.position.y = 0.2 - nibble * 0.05 + alert * 0.045;
    this.body.rotation.x = -alert * 0.3 + hop * Math.sin(time * 16) * 0.35;
    this.ears.forEach((e, i) => {
      e.rotation.x = 0.45 - alert * 0.5 + nibble * 0.2;
      // one ear flops a little when relaxed — extra cute
      e.rotation.z = (i ? -1 : 1) * (0.22 - alert * 0.18) + (i ? -0.35 : 0) * (1 - alert) + Math.sin(time * 3 + i) * 0.05 * (1 - alert);
    });
  }
}

// ------------------------------------------------------------ insects
function wingTex(draw) { return canvasTex(64, 64, draw); }
const dragonWing = wingTex((c, w) => {
  c.clearRect(0, 0, w, w);
  c.fillStyle = 'rgba(220,240,255,0.35)';
  c.beginPath(); c.ellipse(w / 2, w / 2, w * 0.48, w * 0.16, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(80,90,110,0.5)'; c.lineWidth = 0.6;
  for (let i = 0; i < 10; i++) { c.beginPath(); c.moveTo(4 + i * 6, w * 0.38); c.lineTo(6 + i * 6, w * 0.62); c.stroke(); }
  c.fillStyle = 'rgba(40,40,60,0.7)'; c.fillRect(w * 0.88, w * 0.45, 4, 4);
});
export class Dragonfly {
  constructor(color = '#2a7ad8') {
    const g = this.group = new THREE.Group();
    const bm = M(color, { metalness: 0.5, roughness: 0.3, emissive: color, emissiveIntensity: 0.15 });
    const abd = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.07, 5), bm);
    abd.rotation.x = Math.PI / 2; abd.position.z = -0.04;
    g.add(abd);
    const th = sph(0.01, bm, 6, 5); th.scale.set(1, 1, 1.5); g.add(th);
    const head = sph(0.009, M('#3a5a3a', { metalness: 0.5, roughness: 0.2 }), 6, 5); head.position.z = 0.016; head.scale.x = 1.5; g.add(head);
    this.wings = [];
    const wm = new THREE.MeshBasicMaterial({ map: dragonWing, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    for (const [x, z] of [[1, 0.006], [-1, 0.006], [1, -0.008], [-1, -0.008]]) {
      const p = new THREE.Group();
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.016), wm);
      w.rotation.x = -Math.PI / 2;
      w.position.x = x * 0.028;
      p.add(w);
      p.position.z = z;
      p.userData.side = x;
      g.add(p);
      this.wings.push(p);
    }
  }
  flap(time) {
    this.wings.forEach((w, i) => (w.rotation.z = w.userData.side * Math.sin(time * 70 + (i > 1 ? 1.4 : 0)) * 0.5));
  }
}

const BUTTERFLY_TEX = {
  orangetip: wingTex((c, w) => {
    c.clearRect(0, 0, w, w);
    c.fillStyle = '#fbfaf2'; c.beginPath(); c.ellipse(w * 0.5, w * 0.4, w * 0.45, w * 0.36, 0.3, 0, 7); c.fill();
    c.fillStyle = '#ff8a1a'; c.beginPath(); c.ellipse(w * 0.75, w * 0.3, w * 0.22, w * 0.2, 0.3, 0, 7); c.fill();
    c.fillStyle = '#222'; c.beginPath(); c.arc(w * 0.92, w * 0.22, 3, 0, 7); c.fill();
  }),
  white: wingTex((c, w) => {
    c.clearRect(0, 0, w, w);
    c.fillStyle = '#fafaf0'; c.beginPath(); c.ellipse(w * 0.5, w * 0.4, w * 0.45, w * 0.36, 0.3, 0, 7); c.fill();
    c.fillStyle = '#333'; c.beginPath(); c.arc(w * 0.6, w * 0.45, 3, 0, 7); c.fill();
    c.fillStyle = 'rgba(60,60,60,0.7)'; c.beginPath(); c.ellipse(w * 0.86, w * 0.25, 6, 4, 0.3, 0, 7); c.fill();
  }),
  peacock: wingTex((c, w) => {
    c.clearRect(0, 0, w, w);
    c.fillStyle = '#9a2a1e'; c.beginPath(); c.ellipse(w * 0.5, w * 0.4, w * 0.45, w * 0.36, 0.3, 0, 7); c.fill();
    c.fillStyle = '#2a2a6a'; c.beginPath(); c.arc(w * 0.78, w * 0.3, 8, 0, 7); c.fill();
    c.fillStyle = '#f0d060'; c.beginPath(); c.arc(w * 0.78, w * 0.3, 4, 0, 7); c.fill();
  }),
  blue: wingTex((c, w) => {
    c.clearRect(0, 0, w, w);
    c.fillStyle = '#6aa8f0'; c.beginPath(); c.ellipse(w * 0.5, w * 0.4, w * 0.42, w * 0.34, 0.3, 0, 7); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  }),
};
export class Butterfly {
  constructor(kind = 'orangetip', size = 1) {
    const g = this.group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: BUTTERFLY_TEX[kind], transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
    this.wings = [];
    for (const sx of [-1, 1]) {
      const p = new THREE.Group();
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), mat);
      w.rotation.x = -Math.PI / 2;
      w.position.x = sx * 0.025;
      w.scale.x = sx;
      p.add(w);
      g.add(p);
      this.wings.push(p);
    }
    // fuzzy round body, little head and curly antennae
    g.add(merged([
      part(new THREE.CapsuleGeometry(0.0045, 0.024, 3, 6), '#3a3030', { r: [Math.PI / 2, 0, 0] }),
      part(SG(0.0065, 8, 6), '#3a3030', { p: [0, 0.001, 0.017] }),
      part(new THREE.CylinderGeometry(0.0007, 0.0007, 0.02, 3), '#2a2020', { r: [-0.9, 0, 0.35], p: [0.004, 0.008, 0.024] }),
      part(new THREE.CylinderGeometry(0.0007, 0.0007, 0.02, 3), '#2a2020', { r: [-0.9, 0, -0.35], p: [-0.004, 0.008, 0.024] }),
      part(SG(0.0022, 5, 4), '#2a2020', { p: [0.008, 0.014, 0.031] }),
      part(SG(0.0022, 5, 4), '#2a2020', { p: [-0.008, 0.014, 0.031] }),
    ]));
    g.scale.setScalar(size);
    this.phase = Math.random() * 10;
  }
  flap(time) {
    const a = Math.sin(time * 18 + this.phase) * 1.1 + 0.3;
    this.wings[0].rotation.z = a;
    this.wings[1].rotation.z = -a;
  }
}

export class WaterStrider {
  constructor() {
    const g = this.group = new THREE.Group();
    const parts = [part(new THREE.CapsuleGeometry(0.004, 0.02, 2, 4), '#2a2a22', { r: [Math.PI / 2, 0, 0], p: [0, 0.01, 0] })];
    for (const [a, l] of [[0.5, 0.04], [-0.5, 0.04], [1.4, 0.06], [-1.4, 0.06], [2.4, 0.06], [-2.4, 0.06]]) {
      parts.push(part(new THREE.CylinderGeometry(0.0012, 0.0012, l, 3), '#2a2a22', { r: [0, a + Math.PI / 2, Math.PI / 2], p: [Math.sin(a) * l * 0.5, 0.006, Math.cos(a) * l * 0.5] }));
    }
    g.add(merged(parts));
  }
}

// ------------------------------------------------------------ sleepy puppy curled up by the bench
export class Dog {
  constructor() {
    const g = this.group = new THREE.Group();
    const fur = M('#e6d2ae', { roughness: 1 });
    const dark = M('#9a7250', { roughness: 1 });
    const body = this.body = sph(0.15, fur, 18, 12);
    body.scale.set(1.0, 0.62, 1.3);
    body.position.y = 0.095;
    g.add(body);
    const patch = sph(0.09, dark, 12, 10);
    patch.scale.set(1, 0.55, 1.2);
    patch.position.set(0.05, 0.15, -0.06);
    g.add(patch);
    // round head resting on its paws
    const head = this.head = new THREE.Group();
    head.position.set(0.01, 0.1, 0.21);
    g.add(head);
    const skull = sph(0.1, fur, 16, 12);
    skull.scale.set(1.05, 0.92, 1);
    head.add(skull);
    const eyePatch = sph(0.045, dark, 10, 8);
    eyePatch.scale.set(1, 1, 0.5);
    eyePatch.position.set(0.04, 0.02, 0.075);
    head.add(eyePatch);
    const muzzle = sph(0.05, M('#f6ecd8', { roughness: 1 }), 12, 10);
    muzzle.scale.set(1.1, 0.8, 1);
    muzzle.position.set(0, -0.035, 0.08);
    head.add(muzzle);
    const nose = sph(0.019, M('#1a1414', { roughness: 0.25 }), 10, 8);
    nose.scale.set(1.25, 0.85, 1);
    nose.position.set(0, -0.02, 0.128);
    head.add(nose);
    const nh = new THREE.Mesh(SG(0.005, 6, 4), hiMat);
    nh.position.set(0.005, -0.012, 0.142);
    head.add(nh);
    addSmile(head, 0, -0.058, 0.115, 0.012, M('#3a2a22'), 0.22);
    for (const sx of [-1, 1]) {
      // floppy ears
      const ear = sph(0.045, dark, 10, 8);
      ear.scale.set(0.45, 1.1, 0.85);
      ear.position.set(sx * 0.095, -0.005, 0.0);
      ear.rotation.z = sx * 0.35;
      head.add(ear);
      // sleeping eyes: little happy curves
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 4, 10, Math.PI), M('#2a2018'));
      lid.position.set(sx * 0.04, 0.012, 0.09);
      lid.rotation.z = Math.PI;
      lid.rotation.y = sx * 0.3;
      head.add(lid);
      addBlush(head, sx * 0.065, -0.022, 0.07, 0.016);
      const paw = sph(0.036, fur, 10, 8);
      paw.scale.set(0.85, 0.55, 1.5);
      paw.position.set(sx * 0.06, 0.022, 0.25);
      g.add(paw);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.013, 6, 16), M('#d0383a'));
    collar.position.set(0.01, 0.1, 0.15);
    collar.rotation.x = 0.35;
    g.add(collar);
    const tag = sph(0.014, M('#f0c040', { metalness: 0.8, roughness: 0.2 }), 8, 6);
    tag.position.set(0.01, 0.03, 0.18);
    g.add(tag);
    this.tail = new THREE.Group();
    this.tail.position.set(0.05, 0.12, -0.18);
    const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.08, 3, 6), fur);
    t.position.y = 0.05;
    this.tail.add(t);
    this.tail.rotation.set(-1.1, 0, -0.6);
    g.add(this.tail);
    this.zzz = [];
    castAll(g);
  }
  update(time) {
    const breath = Math.sin(time * 1.3) * 0.5 + 0.5;
    this.body.scale.y = 0.62 + breath * 0.04;
    this.head.rotation.z = Math.sin(time * 0.3) * 0.04;
    this.head.position.y = 0.1 + breath * 0.006;
    const wag = Math.pow(Math.max(0, Math.sin(time * 0.35)), 20);
    this.tail.rotation.z = -0.6 + Math.sin(time * 14) * 0.6 * wag;
  }
}

// ------------------------------------------------------------ frog on a lily pad
export class Frog {
  constructor() {
    const g = this.group = new THREE.Group();
    const green = M('#6aaa3a', { roughness: 0.5 });
    const cream = M('#f0eab0', { roughness: 0.6 });
    const body = sph(0.07, green, 16, 12);
    body.scale.set(1.15, 0.72, 1.0);
    body.position.y = 0.045;
    g.add(body);
    const belly = sph(0.055, cream, 12, 10);
    belly.scale.set(1.0, 0.6, 0.8);
    belly.position.set(0, 0.032, 0.02);
    g.add(belly);
    this.throat = sph(0.026, cream, 10, 8);
    this.throat.scale.set(1, 0.8, 1);
    this.throat.position.set(0, 0.018, 0.048);
    g.add(this.throat);
    for (const sx of [-1, 1]) {
      // bulging eyes on top of the head
      const bump = sph(0.03, green, 12, 10);
      bump.position.set(sx * 0.038, 0.085, 0.03);
      g.add(bump);
      addEye(g, sx * 0.04, 0.09, 0.05, 0.02, 0.35);
      addBlush(g, sx * 0.058, 0.05, 0.05, 0.014);
      const leg = sph(0.035, green, 10, 8);
      leg.scale.set(0.7, 0.5, 1.4);
      leg.position.set(sx * 0.07, 0.02, -0.02);
      g.add(leg);
      const foot = sph(0.018, green, 8, 6);
      foot.scale.set(1.2, 0.4, 1);
      foot.position.set(sx * 0.04, 0.006, 0.07);
      g.add(foot);
    }
    addSmile(g, 0, 0.072, 0.066, 0.022, M('#2a4a1a'), 0.16);
    castAll(g);
  }
  update(time) {
    this.throat.scale.setScalar(1 + Math.pow(Math.max(0, Math.sin(time * 1.7)), 8) * 0.8);
  }
}
