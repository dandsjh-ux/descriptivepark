import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  heightAt, SPOTS, PLAZA_R, PARK_HALF, isLawn, distStream, pondDist, streamCurve, STREAM_HALF_W, POND, WATER_Y, distPath, distToTrack, FOOTBALL_SPOT,
} from './layout.js';
import { SCENES } from './paths.js';
import { mat, mesh, mulberry32, rr, canvasTex, lumpify, paint, addWind, softDotTexture, globalUniforms, taperedTube, bakeGroup } from './util.js';
import { createBasinWater } from './water.js';

const stoneTex = canvasTex(256, 256, (g, w) => {
  const r = mulberry32(31);
  g.fillStyle = '#cbb38f'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `rgba(${90 + r() * 80},${80 + r() * 60},${60 + r() * 40},${r() * 0.18})`;
    g.fillRect(r() * w, r() * w, 1 + r() * 3, 1 + r() * 3);
  }
  // weathering streaks + lichen
  for (let i = 0; i < 30; i++) {
    const x = r() * w;
    g.fillStyle = 'rgba(90,80,60,0.12)';
    g.fillRect(x, 0, 2 + r() * 6, w);
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * w, rad = 4 + r() * 14;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(120,140,60,0.45)'); gr.addColorStop(1, 'rgba(120,140,60,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}, { repeat: true });
const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9, color: '#f2e6d6' });

const woodTex = canvasTex(128, 256, (g, w, h) => {
  const r = mulberry32(12);
  g.fillStyle = '#8a5f3a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 80; i++) {
    g.strokeStyle = `rgba(${50 + r() * 40},${30 + r() * 20},15,${0.2 + r() * 0.3})`;
    g.lineWidth = 0.5 + r() * 2;
    const x = r() * w;
    g.beginPath(); g.moveTo(x, 0);
    g.bezierCurveTo(x + rr(-6, 6, r), h * 0.3, x + rr(-6, 6, r), h * 0.6, x + rr(-4, 4, r), h); g.stroke();
  }
}, { repeat: true });
const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
const ironMat = new THREE.MeshStandardMaterial({ color: '#1f2a22', roughness: 0.45, metalness: 0.6 });
const greenIron = new THREE.MeshStandardMaterial({ color: '#28463a', roughness: 0.5, metalness: 0.5 });

// ------------------------------------------------------------ fountain
export function createFountain() {
  const g = new THREE.Group();
  const { x, z } = SPOTS.fountain;
  g.position.set(x, 0.05, z);
  // lower basin: lathe profile
  const prof = (pts) => pts.map(([a, b]) => new THREE.Vector2(a, b));
  const basin = new THREE.LatheGeometry(prof([
    [0, 0.05], [4.2, 0.05], [4.6, 0.12], [4.75, 0.55], [4.95, 0.62], [5.0, 0.72], [4.6, 0.76], [4.45, 0.7], [4.4, 0.25], [0, 0.25],
  ]), 72);
  g.add(mesh(basin, stoneMat));
  // central pedestal + middle bowl + top bowl + finial
  const ped = new THREE.LatheGeometry(prof([
    [0, 0.2], [0.9, 0.2], [0.85, 0.45], [0.55, 0.6], [0.45, 1.2], [0.6, 1.35], [0.35, 1.5], [0.3, 1.8], [0, 1.8],
  ]), 40);
  g.add(mesh(ped, stoneMat));
  const bowl2 = new THREE.LatheGeometry(prof([
    [0.3, 1.7], [1.0, 1.75], [2.1, 1.95], [2.3, 2.15], [2.35, 2.25], [2.2, 2.28], [2.05, 2.1], [0, 2.05],
  ]), 64);
  g.add(mesh(bowl2, stoneMat));
  const stem2 = new THREE.LatheGeometry(prof([
    [0, 2.0], [0.32, 2.0], [0.24, 2.4], [0.2, 2.9], [0.32, 3.05], [0, 3.05],
  ]), 32);
  g.add(mesh(stem2, stoneMat));
  const bowl3 = new THREE.LatheGeometry(prof([
    [0.15, 2.95], [0.9, 3.05], [1.15, 3.25], [1.18, 3.33], [1.05, 3.35], [0.95, 3.2], [0, 3.2],
  ]), 48);
  g.add(mesh(bowl3, stoneMat));
  const fin = new THREE.LatheGeometry(prof([
    [0, 3.2], [0.16, 3.2], [0.1, 3.45], [0.18, 3.6], [0.12, 3.8], [0.05, 3.9], [0, 3.95],
  ]), 24);
  g.add(mesh(fin, stoneMat));

  // water surfaces
  const w1 = createBasinWater(4.45, 0.55);
  const w2 = createBasinWater(2.08, 2.18);
  const w3 = createBasinWater(1.0, 3.28);
  g.add(w1, w2, w3);

  // falling water curtains: open cylinders with animated streaks
  const curtainTex = canvasTex(256, 64, (c, w, h) => {
    const r = mulberry32(4);
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const xx = r() * w;
      c.fillStyle = `rgba(255,248,235,${0.15 + r() * 0.45})`;
      c.fillRect(xx, 0, 1 + r() * 2, h);
    }
  }, { repeat: true });
  const curtainMat = new THREE.MeshBasicMaterial({
    map: curtainTex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, color: '#fff3dc',
  });
  const curtains = [];
  const addCurtain = (rTop, rBot, yTop, yBot) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, yTop - yBot, 64, 6, true);
    // gentle outward bulge
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const yy = p.getY(i) / (yTop - yBot) + 0.5; // 1 top → 0 bottom
      const k = 1 + Math.sin((1 - yy) * Math.PI * 0.5) * 0.06;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    const m = new THREE.Mesh(geo, curtainMat.clone());
    m.material.map = curtainTex.clone();
    m.material.map.needsUpdate = true;
    m.material.map.repeat.set(5, 1);
    m.position.y = (yTop + yBot) / 2;
    m.renderOrder = 4;
    g.add(m);
    curtains.push(m);
  };
  addCurtain(2.34, 2.48, 2.24, 0.58);
  addCurtain(1.17, 1.25, 3.33, 2.2);

  // spray points: little jets from the finial
  const lamps = [];
  return { group: g, curtains, waters: [w1, w2, w3], lamps, center: new THREE.Vector3(x, 0, z) };
}

