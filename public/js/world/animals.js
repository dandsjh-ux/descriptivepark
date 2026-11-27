import * as THREE from 'three';
import { canvasTex } from './util.js';

const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const sph = (r, mat, ws = 12, hs = 10) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
  m.castShadow = true;
  return m;
};
const eyeMat = M('#111', { roughness: 0.15 });

// ------------------------------------------------------------ small songbird (sparrow / robin / blue tit / finch)
export const BIRD_STYLES = {
  sparrow: { back: '#7a5a3c', belly: '#d8c8a8', head: '#8a6a48', beak: '#3a3028', cheek: '#c8b8a0' },
  robin: { back: '#6e5a40', belly: '#e0702a', head: '#6e5a40', beak: '#2a2420', cheek: '#e0702a' },
  bluetit: { back: '#6e9a4a', belly: '#f0d040', head: '#3a7ad0', beak: '#222', cheek: '#ffffff' },
  finch: { back: '#8a6a4a', belly: '#e8a070', head: '#5a6a8a', beak: '#9a8a7a', cheek: '#e8a070' },
  blackbird: { back: '#1e1e22', belly: '#26262a', head: '#1e1e22', beak: '#f0a020', cheek: '#1e1e22' },
};
export class Bird {
  constructor(style = 'sparrow', scale = 1) {
    const s = BIRD_STYLES[style] ?? BIRD_STYLES.sparrow;
    const g = this.group = new THREE.Group();
    g.scale.setScalar(scale);
    const body = this.body = new THREE.Group();
    body.position.y = 0.055;
    g.add(body);
    const torso = sph(0.05, M(s.back));
    torso.scale.set(0.85, 0.8, 1.25);
    body.add(torso);
    const belly = sph(0.046, M(s.belly));
    belly.scale.set(0.8, 0.72, 1.1);
    belly.position.set(0, -0.012, 0.012);
    body.add(belly);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.006, 0.07), M(s.back));
    tail.position.set(0, 0.012, -0.075);
    tail.rotation.x = -0.35;
    body.add(tail);
    this.tail = tail;
    // wings
    this.wings = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.036, 0.016, 0.0);
      const w = sph(0.04, M(s.back));
      w.scale.set(0.25, 0.5, 1.2);
      w.position.set(sx * 0.008, -0.005, -0.012);
      pivot.add(w);
      body.add(pivot);
      this.wings.push(pivot);
    }
    // head
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 0.03, 0.045);
    body.add(neck);
    const head = sph(0.032, M(s.head));
    head.position.set(0, 0.012, 0.012);
    neck.add(head);
    const cheekL = sph(0.016, M(s.cheek)); cheekL.position.set(0.02, 0.004, 0.022); neck.add(cheekL);
    const cheekR = cheekL.clone(); cheekR.position.x = -0.02; neck.add(cheekR);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.026, 6), M(s.beak, { roughness: 0.4 }));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.008, 0.052);
    neck.add(beak);
    for (const sx of [-1, 1]) {
      const e = sph(0.0055, eyeMat, 6, 5);
      e.position.set(sx * 0.024, 0.02, 0.03);
      neck.add(e);
    }
    // legs
    const legM = M('#a07a60');
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 4), legM);
      l.position.set(sx * 0.015, 0.012, 0.005);
      g.add(l);
    }
    this.phase = Math.random() * 10;
  }
  /** amount 0..1 of head lowered to drink/peck */
  peck(amount) {
    this.body.rotation.x = amount * 0.55;
    this.neck.rotation.x = amount * 0.6;
    this.tail.rotation.x = -0.35 - amount * 0.3;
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
  constructor() {
    super('sparrow', 1.9);
    const grey = M('#8d8f9c');
    this.group.traverse(o => { if (o.isMesh && o.material !== eyeMat) o.material = grey; });
    const neck = sph(0.03, M('#5c7a6a', { metalness: 0.4, roughness: 0.4 }));
    neck.scale.set(1, 1, 0.9);
    neck.position.set(0, 0.0, 0.0);
    this.neck.add(neck);
    const beak = this.neck.children.find(c => c.geometry?.type === 'ConeGeometry');
    if (beak) beak.material = M('#3a3a3a');
    // wing bars
    for (const w of this.wings) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.05), M('#3a3a44'));
      bar.position.set(0, 0.01, -0.02);
      w.add(bar);
    }
  }
}

// ------------------------------------------------------------ hungry chick
export class Chick {
  constructor() {
    const g = this.group = new THREE.Group();
    const fluff = M('#8a7a62', { roughness: 1 });
    const body = sph(0.045, fluff);
    body.scale.set(1, 0.9, 1.05);
    body.position.y = 0.035;
    g.add(body);
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 0.06, 0.01);
    g.add(neck);
    const head = sph(0.032, fluff);
    head.position.y = 0.03;
    neck.add(head);
    // fuzzy tufts
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.025, 3), fluff);
      t.position.set((i - 1.5) * 0.008, 0.065, -0.004);
      t.rotation.z = (i - 1.5) * 0.3;
      neck.add(t);
    }
    const gape = M('#ffb020', { roughness: 0.4, emissive: '#b04000', emissiveIntensity: 0.15 });
    this.upper = new THREE.Group();
    this.upper.position.set(0, 0.035, 0.022);
    neck.add(this.upper);
    const ub = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 6), gape);
    ub.rotation.x = Math.PI / 2; ub.position.z = 0.018; ub.scale.set(1.3, 1, 0.45);
    this.upper.add(ub);
    this.lower = new THREE.Group();
    this.lower.position.set(0, 0.03, 0.022);
    neck.add(this.lower);
    const lb = ub.clone();
    this.lower.add(lb);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10), M('#ff5a20', { side: THREE.DoubleSide, emissive: '#c02000', emissiveIntensity: 0.3 }));
    mouth.position.set(0, 0.032, 0.03);
    this.mouthDisk = mouth;
    neck.add(mouth);
    for (const sx of [-1, 1]) {
      const e = sph(0.005, eyeMat, 6, 5);
      e.position.set(sx * 0.02, 0.045, 0.02);
      neck.add(e);
    }
    this.seed = Math.random() * 10;
  }
  /** beg: amount 0..1 how frantic */
  beg(time, amount) {
    const t = time * (6 + this.seed * 0.3) + this.seed;
    const open = (0.35 + 0.35 * Math.max(0, Math.sin(t))) * amount;
    this.upper.rotation.x = -open;
    this.lower.rotation.x = open * 0.8;
    this.mouthDisk.scale.setScalar(0.2 + open * 1.2);
    this.neck.rotation.x = -0.9 * amount + Math.sin(t * 0.5) * 0.15;
    this.neck.position.y = 0.06 + amount * 0.025 + Math.max(0, Math.sin(t * 0.5)) * 0.015 * amount;
    this.neck.rotation.z = Math.sin(t * 0.37) * 0.2 * amount;
  }
}