// ------------------------------------------------------------ bench
export function createBench() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const s = mesh(new THREE.BoxGeometry(1.9, 0.045, 0.12), woodMat);
    s.position.set(0, 0.46, -0.16 + i * 0.15);
    g.add(s);
  }
  for (let i = 0; i < 3; i++) {
    const s = mesh(new THREE.BoxGeometry(1.9, 0.1, 0.035), woodMat);
    s.position.set(0, 0.62 + i * 0.13, -0.28 - i * 0.025);
    s.rotation.x = -0.18;
    g.add(s);
  }
  for (const sx of [-0.85, 0.85]) {
    const leg = mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), ironMat);
    leg.position.set(sx, 0.23, 0.1); g.add(leg);
    const leg2 = mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06), ironMat);
    leg2.position.set(sx, 0.47, -0.27); leg2.rotation.x = -0.15; g.add(leg2);
    const arm = mesh(new THREE.BoxGeometry(0.06, 0.05, 0.5), ironMat);
    arm.position.set(sx, 0.68, -0.05); g.add(arm);
    const armS = mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), ironMat);
    armS.position.set(sx, 0.57, 0.17); g.add(armS);
  }
  return bakeGroup(g);
}

// ------------------------------------------------------------ Victorian lamp
const glowTex = softDotTexture('rgba(255,210,140,0.9)', 'rgba(255,170,80,0)');
export function createLamp(lit = true) {
  const g = new THREE.Group();
  const post = mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.4, 10), greenIron);
  post.position.y = 1.7; g.add(post);
  const base = mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.5, 10), greenIron);
  base.position.y = 0.25; g.add(base);
  const cap = mesh(new THREE.ConeGeometry(0.32, 0.3, 6), greenIron);
  cap.position.y = 3.95; g.add(cap);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.45, 6),
    new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb050', emissiveIntensity: lit ? 1.6 : 0.1, roughness: 0.3, transparent: true, opacity: 0.9 }));
  lantern.position.y = 3.6; lantern.userData.keep = true; g.add(lantern);
  if (lit) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    glow.scale.setScalar(1.8);
    glow.position.y = 3.6;
    g.add(glow);
    g.userData.glow = glow;
  }
  return bakeGroup(g);
}

// ------------------------------------------------------------ gates, fence, hedges
function pillar(h = 2.8) {
  const g = new THREE.Group();
  const p = mesh(new THREE.BoxGeometry(0.9, h, 0.9), stoneMat); p.position.y = h / 2; g.add(p);
  const c = mesh(new THREE.BoxGeometry(1.1, 0.2, 1.1), stoneMat); c.position.y = h + 0.1; g.add(c);
  const ball = mesh(new THREE.SphereGeometry(0.32, 16, 12), stoneMat); ball.position.y = h + 0.5; g.add(ball);
  return g;
}

function gateLeaf(width = 2.2, h = 2.3) {
  const g = new THREE.Group();
  const bars = [];
  for (let i = 0; i <= 10; i++) {
    const xx = (i / 10) * width;
    const hh = h - Math.abs(i - 5) * 0.03 + (i === 0 || i === 10 ? 0 : Math.sin((i / 10) * Math.PI) * 0.35);
    const b = new THREE.CylinderGeometry(0.022, 0.022, hh, 6);
    b.translate(xx, hh / 2, 0);
    bars.push(b);
    const spike = new THREE.ConeGeometry(0.05, 0.16, 6);
    spike.translate(xx, hh + 0.08, 0);
    bars.push(spike);
  }
  for (const y of [0.15, 0.9, 1.9]) {
    const b = new THREE.BoxGeometry(width, 0.05, 0.04); b.translate(width / 2, y, 0); bars.push(b);
  }
  // scroll rings
  for (let i = 0; i < 5; i++) {
    const t = new THREE.TorusGeometry(0.12, 0.015, 6, 16); t.translate(0.2 + i * 0.45, 1.4, 0); bars.push(t);
  }
  const m = mesh(mergeGeometries(bars.map(b => { b.deleteAttribute('uv'); return b.index ? b.toNonIndexed() : b; })), ironMat);
  g.add(m);
  return g;
}

/** Painted sign: every line is shrunk if needed so it always fits inside the gold border. */
function signTexture(lines, w = 1024, h = 256, bg = '#2b4a3a') {
  const t = canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const inset = Math.round(h * 0.07);
    g.strokeStyle = '#e5c97a'; g.lineWidth = Math.max(6, h * 0.035);
    g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    g.lineWidth = Math.max(2, h * 0.01);
    g.strokeRect(inset * 1.7, inset * 1.7, w - inset * 3.4, h - inset * 3.4);
    g.fillStyle = '#f5e6bd';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const maxW = w - inset * 5;
    lines.forEach(([text, size, y]) => {
      let fs = size;
      g.font = `bold ${fs}px Georgia, 'Times New Roman', serif`;
      while (g.measureText(text).width > maxW && fs > 8) {
        fs -= 2;
        g.font = `bold ${fs}px Georgia, 'Times New Roman', serif`;
      }
      g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = fs * 0.08; g.shadowOffsetY = fs * 0.04;
      g.fillText(text, w / 2, y);
    });
  });
  t.anisotropy = 8;
  return t;
}

export function createGate(at, facing, { sign = null, openAmount = 1 } = {}) {
  const g = new THREE.Group();
  g.position.copy(at);
  g.position.y = heightAt(at.x, at.z);
  g.rotation.y = facing;
  const p1 = pillar(); p1.position.x = -3.0; g.add(p1);
  const p2 = pillar(); p2.position.x = 3.0; g.add(p2);
  const left = gateLeaf(); left.position.set(-2.55, 0, 0); g.add(left);
  const right = gateLeaf(); right.scale.x = -1; right.position.set(2.55, 0, 0); g.add(right);
  left.rotation.y = openAmount * 1.6;
  right.rotation.y = -openAmount * 1.6;
  // arch
  const archCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-3, 3.3, 0), new THREE.Vector3(0, 5.1, 0), new THREE.Vector3(3, 3.3, 0));
  g.add(mesh(new THREE.TubeGeometry(archCurve, 24, 0.05, 6), ironMat));
  const arch2 = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-3, 3.0, 0), new THREE.Vector3(0, 4.7, 0), new THREE.Vector3(3, 3.0, 0));
  g.add(mesh(new THREE.TubeGeometry(arch2, 24, 0.04, 6), ironMat));
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const a = archCurve.getPoint(t), b = arch2.getPoint(t);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, a.distanceTo(b), 4), ironMat);
    bar.position.copy(a).lerp(b, 0.5);
    g.add(bar);
  }
  if (sign) {
    // 3.9 m x 0.92 m plaque (texture keeps the same aspect ratio so lettering isn't squashed)
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.92), new THREE.MeshStandardMaterial({ map: signTexture(sign, 1024, 242), roughness: 0.6 }));
    plaque.position.set(0, 4.0, 0.06);
    g.add(plaque);
    const back = plaque.clone(); back.rotation.y = Math.PI; back.position.z = -0.06; g.add(back);
  }
  // lamps on pillars
  for (const sx of [-3, 3]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffe0a8', emissive: '#ffb050', emissiveIntensity: 1.2 }));
    l.position.set(sx, 3.55, 0);
    g.add(l);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 }));
    glow.scale.setScalar(1.6); glow.position.copy(l.position); g.add(glow);
  }
  bakeGroup(g);
  return { group: g, left, right };
}