// ------------------------------------------------------------ squirrel
export class Squirrel {
  constructor() {
    const g = this.group = new THREE.Group();
    const fur = M('#a3552a', { roughness: 0.95 });
    const light = M('#f2e0c4', { roughness: 0.95 });
    const body = this.body = new THREE.Group();
    g.add(body);
    // sitting upright body
    const torso = sph(0.07, fur);
    torso.scale.set(0.9, 1.25, 0.9);
    torso.position.y = 0.09;
    body.add(torso);
    const belly = sph(0.058, light);
    belly.scale.set(0.8, 1.15, 0.7);
    belly.position.set(0, 0.085, 0.028);
    body.add(belly);
    const haunch = sph(0.06, fur);
    haunch.scale.set(1.1, 0.7, 1.1);
    haunch.position.set(0, 0.04, -0.01);
    body.add(haunch);
    for (const sx of [-1, 1]) {
      const foot = sph(0.022, fur);
      foot.scale.set(0.8, 0.5, 1.8);
      foot.position.set(sx * 0.04, 0.01, 0.04);
      body.add(foot);
    }
    // head
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.19, 0.02);
    body.add(head);
    const skull = sph(0.045, fur);
    skull.scale.set(0.95, 0.95, 1.15);
    head.add(skull);
    const muzzle = sph(0.026, light);
    muzzle.position.set(0, -0.012, 0.04);
    head.add(muzzle);
    const nose = sph(0.008, M('#2a1a14'), 6, 5);
    nose.position.set(0, -0.005, 0.064);
    head.add(nose);
    for (const sx of [-1, 1]) {
      const e = sph(0.009, eyeMat, 8, 6);
      e.position.set(sx * 0.03, 0.01, 0.03);
      head.add(e);
      const ring = sph(0.012, light, 8, 6);
      ring.position.set(sx * 0.029, 0.01, 0.027);
      ring.scale.set(1, 1, 0.5);
      head.add(ring);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 5), fur);
      ear.position.set(sx * 0.026, 0.05, -0.008);
      ear.rotation.z = -sx * 0.25;
      head.add(ear);
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.025, 4), M('#7a3a1a'));
      tuft.position.set(sx * 0.03, 0.08, -0.008);
      head.add(tuft);
    }
    // arms holding an acorn
    this.arms = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(sx * 0.035, 0.13, 0.04);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.045, 3, 6), fur);
      fore.position.y = -0.02;
      a.add(fore);
      a.rotation.x = -1.1;
      body.add(a);
      this.arms.push(a);
    }
    const acorn = this.acorn = new THREE.Group();
    const nut = sph(0.016, M('#b08a3a', { roughness: 0.4 }), 8, 6);
    nut.scale.set(1, 1.3, 1);
    acorn.add(nut);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), M('#6a4a2a', { roughness: 1 }));
    cup.position.y = 0.008;
    acorn.add(cup);
    acorn.position.set(0, 0.155, 0.075);
    body.add(acorn);
    // big bushy S-curved tail
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.04, -0.06);
    body.add(this.tail);
    this.tailSegs = [];
    let parent = this.tail;
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.Group();
      seg.position.y = i === 0 ? 0 : 0.034;
      const puff = sph(0.034 + Math.sin((i / 8) * Math.PI) * 0.018, M(i > 6 ? '#b8682e' : '#a3552a', { roughness: 1 }), 8, 6);
      puff.scale.set(1.15, 1, 0.9);
      seg.add(puff);
      parent.add(seg);
      this.tailSegs.push(seg);
      parent = seg;
    }
  }
  pose(time, { nibble = 1, alert = 0 } = {}) {
    const n = Math.sin(time * 14) * 0.5 + 0.5;
    this.head.rotation.x = 0.25 * nibble + n * 0.08 * nibble - alert * 0.3;
    this.head.rotation.y = Math.sin(time * 0.7) * 0.25 * alert;
    this.arms.forEach(a => (a.rotation.x = -1.1 - n * 0.12 * nibble));
    this.acorn.position.y = 0.155 + n * 0.006 * nibble;
    this.acorn.rotation.y = time * 1.3;
    // tail S-curve with flicks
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
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), M(color, { roughness: 0.35, metalness: 0.25 }));
    body.scale.set(0.32, 0.42, 1);
    body.castShadow = false;
    g.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 6), M('#e8e0c8', { roughness: 0.4, metalness: 0.2 }));
    belly.scale.set(0.28, 0.3, 0.9);
    belly.position.y = -0.07;
    g.add(belly);
    this.tail = new THREE.Group();
    this.tail.position.z = -0.45;
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), M(color));
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.22, -0.3, 0, -0.22, -0.3], 3));
    tailGeo.computeVertexNormals();
    const tm = new THREE.Mesh(tailGeo, M(color, { side: THREE.DoubleSide }));
    this.tail.add(tm, fin);
    g.add(this.tail);
    const dorsal = new THREE.Mesh(tailGeo, M(color, { side: THREE.DoubleSide }));
    dorsal.scale.set(1, 0.5, 0.6);
    dorsal.rotation.x = Math.PI / 2 + 0.6;
    dorsal.position.set(0, 0.2, 0.05);
    g.add(dorsal);
    for (const sx of [-1, 1]) {
      const e = sph(0.045, eyeMat, 6, 5);
      e.position.set(sx * 0.12, 0.06, 0.32);
      g.add(e);
    }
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
    const s = duckling ? 0.42 : 1;
    const bodyCol = kind === 'drake' ? '#8a8a8a' : duckling ? '#d8b85a' : '#8a6a4a';
    const body = this.body = new THREE.Group();
    g.add(body);
    const hull = sph(0.16, M(bodyCol, { roughness: 0.9 }), 14, 10);
    hull.scale.set(0.8, 0.62, 1.25);
    hull.position.y = 0.04;
    body.add(hull);
    if (kind === 'drake') {
      const breast = sph(0.12, M('#6a3a2a'), 12, 8);
      breast.position.set(0, 0.06, 0.13);
      body.add(breast);
      const rear = sph(0.09, M('#1a1a1a'), 10, 8);
      rear.position.set(0, 0.07, -0.18);
      body.add(rear);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 4, 8, Math.PI * 1.5), M('#1a1a1a'));
      curl.position.set(0, 0.14, -0.22);
      body.add(curl);
      const spec = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.025, 0.08), M('#3a4ad0', { emissive: '#101860' }));
      for (const sx of [-1, 1]) { const sp = spec.clone(); sp.position.set(sx * 0.125, 0.07, -0.04); body.add(sp); }
    } else if (!duckling) {
      // mottled hen: darker scallops
      for (let i = 0; i < 8; i++) {
        const sc = sph(0.04, M('#5a442e', { roughness: 1 }), 6, 5);
        sc.scale.set(0.3, 0.6, 1);
        sc.position.set((i % 2 ? 1 : -1) * 0.12, 0.06, -0.12 + i * 0.03);
        body.add(sc);
      }
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 6), M(kind === 'drake' ? '#ddd' : bodyCol));
    tail.rotation.x = -Math.PI / 2 - 0.6;
    tail.position.set(0, 0.1, -0.22);
    body.add(tail);
    // neck & head
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 0.1, 0.15);
    body.add(neck);
    const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.14, 10), M(kind === 'drake' ? '#1d5a32' : bodyCol));
    nk.position.y = 0.07;
    nk.rotation.x = 0.25;
    neck.add(nk);
    if (kind === 'drake') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 12), M('#f4f4f0'));
      collar.rotation.x = Math.PI / 2 + 0.25; collar.position.y = 0.02;
      neck.add(collar);
    }
    const headCol = kind === 'drake' ? '#1d6a3a' : duckling ? '#d8b85a' : '#7a5a3c';
    const head = sph(duckling ? 0.075 : 0.065, M(headCol, kind === 'drake' ? { metalness: 0.35, roughness: 0.35 } : { roughness: 0.9 }), 12, 10);
    head.position.set(0, 0.16, 0.03);
    head.scale.set(0.9, 0.95, 1.15);
    neck.add(head);
    if (duckling) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.06), M('#5a4428'));
      stripe.position.set(0, 0.17, 0.035);
      neck.add(stripe);
    }
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.09), M(kind === 'drake' ? '#e8c838' : duckling ? '#3a3020' : '#d08a3a', { roughness: 0.5 }));
    bill.position.set(0, 0.145, 0.11);
    bill.rotation.x = 0.1;
    neck.add(bill);
    for (const sx of [-1, 1]) {
      const e = sph(0.01, eyeMat, 6, 5);
      e.position.set(sx * 0.045, 0.175, 0.06);
      neck.add(e);
    }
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