export function createFence() {
  // iron railings + clipped hedge inside, except at the two gates
  const posts = [], rails = [];
  const hedges = [];
  const gap = (x, z) => (Math.abs(z - PARK_HALF) < 0.5 && Math.abs(x) < 3.2) || (Math.abs(x - PARK_HALF) < 0.5 && Math.abs(z - 30) < 3.2);
  const sides = [
    (t) => [t, PARK_HALF], (t) => [t, -PARK_HALF], (t) => [PARK_HALF, t], (t) => [-PARK_HALF, t],
  ];
  for (const side of sides) {
    for (let t = -PARK_HALF; t <= PARK_HALF; t += 0.25) {
      const [x, z] = side(t);
      if (gap(x, z)) continue;
      posts.push([x, z]);
    }
  }
  const postGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.7, 3, 1, true);
  postGeo.translate(0, 0.85, 0);
  const inst = new THREE.InstancedMesh(postGeo, ironMat, posts.length);
  const d = new THREE.Object3D();
  posts.forEach(([x, z], i) => {
    d.position.set(x, heightAt(x, z), z); d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
  });
  inst.castShadow = false;
  const g = new THREE.Group();
  g.add(inst);
  // hedge: lumpy boxes instanced along the inside of the fence
  const hedgeGeo = lumpify(new THREE.BoxGeometry(1, 1, 1, 3, 2, 3), 0.06, 3);
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#3e6424', roughness: 1 });
  const hedgePts = [];
  for (const [sx, sz, nx, nz] of [[0, 1, 0, -1], [0, -1, 0, 1], [1, 0, -1, 0], [-1, 0, 1, 0]]) {
    for (let t = -PARK_HALF + 1; t <= PARK_HALF - 1; t += 1.6) {
      const x = sx ? sx * PARK_HALF + nx * 1.3 : t;
      const z = sz ? sz * PARK_HALF + nz * 1.3 : t;
      if ((sz === 1 && Math.abs(x) < 4.5) || (sx === 1 && Math.abs(z - 30) < 4.5)) continue;
      hedgePts.push([x, z, sx !== 0]);
    }
  }
  const hInst = new THREE.InstancedMesh(hedgeGeo, hedgeMat, hedgePts.length);
  const c = new THREE.Color();
  const r = mulberry32(3);
  hedgePts.forEach(([x, z, vert], i) => {
    d.position.set(x, heightAt(x, z) + 0.7, z);
    d.scale.set(vert ? 1.6 : 1.9, 1.5 + r() * 0.15, vert ? 1.9 : 1.6);
    d.rotation.set(0, 0, 0);
    d.updateMatrix();
    hInst.setMatrixAt(i, d.matrix);
    c.setHSL(0.26 + r() * 0.03, 0.45, 0.22 + r() * 0.05);
    hInst.setColorAt(i, c);
  });
  hInst.castShadow = hInst.receiveShadow = true;
  g.add(hInst);
  // top & bottom rails, broken at the two gateways so nothing blocks the entrances
  const railRuns = [
    // [fixed axis, fixed value, from, to, gap centre or null]
    ['z', PARK_HALF, -PARK_HALF, PARK_HALF, 0],      // south side, main gate at x = 0
    ['z', -PARK_HALF, -PARK_HALF, PARK_HALF, null],
    ['x', PARK_HALF, -PARK_HALF, PARK_HALF, 30],     // east side, gate at z = 30
    ['x', -PARK_HALF, -PARK_HALF, PARK_HALF, null],
  ];
  for (const [axis, fixed, from, to, gap] of railRuns) {
    const segs = gap === null ? [[from, to]] : [[from, gap - 3.45], [gap + 3.45, to]];
    for (const [a, b] of segs) {
      const len = b - a, mid = (a + b) / 2;
      for (const y of [0.25, 1.55]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(axis === 'z' ? len : 0.04, 0.04, axis === 'z' ? 0.04 : len), ironMat);
        if (axis === 'z') rail.position.set(mid, y, fixed); else rail.position.set(fixed, y, mid);
        g.add(rail);
      }
    }
  }
  return g;
}

// ------------------------------------------------------------ bridges
export function createBridge(at, angle, length = 7, width = 2.2, arch = 0.9) {
  const g = new THREE.Group();
  g.position.copy(at);
  g.rotation.y = angle;
  const planks = [];
  const n = Math.floor(length / 0.22);
  for (let i = 0; i <= n; i++) {
    const t = i / n - 0.5;
    const y = Math.cos(t * Math.PI) * arch;
    const b = new THREE.BoxGeometry(0.2, 0.06, width);
    b.rotateZ(Math.sin(t * Math.PI) * arch * -0.45);
    b.translate(t * length, y, 0);
    planks.push(b);
  }
  g.add(mesh(mergeGeometries(planks), woodMat));
  // railings
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10 - 0.5;
      pts.push(new THREE.Vector3(t * length, Math.cos(t * Math.PI) * arch + 0.95, side * width / 2));
    }
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.05, 6), woodMat));
    for (let i = 0; i <= 6; i++) {
      const t = i / 6 - 0.5;
      const y = Math.cos(t * Math.PI) * arch;
      const post = mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), woodMat);
      post.position.set(t * length, y + 0.45, side * width / 2);
      g.add(post);
    }
    // beam under
    const beam = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10 - 0.5;
      beam.push(new THREE.Vector3(t * length, Math.cos(t * Math.PI) * arch - 0.08, side * (width / 2 - 0.1)));
    }
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beam), 30, 0.09, 6), woodMat));
  }
  return bakeGroup(g);
}