// ------------------------------------------------------------ quadrupeds: fox & rabbit
function leg(len, r, mat) {
  const pivot = new THREE.Group();
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.5, 3, 6), mat);
  upper.position.y = -len * 0.28;
  upper.castShadow = true;
  pivot.add(upper);
  const knee = new THREE.Group();
  knee.position.y = -len * 0.55;
  pivot.add(knee);
  const lower = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.75, len * 0.42, 3, 6), mat);
  lower.position.y = -len * 0.24;
  lower.castShadow = true;
  knee.add(lower);
  pivot.userData.knee = knee;
  return pivot;
}

export class Fox {
  constructor() {
    const g = this.group = new THREE.Group();
    const orange = M('#d2601a', { roughness: 0.85 });
    const white = M('#f4ece0', { roughness: 0.9 });
    const dark = M('#2a1a14', { roughness: 0.8 });
    const body = this.body = new THREE.Group();
    body.position.y = 0.36;
    g.add(body);
    const torso = sph(0.14, orange, 16, 12);
    torso.scale.set(0.82, 0.85, 2.1);
    body.add(torso);
    const chest = sph(0.1, white, 12, 10);
    chest.scale.set(0.9, 1.1, 1.0);
    chest.position.set(0, -0.03, 0.22);
    body.add(chest);
    // head
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.1, 0.33);
    body.add(head);
    const skull = sph(0.095, orange, 14, 12);
    skull.scale.set(1, 0.9, 1);
    head.add(skull);
    const cheeks = sph(0.08, white, 12, 10);
    cheeks.scale.set(1.15, 0.7, 0.8);
    cheeks.position.set(0, -0.035, 0.03);
    head.add(cheeks);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 10), orange);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.02, 0.13);
    head.add(snout);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 8), white);
    jaw.rotation.x = Math.PI / 2;
    jaw.position.set(0, -0.045, 0.11);
    head.add(jaw);
    const nose = sph(0.016, dark, 8, 6);
    nose.position.set(0, -0.015, 0.21);
    head.add(nose);
    this.ears = [];
    for (const sx of [-1, 1]) {
      const e = sph(0.013, M('#2a1a10', { roughness: 0.2 }), 8, 6);
      e.position.set(sx * 0.045, 0.02, 0.08);
      head.add(e);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 4), orange);
      ear.position.set(sx * 0.055, 0.1, -0.01);
      ear.rotation.z = -sx * 0.2;
      head.add(ear);
      const tipE = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.04, 4), dark);
      tipE.position.set(sx * 0.064, 0.15, -0.012);
      tipE.rotation.z = -sx * 0.2;
      head.add(tipE);
      this.ears.push(ear);
    }
    // legs (black stockings)
    this.legs = [];
    for (const [x, z] of [[0.07, 0.2], [-0.07, 0.2], [0.07, -0.2], [-0.07, -0.2]]) {
      const l = leg(0.36, 0.035, dark);
      l.position.set(x, -0.02, z);
      body.add(l);
      this.legs.push(l);
    }
    // bushy tail with white tip
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.03, -0.27);
    body.add(this.tail);
    const tailM = sph(0.09, orange, 12, 10);
    tailM.scale.set(0.85, 0.85, 2.4);
    tailM.position.z = -0.2;
    this.tail.add(tailM);
    const tip = sph(0.07, white, 10, 8);
    tip.scale.set(0.9, 0.9, 1.3);
    tip.position.z = -0.42;
    this.tail.add(tip);
  }
  /** gait: phase radians, amount 0..1, crouch 0..1 */
  gait(phase, amount, crouch = 0) {
    const sw = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
    this.legs.forEach((l, i) => {
      const s = Math.sin(phase + sw[i]);
      l.rotation.x = s * 0.55 * amount - crouch * (i < 2 ? 0.5 : -0.2);
      l.userData.knee.rotation.x = (i < 2 ? -1 : 1) * (Math.max(0, Math.cos(phase + sw[i])) * 0.6 * amount + crouch * 0.9);
    });
    this.body.position.y = 0.36 - crouch * 0.17 + Math.abs(Math.sin(phase)) * 0.02 * amount;
    this.tail.rotation.x = -0.25 + crouch * 0.35 + Math.sin(phase * 0.5) * 0.06;
    this.tail.rotation.y = Math.sin(phase * 0.5) * 0.15;
    this.head.rotation.x = crouch * 0.25;
  }
  pounce(k) {
    // k 0..1 through the jump arc
    this.legs.forEach((l, i) => {
      l.rotation.x = i < 2 ? -1.1 + k * 0.6 : 0.9 - k * 0.4;
      l.userData.knee.rotation.x = 0.1;
    });
    this.body.rotation.x = -0.5 + k * 1.0;
    this.head.rotation.x = 0.3 + k * 0.3;
  }
}

export class Rabbit {
  constructor() {
    const g = this.group = new THREE.Group();
    const fur = M('#8a7460', { roughness: 0.95 });
    const light = M('#efe6da', { roughness: 0.95 });
    const body = this.body = new THREE.Group();
    g.add(body);
    const torso = sph(0.11, fur, 14, 12);
    torso.scale.set(0.85, 0.85, 1.25);
    torso.position.set(0, 0.11, 0);
    body.add(torso);
    const haunch = sph(0.08, fur, 12, 10);
    haunch.position.set(0, 0.08, -0.07);
    haunch.scale.set(1.15, 1, 1);
    body.add(haunch);
    const tail = sph(0.035, light, 10, 8);
    tail.position.set(0, 0.14, -0.15);
    body.add(tail);
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.2, 0.11);
    body.add(head);
    const skull = sph(0.06, fur, 12, 10);
    skull.scale.set(0.9, 0.9, 1.15);
    head.add(skull);
    const muzzle = sph(0.028, light, 8, 6);
    muzzle.position.set(0, -0.02, 0.055);
    head.add(muzzle);
    this.nose = sph(0.009, M('#c08080'), 6, 5);
    this.nose.position.set(0, -0.005, 0.077);
    head.add(this.nose);
    this.ears = [];
    for (const sx of [-1, 1]) {
      const e = sph(0.012, M('#1a1410', { roughness: 0.15 }), 8, 6);
      e.position.set(sx * 0.04, 0.012, 0.04);
      head.add(e);
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.022, 0.045, -0.02);
      const ear = sph(0.025, fur, 8, 6);
      ear.scale.set(0.7, 3.2, 0.35);
      ear.position.y = 0.07;
      pivot.add(ear);
      const inner = sph(0.018, M('#d8a8a0'), 8, 6);
      inner.scale.set(0.6, 3, 0.2);
      inner.position.set(0, 0.07, 0.006);
      pivot.add(inner);
      head.add(pivot);
      this.ears.push(pivot);
    }
    this.legs = [];
    for (const [x, z, front] of [[0.05, 0.08, 1], [-0.05, 0.08, 1], [0.06, -0.06, 0], [-0.06, -0.06, 0]]) {
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(front ? 0.018 : 0.028, front ? 0.06 : 0.1, 3, 6), fur);
      l.position.set(x, front ? 0.04 : 0.03, z);
      l.rotation.x = front ? 0 : Math.PI / 2;
      body.add(l);
      this.legs.push(l);
    }
  }
  pose(time, { nibble = 0, alert = 0, hop = 0 }) {
    this.nose.position.y = -0.005 + Math.sin(time * 18) * 0.002;
    this.head.rotation.x = nibble * 0.6 - alert * 0.25;
    this.head.position.y = 0.2 - nibble * 0.06 + alert * 0.05;
    this.body.rotation.x = -alert * 0.35 + hop * Math.sin(time * 16) * 0.35;
    this.ears.forEach((e, i) => {
      e.rotation.x = 0.5 - alert * 0.55 + nibble * 0.2;
      e.rotation.z = (i ? -1 : 1) * (0.25 - alert * 0.2) + Math.sin(time * 3 + i) * 0.05 * (1 - alert);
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
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 4), M('#2a2a2a'));
    body.rotation.x = Math.PI / 2;
    g.add(body);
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
    const m = M('#2a2a22');
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.02, 2, 4), m);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.01;
    g.add(body);
    for (const [a, l] of [[0.5, 0.04], [-0.5, 0.04], [1.4, 0.06], [-1.4, 0.06], [2.4, 0.06], [-2.4, 0.06]]) {
      const legM = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, l, 3), m);
      legM.rotation.z = Math.PI / 2;
      legM.position.set(Math.sin(a) * l * 0.5, 0.006, Math.cos(a) * l * 0.5);
      legM.rotation.y = a + Math.PI / 2;
      g.add(legM);
    }
  }
}