// ------------------------------------------------------------ houses beyond the east gate
export function createStreet() {
  const g = new THREE.Group();
  const r = mulberry32(19);
  const windowTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#b8805e'; c.fillRect(0, 0, w, h);
    // brick courses
    for (let y = 0; y < h; y += 8) {
      for (let x = (y / 8) % 2 ? -8 : 0; x < w; x += 16) {
        c.fillStyle = `hsl(${12 + r() * 10},${35 + r() * 15}%,${36 + r() * 12}%)`;
        c.fillRect(x + 1, y + 1, 14, 6);
      }
    }
    // windows
    for (const [x, y, lit] of [[40, 50, 1], [150, 50, 0], [40, 160, 1], [150, 160, 1]]) {
      c.fillStyle = '#efe6d6'; c.fillRect(x - 6, y - 6, 72, 82);
      c.fillStyle = lit ? '#ffcf7a' : '#3c4a5c'; c.fillRect(x, y, 60, 70);
      if (lit) {
        const gr = c.createRadialGradient(x + 30, y + 40, 4, x + 30, y + 40, 50);
        gr.addColorStop(0, 'rgba(255,240,200,0.9)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
        c.fillStyle = gr; c.fillRect(x, y, 60, 70);
      }
      c.fillStyle = '#efe6d6'; c.fillRect(x + 28, y, 4, 70); c.fillRect(x, y + 33, 60, 4);
    }
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5a4c4a', roughness: 0.8 });
  for (let i = 0; i < 9; i++) {
    const z = -10 + i * 9.5;
    const h = rr(7, 8.5, r);
    const house = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.9, color: new THREE.Color().setHSL(0.05, 0.2, rr(0.85, 1, r)), emissive: '#ffb860', emissiveIntensity: 0.0 });
    const body = mesh(new THREE.BoxGeometry(8, h, 9.3), wallMat);
    body.position.y = h / 2; house.add(body);
    const roof = mesh(new THREE.CylinderGeometry(0.01, 6.2, 3.2, 4, 1), roofMat);
    roof.rotation.y = Math.PI / 4; roof.scale.set(0.95, 1, 1.05);
    roof.position.y = h + 1.6; house.add(roof);
    const chim = mesh(new THREE.BoxGeometry(0.8, 2, 0.8), new THREE.MeshStandardMaterial({ color: '#8a5a44' }));
    chim.position.set(1.5, h + 2.4, 2); house.add(chim);
    // front door
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.1), new THREE.MeshStandardMaterial({ color: ['#2c4c6c', '#7a2a2a', '#2f5a3a', '#e0c060'][i % 4], roughness: 0.5 }));
    door.position.set(-4.01, 1.05, 2.6); door.rotation.y = -Math.PI / 2; house.add(door);
    house.position.set(155, 0, z);
    g.add(bakeGroup(house));
  }
  // street lamps along the pavement
  for (let z = -10; z < 80; z += 18) {
    const l = createLamp(true);
    l.position.set(134, 0, z);
    g.add(l);
  }
  // a little garden wall
  const wall = mesh(new THREE.BoxGeometry(0.4, 0.8, 90), new THREE.MeshStandardMaterial({ color: '#a7896a', roughness: 1 }));
  wall.position.set(149.5, 0.4, 32); g.add(wall);
  return g;
}

// ------------------------------------------------------------ flowers
function tulipGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.008, 0.01, 0.4, 3, 1, true); stem.translate(0, 0.2, 0);
  paint(stem, '#4f8a2a'); parts.push(stem);
  const leaf = new THREE.PlaneGeometry(0.05, 0.22); leaf.translate(0.02, 0.12, 0); leaf.rotateY(0.6);
  paint(leaf, '#5b9a30'); leaf.deleteAttribute('uv'); parts.push(leaf);
  const head = new THREE.CylinderGeometry(0.045, 0.028, 0.08, 6, 1, false); head.translate(0, 0.44, 0);
  paint(head, '#ffffff'); parts.push(head);
  return mergeGeometries(parts.map(p => { if (p.attributes.uv) p.deleteAttribute('uv'); return p.index ? p.toNonIndexed() : p; }));
}

export function daisyGeometry(petalColor = '#ffffff', centerColor = '#ffcc22', stemH = 0.35, size = 1) {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.005, 0.007, stemH, 3, 1, true); stem.translate(0, stemH / 2, 0);
  paint(stem, '#4d7d26'); parts.push(stem);
  const petals = new THREE.CircleGeometry(0.04 * size, 8);
  // star-ify petals
  const p = petals.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const k = i % 2 ? 1 : 0.55;
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  petals.rotateX(-Math.PI / 2 + 0.3); petals.translate(0, stemH, 0);
  paint(petals, petalColor); parts.push(petals);
  const c = new THREE.OctahedronGeometry(0.014 * size, 0); c.scale(1, 0.6, 1); c.translate(0, stemH + 0.01, 0.003);
  paint(c, centerColor); parts.push(c);
  return mergeGeometries(parts.map(p => { if (p.attributes.uv) p.deleteAttribute('uv'); return p.index ? p.toNonIndexed() : p; }));
}

function poppyGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.004, 0.006, 0.55, 3, 1, true); stem.translate(0, 0.275, 0);
  paint(stem, '#5a8a2a'); parts.push(stem);
  // lower half of a sphere = a cup opening upward
  const cup = new THREE.SphereGeometry(0.05, 6, 3, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58);
  cup.scale(1, 0.8, 1); cup.translate(0, 0.6, 0);
  paint(cup, '#ffffff'); parts.push(cup);
  const c = new THREE.OctahedronGeometry(0.012, 0); c.translate(0, 0.585, 0); paint(c, '#1a1a1a'); parts.push(c);
  return mergeGeometries(parts.map(p => { if (p.attributes.uv) p.deleteAttribute('uv'); return p.index ? p.toNonIndexed() : p; }));
}

function bluebellGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.004, 0.005, 0.3, 3, 1, true); stem.translate(0, 0.15, 0);
  stem.rotateZ(0.08);
  paint(stem, '#4c7a26'); parts.push(stem);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.ConeGeometry(0.016, 0.034, 5, 1, true); b.rotateX(Math.PI);
    b.translate(0.02 + i * 0.006, 0.28 - i * 0.04, 0);
    paint(b, '#ffffff'); parts.push(b);
  }
  return mergeGeometries(parts.map(p => { if (p.attributes.uv) p.deleteAttribute('uv'); return p.index ? p.toNonIndexed() : p; }));
}

/** vertex-coloured flower geometry where the "head" parts (white) are tinted per instance */
function flowerMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  // only tint the white "petal" vertices with the per-instance colour; stems stay green
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `
      vColor = vec3(1.0);
      #ifdef USE_COLOR
        vColor = color;
      #endif
      #ifdef USE_INSTANCING_COLOR
        float isHead = step(2.9, color.r + color.g + color.b);
        vColor = mix(vColor, vColor * instanceColor, isHead);
      #endif`);
  };
  addWind(m, { amount: 0.55, stiff: 1.6 });
  m.customProgramCacheKey = () => 'flower-wind';
  return m;
}

export function scatterFlowers(geo, count, place, colors, r) {
  const inst = new THREE.InstancedMesh(geo, flowerMaterial(), count);
  const d = new THREE.Object3D(), c = new THREE.Color();
  let k = 0, tries = 0;
  while (k < count && tries++ < count * 10) {
    const p = place();
    if (!p) continue;
    const [x, z, s = 1] = p;
    d.position.set(x, heightAt(x, z) - 0.01, z);
    d.rotation.set(rr(-0.12, 0.12, r), r() * 6.28, rr(-0.12, 0.12, r));
    d.scale.setScalar(s * rr(0.8, 1.25, r));
    d.updateMatrix();
    inst.setMatrixAt(k, d.matrix);
    c.set(colors[Math.floor(r() * colors.length)]);
    inst.setColorAt(k, c);
    k++;
  }
  inst.count = k;
  inst.receiveShadow = true;
  inst.computeBoundingSphere();
  inst.userData.lod = 70;
  return inst;
}

export function createFlowers(quality = 1) {
  const g = new THREE.Group();
  const r = mulberry32(64);
  const q = n => Math.floor(n * quality);
  const { x: gx, z: gz } = SPOTS.glade;
  // keep flowers off the animal track and out of the camera's face along its float line
  const camLine = [];
  for (let t = 0; t <= 1; t += 0.01) { const p = SCENES[3].pos.at(t); camLine.push([p.x, p.z]); }
  const inGlade = (rad = 22) => () => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
    const x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
    if (distToTrack(x, z) < 1.4 || distToTrack(x, z, camLine) < 1.6) return null;
    if (Math.hypot(x - FOOTBALL_SPOT.x, z - FOOTBALL_SPOT.z) < 0.8) return null;
    return isLawn(x, z, 0.2) ? [x, z, 1.05] : null;
  };
  // glade wildflowers
  g.add(scatterFlowers(daisyGeometry('#ffffff', '#ffcc22', 0.45, 1.6), q(3400), inGlade(), ['#ffffff', '#fffaf0', '#fff2f6'], r));
  g.add(scatterFlowers(poppyGeometry(), q(2000), inGlade(21), ['#e8352a', '#f04a2c', '#d92a2a', '#ff6a3a'], r));
  g.add(scatterFlowers(daisyGeometry('#ffffff', '#ff9a1a', 0.42, 1.1), q(2000), inGlade(), ['#ffd21f', '#ffe14a', '#f8c51a'], r)); // buttercups/yellow
  g.add(scatterFlowers(bluebellGeometry(), q(1800), inGlade(24), ['#6b6be0', '#7d5fd6', '#8a8af0', '#a57de6'], r));
  g.add(scatterFlowers(daisyGeometry('#ffffff', '#f6e04a', 0.32, 1.2), q(1200), inGlade(), ['#f7a1c4', '#ff8cc0', '#e98ad8'], r)); // pink campion
  // daisies & dandelions across the other lawns near camera paths
  const lawnNear = (cx, cz, rad) => () => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    return isLawn(x, z, 0.5) ? [x, z, 0.7] : null;
  };
  for (const [cx, cz, rad, n] of [[0, 76, 34, 1600], [-50, 22, 26, 1100], [-18, -30, 22, 800], [76, 24, 34, 1300], [0, 112, 20, 600]]) {
    g.add(scatterFlowers(daisyGeometry('#ffffff', '#ffcc22', 0.16, 0.8), q(n), lawnNear(cx, cz, rad), ['#ffffff'], r));
    g.add(scatterFlowers(daisyGeometry('#ffffff', '#ffb000', 0.2, 0.9), q(n * 0.4), lawnNear(cx, cz, rad), ['#ffd21f'], r));
  }
  // tulip beds in the four soil beds around the plaza
  const tulipGeo = tulipGeometry();
  const bedPlace = () => {
    const i = Math.floor(r() * 4);
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const cx = Math.cos(a) * (PLAZA_R + 3.4), cz = 76 + Math.sin(a) * (PLAZA_R + 3.4);
    const u = rr(-1, 1, r), v = rr(-1, 1, r);
    if (u * u + v * v > 1) return null;
    // ellipse aligned tangentially
    const tx = -Math.sin(a), tz = Math.cos(a);
    return [cx + tx * u * 4.2 + Math.cos(a) * v * 1.6, cz + tz * u * 4.2 + Math.sin(a) * v * 1.6, 1.2];
  };
  g.add(scatterFlowers(tulipGeo, q(900), bedPlace, ['#e8283a', '#ffcc1a', '#ff7aa8', '#f5f0e6', '#ff5a1a', '#c02a6a'], r));
  return g;
}