// ------------------------------------------------------------ scruffy terrier asleep by the bench
export class Dog {
  constructor() {
    const g = this.group = new THREE.Group();
    const fur = M('#d9c6a5', { roughness: 1 });
    const dark = M('#8a6a4a', { roughness: 1 });
    const body = sph(0.15, fur, 14, 10);
    body.scale.set(1.0, 0.7, 1.6);
    body.position.y = 0.11;
    g.add(body);
    const patch = sph(0.1, dark, 10, 8);
    patch.scale.set(1, 0.6, 1.2);
    patch.position.set(0.04, 0.17, -0.05);
    g.add(patch);
    const head = this.head = new THREE.Group();
    head.position.set(0.02, 0.08, 0.24);
    g.add(head);
    const skull = sph(0.085, fur, 12, 10);
    skull.scale.set(1, 0.85, 1.1);
    head.add(skull);
    const snout = sph(0.05, fur, 10, 8);
    snout.position.set(0, -0.02, 0.08);
    snout.scale.set(1, 0.8, 1.2);
    head.add(snout);
    const beard = sph(0.035, M('#efe4d0', { roughness: 1 }), 8, 6);
    beard.position.set(0, -0.05, 0.1);
    head.add(beard);
    const nose = sph(0.016, M('#1a1a1a', { roughness: 0.3 }), 8, 6);
    nose.position.set(0, -0.005, 0.135);
    head.add(nose);
    for (const sx of [-1, 1]) {
      const ear = sph(0.035, dark, 8, 6);
      ear.scale.set(0.5, 1, 0.9);
      ear.position.set(sx * 0.07, 0.04, -0.01);
      ear.rotation.z = sx * 0.6;
      head.add(ear);
      // closed eyes: little arcs
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 4, 8, Math.PI), M('#2a2018'));
      lid.position.set(sx * 0.035, 0.015, 0.075);
      head.add(lid);
      const paw = sph(0.035, fur, 8, 6);
      paw.scale.set(0.8, 0.6, 1.8);
      paw.position.set(sx * 0.06, 0.025, 0.24);
      g.add(paw);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 14), M('#c0392b'));
    collar.position.set(0.02, 0.1, 0.17);
    collar.rotation.x = 0.4;
    g.add(collar);
    const tag = sph(0.012, M('#f0c040', { metalness: 0.8, roughness: 0.2 }), 6, 5);
    tag.position.set(0.02, 0.03, 0.2);
    g.add(tag);
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.16, -0.22);
    const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.1, 3, 6), fur);
    t.position.y = 0.06;
    this.tail.add(t);
    this.tail.rotation.x = -0.9;
    g.add(this.tail);
    this.body = body;
  }
  update(time) {
    const breath = Math.sin(time * 1.3) * 0.5 + 0.5;
    this.body.scale.y = 0.7 + breath * 0.04;
    this.head.rotation.z = Math.sin(time * 0.3) * 0.04;
    // an occasional dreamy tail wag
    const wag = Math.pow(Math.max(0, Math.sin(time * 0.35)), 20);
    this.tail.rotation.z = Math.sin(time * 14) * 0.6 * wag;
  }
}