// ------------------------------------------------------------ waterside: rocks, reeds, lilies
export function createWaterside() {
  const g = new THREE.Group();
  const r = mulberry32(55);
  // rocks in and along the stream
  const rockGeo = lumpify(new THREE.IcosahedronGeometry(1, 2), 0.16, 1.6, 3);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8b8273', roughness: 0.85 });
  rockMat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32,0.42,0.16), smoothstep(0.55,0.95,vUp)*0.7);');
  };
  rockMat.customProgramCacheKey = () => 'mossrock';
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 220);
  const d = new THREE.Object3D(), c = new THREE.Color();
  let k = 0;
  const P = new THREE.Vector3(), T = new THREE.Vector3();
  for (let i = 0; i < 220; i++) {
    const t = r();
    streamCurve.getPointAt(t, P);
    streamCurve.getTangentAt(t, T);
    if (P.x < -110 || P.x > 60) continue;
    const side = r() < 0.5 ? -1 : 1;
    const off = r() < 0.25 ? rr(-1.2, 1.2, r) : side * rr(STREAM_HALF_W, STREAM_HALF_W + 1.6, r);
    const x = P.x - T.z * off, z = P.z + T.x * off;
    const s = rr(0.15, 0.6, r) * (Math.abs(off) < 1.3 ? 0.7 : 1);
    d.position.set(x, Math.max(heightAt(x, z), -1.1) + s * 0.25, z);
    d.scale.set(s * rr(1, 1.6, r), s * rr(0.5, 0.9, r), s * rr(1, 1.5, r));
    d.rotation.set(0, r() * 6, 0);
    d.updateMatrix();
    rocks.setMatrixAt(k, d.matrix);
    c.setHSL(0.08 + r() * 0.04, 0.12, 0.42 + r() * 0.12);
    rocks.setColorAt(k++, c);
  }
  // stepping stones/boulders near the pond
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const x = POND.x + Math.cos(a) * (POND.rx + rr(0.5, 2.5, r)), z = POND.z + Math.sin(a) * (POND.rz + rr(0.5, 2.5, r));
    const s = rr(0.2, 0.7, r);
    d.position.set(x, heightAt(x, z) + s * 0.2, z);
    d.scale.set(s * 1.3, s * 0.7, s);
    d.updateMatrix();
    rocks.setMatrixAt(k, d.matrix);
    c.setHSL(0.08, 0.1, 0.5 + r() * 0.1);
    rocks.setColorAt(k++, c);
  }
  rocks.count = k;
  rocks.castShadow = rocks.receiveShadow = true;
  g.add(rocks);

  // reeds + bulrushes
  const reedGeo = new THREE.ConeGeometry(0.02, 1, 3);
  reedGeo.translate(0, 0.5, 0);
  paint(reedGeo, '#6d8f35', 0.2, r);
  const rushHead = new THREE.CapsuleGeometry(0.03, 0.16, 2, 6);
  rushHead.translate(0, 0.98, 0);
  paint(rushHead, '#5a3a20');
  const rushStem = new THREE.CylinderGeometry(0.008, 0.01, 1.2, 3); rushStem.translate(0, 0.6, 0);
  paint(rushStem, '#6d8f35');
  rushHead.deleteAttribute('uv'); rushStem.deleteAttribute('uv');
  const rushGeo = mergeGeometries([rushStem.toNonIndexed(), rushHead.toNonIndexed()]);
  const reedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  addWind(reedMat, { amount: 0.12, stiff: 2 });
  const reedSpots = [];
  for (let i = 0; i < 2600; i++) {
    let x, z;
    if (i < 1200) {
      streamCurve.getPointAt(r(), P);
      if (P.x < -90 || P.x > 58) continue;
      streamCurve.getTangentAt(0.5, T);
      const a = r() * Math.PI * 2, dd = rr(STREAM_HALF_W + 0.2, STREAM_HALF_W + 1.4, r);
      x = P.x + Math.cos(a) * dd; z = P.z + Math.sin(a) * dd;
      if (distStream(x, z) < STREAM_HALF_W + 0.1) continue;
      // keep the bridge & boy's spot clear
      if (Math.hypot(x + 4, z + 28.5) < 4 || Math.hypot(x + 15, z + 33.4) < 2.4) continue;
    } else {
      const a = r() * Math.PI * 2;
      // clumps on the south-west and north banks of the pond, not where the boy stands
      if ((a > -0.6 && a < 0.6)) continue;
      const kk = 1 + rr(-0.05, 0.12, r);
      x = POND.x + Math.cos(a) * POND.rx * kk; z = POND.z + Math.sin(a) * POND.rz * kk;
      if (r() < 0.5 && Math.sin(a * 3) < 0) continue;
    }
    reedSpots.push([x, z]);
  }
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedSpots.length);
  const rushCount = Math.floor(reedSpots.length * 0.18);
  const rushes = new THREE.InstancedMesh(rushGeo, reedMat, rushCount);
  reedSpots.forEach(([x, z], i) => {
    d.position.set(x, Math.max(heightAt(x, z), WATER_Y - 0.3), z);
    d.rotation.set(rr(-0.2, 0.2, r), r() * 6, rr(-0.2, 0.2, r));
    d.scale.set(1, rr(0.6, 1.5, r), 1);
    d.updateMatrix();
    reeds.setMatrixAt(i, d.matrix);
    if (i < rushCount) rushes.setMatrixAt(i, d.matrix);
  });
  g.add(reeds, rushes);

  // lily pads with flowers on the pond
  const padGeo = new THREE.CircleGeometry(0.42, 16, 0.3, Math.PI * 2 - 0.3);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ color: '#4b7a2c', roughness: 0.55, side: THREE.DoubleSide });
  const pads = new THREE.InstancedMesh(padGeo, padMat, 70);
  const lilyGeo = (() => {
    const parts = [];
    for (let l = 0; l < 2; l++) for (let i = 0; i < 8; i++) {
      const p = new THREE.SphereGeometry(0.05, 6, 4);
      p.scale(0.5, 0.35, 1.4);
      p.translate(0, 0.03 + l * 0.03, 0.06 - l * 0.015);
      p.rotateX(-0.5 - l * 0.4);
      p.rotateY((i / 8) * Math.PI * 2 + l * 0.4);
      paint(p, l ? '#ffd6e6' : '#ffffff');
      p.deleteAttribute('uv');
      parts.push(p.toNonIndexed());
    }
    const c2 = new THREE.SphereGeometry(0.03, 6, 4); c2.translate(0, 0.06, 0); paint(c2, '#ffd23a'); c2.deleteAttribute('uv');
    parts.push(c2.toNonIndexed());
    return mergeGeometries(parts);
  })();
  const lilies = new THREE.InstancedMesh(lilyGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#402028', emissiveIntensity: 0.15 }), 14);
  let lk = 0;
  for (let i = 0; i < 70; i++) {
    // clustered on the west side of the pond
    const a = rr(1.9, 4.2, r), rad = rr(0.45, 0.9, r);
    const x = POND.x + Math.cos(a) * POND.rx * rad, z = POND.z + Math.sin(a) * POND.rz * rad;
    d.position.set(x, WATER_Y + 0.015, z);
    d.rotation.set(0, r() * 6, 0);
    d.scale.setScalar(rr(0.7, 1.4, r));
    d.updateMatrix();
    pads.setMatrixAt(i, d.matrix);
    if (lk < 14 && r() < 0.3) {
      d.scale.setScalar(rr(0.9, 1.3, r));
      d.position.y += 0.01;
      d.updateMatrix();
      lilies.setMatrixAt(lk++, d.matrix);
    }
  }
  lilies.count = lk;
  pads.receiveShadow = true;
  g.add(pads, lilies);
  return g;
}

// ------------------------------------------------------------ small things
export function createBin() {
  const g = new THREE.Group();
  const b = mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.85, 14, 1, true), greenIron);
  b.position.y = 0.45; g.add(b);
  const lid = mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 14), greenIron);
  lid.position.y = 0.9; g.add(lid);
  return g;
}

export function createNoticeBoard() {
  const g = new THREE.Group();
  const tex = signTexture([
    ['WILLOW PARK', 96, 92],
    ['Gates close at dusk', 50, 200],
    ['Please keep dogs on leads', 44, 268],
    ['Do not feed bread to the ducks', 44, 336],
  ], 800, 436, '#27412f');
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 0.06), [woodMat, woodMat, woodMat, woodMat, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), woodMat]);
  board.position.y = 1.55; board.castShadow = true; g.add(board);
  for (const sx of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(0.1, 2.2, 0.1), woodMat); p.position.set(sx * 1.0, 1.1, -0.05); g.add(p);
  }
  const roof = mesh(new THREE.BoxGeometry(2.6, 0.06, 0.4), woodMat); roof.position.y = 2.24; roof.rotation.x = 0.2; g.add(roof);
  return g;
}

export function createBicycle(color = '#c0392b') {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 });
  const tire = new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.8 });
  for (const x of [-0.52, 0.52]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 24), tire);
    w.position.set(x, 0.35, 0); g.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 6), ironMat); hub.rotation.x = Math.PI / 2; hub.position.set(x, 0.35, 0); g.add(hub);
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.64, 3), ironMat);
      s.position.set(x, 0.35, 0); s.rotation.z = (i / 8) * Math.PI; g.add(s);
    }
  }
  const tube = (a, b, r0 = 0.02) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0, a.distanceTo(b), 6), frameMat);
    m.position.copy(a).lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.add(m);
  };
  const V = (x, y) => new THREE.Vector3(x, y, 0);
  tube(V(-0.52, 0.35), V(-0.05, 0.38)); tube(V(-0.05, 0.38), V(-0.12, 0.78)); tube(V(-0.12, 0.78), V(0.38, 0.78));
  tube(V(-0.05, 0.38), V(0.38, 0.78)); tube(V(0.38, 0.78), V(0.52, 0.35)); tube(V(-0.52, 0.35), V(-0.12, 0.78));
  tube(V(0.38, 0.78), V(0.34, 0.98));
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), ironMat); bar.rotation.x = Math.PI / 2; bar.position.set(0.34, 0.98, 0); g.add(bar);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.1), new THREE.MeshStandardMaterial({ color: '#4a2e1e' })); seat.position.set(-0.14, 0.86, 0); g.add(seat);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.18, 10, 1, true), new THREE.MeshStandardMaterial({ color: '#b08850', side: THREE.DoubleSide })); basket.position.set(0.52, 0.88, 0); g.add(basket);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Picnic: checked blanket, wicker basket, food, flask */
export function createPicnic() {
  const g = new THREE.Group();
  const checkTex = canvasTex(256, 256, (c, w) => {
    c.fillStyle = '#f7efe2'; c.fillRect(0, 0, w, w);
    c.fillStyle = 'rgba(200,40,50,0.75)';
    for (let i = 0; i < 8; i += 2) { c.fillRect(i * 32, 0, 32, w); c.fillRect(0, i * 32, w, 32); }
    c.fillStyle = 'rgba(160,20,30,0.5)';
    for (let i = 0; i < 8; i += 2) for (let j = 0; j < 8; j += 2) c.fillRect(i * 32, j * 32, 32, 32);
  });
  const blanketGeo = new THREE.PlaneGeometry(2.4, 1.9, 24, 20);
  blanketGeo.rotateX(-Math.PI / 2);
  const bp = blanketGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), z = bp.getZ(i);
    bp.setY(i, 0.02 + Math.sin(x * 5.1 + z * 2) * 0.012 + Math.max(0, Math.abs(x) - 1.05) * -0.1);
  }
  blanketGeo.computeVertexNormals();
  const blanket = new THREE.Mesh(blanketGeo, new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.95, side: THREE.DoubleSide }));
  blanket.receiveShadow = true;
  g.add(blanket);
  const wicker = canvasTex(64, 64, (c, w) => {
    c.fillStyle = '#b8874a'; c.fillRect(0, 0, w, w);
    c.strokeStyle = '#7a552a';
    for (let i = 0; i < w; i += 6) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
    for (let i = 0; i < w; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, w); c.stroke(); }
  }, { repeat: true });
  const wm = new THREE.MeshStandardMaterial({ map: wicker, roughness: 0.9 });
  const basket = mesh(new THREE.BoxGeometry(0.5, 0.3, 0.34), wm);
  basket.position.set(0.85, 0.17, -0.55); basket.rotation.y = 0.3; g.add(basket);
  const lid = mesh(new THREE.BoxGeometry(0.52, 0.04, 0.36), wm);
  lid.position.set(0.85, 0.42, -0.72); lid.rotation.set(-1.0, 0.3, 0); g.add(lid);
  const handle = mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 16, Math.PI), wm);
  handle.position.set(0.85, 0.32, -0.55); handle.rotation.y = 0.3; g.add(handle);
  // plates, sandwiches, strawberries, flask, cups, lemonade bottle
  const plate = new THREE.MeshStandardMaterial({ color: '#fafaf5', roughness: 0.3 });
  for (const [x, z] of [[-0.3, 0.2], [0.25, 0.35]]) {
    const p = mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.015, 20), plate); p.position.set(x, 0.035, z); g.add(p);
  }
  const bread = new THREE.MeshStandardMaterial({ color: '#e8c98a' });
  for (let i = 0; i < 3; i++) {
    const s = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.035, 3), bread);
    s.position.set(-0.3 + i * 0.03, 0.06 + i * 0.012, 0.2); s.rotation.y = i; g.add(s);
  }
  const bowl = mesh(new THREE.SphereGeometry(0.11, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a8ac0', side: THREE.DoubleSide }));
  bowl.position.set(0.0, 0.13, -0.1); g.add(bowl);
  const berryMat = new THREE.MeshStandardMaterial({ color: '#d0202a', roughness: 0.35 });
  for (let i = 0; i < 9; i++) {
    const b = mesh(new THREE.ConeGeometry(0.022, 0.04, 6), berryMat, { cast: false });
    b.position.set(rr(-0.05, 0.05), 0.12, -0.1 + rr(-0.05, 0.05)); b.rotation.x = Math.PI; g.add(b);
  }
  const bottle = mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 10), new THREE.MeshStandardMaterial({ color: '#f8e9a0', transparent: true, opacity: 0.75, roughness: 0.1 }));
  bottle.position.set(0.5, 0.16, 0.3); g.add(bottle);
  const cup = new THREE.MeshStandardMaterial({ color: '#e04848' });
  for (const [x, z] of [[-0.6, 0.4], [0.55, 0.1]]) {
    const c = mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.08, 10), cup); c.position.set(x, 0.06, z); g.add(c);
  }
  // an open book & sunhat lying nearby
  const book = mesh(new THREE.BoxGeometry(0.28, 0.02, 0.2), new THREE.MeshStandardMaterial({ color: '#f5f0e5' })); book.position.set(-0.8, 0.03, -0.5); book.rotation.y = 0.4; g.add(book);
  return g;
}

/** A kite tangled in a branch, with a fluttering tail of bows. */
export function createKite() {
  const g = new THREE.Group();
  const tex = canvasTex(256, 256, (c, w) => {
    const cols = ['#e63946', '#ffd23f', '#2a9df4', '#f78c1f'];
    // four triangular panels around centre
    const ctr = [w / 2, w * 0.4];
    const pts = [[w / 2, 0], [w, ctr[1]], [w / 2, w], [0, ctr[1]]];
    for (let i = 0; i < 4; i++) {
      c.fillStyle = cols[i];
      c.beginPath(); c.moveTo(...ctr); c.lineTo(...pts[i]); c.lineTo(...pts[(i + 1) % 4]); c.fill();
    }
    c.strokeStyle = '#5a3a1a'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, w); c.moveTo(0, ctr[1]); c.lineTo(w, ctr[1]); c.stroke();
    // a smiley sun painted by a child
    c.fillStyle = '#fff6d0';
    c.beginPath(); c.arc(w / 2, ctr[1], 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#333'; c.beginPath(); c.arc(w / 2 - 9, ctr[1] - 5, 3, 0, 7); c.arc(w / 2 + 9, ctr[1] - 5, 3, 0, 7); c.fill();
    c.strokeStyle = '#333'; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, ctr[1] + 2, 12, 0.2, Math.PI - 0.2); c.stroke();
  });
  const shape = new THREE.BufferGeometry();
  const verts = new Float32Array([0, 0.75, 0, 0.5, 0.2, 0, 0, -0.75, 0, -0.5, 0.2, 0]);
  shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  shape.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.5, 1, 1, 0.6, 0.5, 0, 0, 0.6]), 2));
  shape.setIndex([0, 3, 1, 1, 3, 2]);
  shape.computeVertexNormals();
  const sail = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.6 }));
  sail.castShadow = true;
  g.add(sail);
  // tail: segmented ribbon with bows
  const tail = new THREE.Group();
  const bows = [];
  const bowMat = [new THREE.MeshStandardMaterial({ color: '#e63946', side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: '#2a9df4', side: THREE.DoubleSide })];
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), bowMat[i % 2]);
    tail.add(b);
    bows.push(b);
  }
  const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 10 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: '#f0e6d0' }));
  tail.add(string);
  g.add(tail);
  // a long kite string drooping down through the branches
  const droop = new THREE.Line(new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 20 }, (_, i) => new THREE.Vector3(Math.sin(i * 0.4) * 0.3, -i * 0.45, Math.cos(i * 0.3) * 0.2 + i * 0.05))),
  new THREE.LineBasicMaterial({ color: '#efe3c8' }));
  droop.position.y = -0.1;
  g.add(droop);
  const update = (time) => {
    const pts = [];
    for (let i = 0; i < 9; i++) {
      const s = i * 0.28;
      const x = Math.sin(time * 3 + i * 0.7) * 0.12 * (i / 9) + Math.sin(time * 1.3) * 0.1 * i / 9;
      const y = -0.75 - s;
      const z = Math.cos(time * 2.6 + i * 0.6) * 0.15 * (i / 9) + i * 0.03;
      bows[i].position.set(x, y, z);
      bows[i].rotation.set(Math.sin(time * 4 + i) * 0.6, Math.sin(time * 3 + i) * 1.2, 0);
      pts.push(new THREE.Vector3(x, y, z));
    }
    pts.push(new THREE.Vector3(0, -0.75, 0));
    string.geometry.setFromPoints(pts.reverse());
    sail.rotation.y = Math.sin(time * 1.4) * 0.08;
    sail.rotation.x = Math.sin(time * 1.1) * 0.05;
  };
  return { group: g, update };
}

/** Bird's nest bowl made of twigs. */
export function createNest() {
  const g = new THREE.Group();
  const twigs = [];
  const r = mulberry32(9);
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2;
    const rad = rr(0.18, 0.3, r);
    const y = rr(-0.02, 0.12, r);
    const len = rr(0.15, 0.3, r);
    const t = new THREE.CylinderGeometry(0.006, 0.006, len, 3);
    t.rotateZ(Math.PI / 2 + rr(-0.4, 0.4, r));
    t.rotateY(-a + rr(-0.3, 0.3, r));
    t.translate(Math.cos(a) * rad, y + Math.abs(Math.cos(a * 3)) * 0.02, Math.sin(a) * rad);
    paint(t, r() < 0.5 ? '#6b5235' : '#8b6d45');
    t.deleteAttribute('uv');
    twigs.push(t.toNonIndexed());
  }
  const bowl = new THREE.SphereGeometry(0.27, 16, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
  bowl.translate(0, 0.13, 0);
  paint(bowl, '#5e4730');
  bowl.deleteAttribute('uv');
  twigs.push(bowl.toNonIndexed());
  const m = mesh(mergeGeometries(twigs), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  g.add(m);
  // soft lining
  const lining = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a08a6a', roughness: 1 }));
  lining.position.y = 0.04;
  g.add(lining);
  return g;
}

/** Floating dust motes / pollen catching the low sun */
export function createMotes(count = 1600) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const r = mulberry32(17);
  const zones = [[0, 76, 22, 5], [-50, 22, 14, 22], [-18, -30, 16, 4], [30, -82, 26, 4], [76, 24, 30, 5]];
  for (let i = 0; i < count; i++) {
    const [x, z, rad, hgt] = zones[i % zones.length];
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
    pos[i * 3] = x + Math.cos(a) * d;
    pos[i * 3 + 1] = heightAt(pos[i * 3], z + Math.sin(a) * d) + 0.3 + r() * hgt;
    pos[i * 3 + 2] = z + Math.sin(a) * d;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({
    size: 0.05, map: softDotTexture('rgba(255,240,200,1)', 'rgba(255,220,150,0)'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe2a6', opacity: 0.9,
  });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = globalUniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = position.x * 1.7 + position.z * 2.3;
        transformed += vec3(sin(uTime*0.3 + ph)*0.6, sin(uTime*0.23 + ph*1.3)*0.4, cos(uTime*0.27 + ph)*0.6);`);
  };
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  return pts;
}

export { stoneMat, woodMat, ironMat, greenIron, glowTex };

/** Classic black-and-white football: white ball with 12 black pentagon patches, a little grass-stained. */
export function createFootball(radius = 0.105) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.45 });
  const black = new THREE.MeshStandardMaterial({ color: '#1c1c20', roughness: 0.5 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 20), white);
  ball.castShadow = true;
  g.add(ball);
  // the 12 vertices of an icosahedron give the pentagon centres of a truncated icosahedron
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const pos = ico.attributes.position;
  const seen = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    if (seen.some(o => o.distanceTo(v) < 1e-3)) continue;
    seen.push(v.clone());
  }
  for (const n of seen) {
    // a pentagon that hugs the sphere: a shallow 5-sided cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.36, radius * 0.36, radius * 0.06, 5), black);
    cap.position.copy(n).multiplyScalar(radius * 0.985);
    cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    g.add(cap);
  }
  // a grass stain on one side
  const stain = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.004, 16, 8, 0, Math.PI * 0.7, Math.PI * 0.55, Math.PI * 0.35),
    new THREE.MeshStandardMaterial({ color: '#7a8a4a', transparent: true, opacity: 0.35, roughness: 1, depthWrite: false }));
  g.add(stain);
  return g;
}
