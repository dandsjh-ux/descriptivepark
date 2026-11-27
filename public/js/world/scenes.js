import * as THREE from 'three';
import {
  heightAt, SPOTS, streamCurve, STREAM_HALF_W, POND, WATER_Y, PATHS, distStream, isLawn,
} from './layout.js';
import { SCENES, OAK, OAK_FEATURES } from './paths.js';
import {
  clamp, lerp, smoothstep, mulberry32, rr, canvasTex, softDotTexture, ease, taperedTube,
} from './util.js';
import {
  createFountain, createBench, createLamp, createGate, createBridge, createBin, createNoticeBoard,
  createBicycle, createPicnic, createKite, createNest, daisyGeometry, scatterFlowers,
} from './props.js';
import { createGreatOak, barkTex } from './trees.js';
import { Person, createNet, createCane, stripeTexture, floralTexture, knitTexture } from './people.js';
import {
  Bird, Pigeon, Chick, Squirrel, Fish, Duck, Fox, Rabbit, Dragonfly, Butterfly, WaterStrider, Dog,
} from './animals.js';
import { Ripples } from './water.js';

const G = (x, z) => heightAt(x, z);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const faceDir = (obj, dx, dz) => { obj.rotation.y = Math.atan2(dx, dz); };
const facePoint = (obj, x, z) => faceDir(obj, x - obj.position.x, z - obj.position.z);

/**
 * Progress (0..1) of an action of natural length L seconds that starts at scene time ts.
 * If the remaining window (ts..te) is shorter than L the action is sped up to fit.
 */
function act(t, ts, L, D, te = 1) {
  if (t <= ts) return 0;
  const win2 = Math.max(0.001, (te - ts) * D);
  const speed = Math.max(1, L / win2);
  return clamp(((t - ts) * D * speed) / L);
}

/** Fires once when cond becomes true; re-arms when it becomes false (so replays work). */
class Triggers {
  constructor() { this.s = new Map(); }
  on(key, cond) {
    const was = this.s.get(key) || false;
    this.s.set(key, cond);
    return cond && !was;
  }
}

/** A path made of waypoints with arc-length lookup (for walking characters). */
class Walkway {
  constructor(pts) {
    this.pts = pts.map(([x, z]) => V(x, 0, z));
    this.len = [0];
    for (let i = 1; i < this.pts.length; i++) this.len.push(this.len[i - 1] + this.pts[i].distanceTo(this.pts[i - 1]));
    this.total = this.len[this.len.length - 1];
  }
  at(d, out = new THREE.Vector3(), dir = null) {
    d = clamp(d, 0, this.total);
    let i = 1;
    while (i < this.pts.length - 1 && this.len[i] < d) i++;
    const a = this.pts[i - 1], b = this.pts[i];
    const k = (d - this.len[i - 1]) / (this.len[i] - this.len[i - 1] || 1);
    out.copy(a).lerp(b, k);
    out.y = G(out.x, out.z);
    if (dir) dir.copy(b).sub(a).normalize();
    return out;
  }
}

function makeBoy() {
  const boy = new Person({
    child: true, skin: '#f2c6a0', topMat: new THREE.MeshStandardMaterial({ map: stripeTexture('#e8463a', '#f6f1e6', 10), roughness: 0.8 }),
    bottom: '#2f5d9a', shorts: true, boots: '#f2c21a', hair: '#7a4a24', hairStyle: 'short', hat: 'cap', hatColor: '#d6332a',
    sleeves: 'short',
  });
  return boy;
}

// ============================================================ 1. Fountain
function buildFountain(ctx) {
  const g = new THREE.Group();
  const C = SPOTS.fountain;
  const F = createFountain();
  g.add(F.group);
  const ripples = new Ripples(F.waters.map(w => w.material));
  const r = mulberry32(101);

  // benches, lamps, bins around the plaza
  const ring = (a, rad) => V(C.x + Math.cos(a) * rad, 0, C.z + Math.sin(a) * rad);
  const benchAngles = [2.88, 1.98, 1.05, 0.2, -1.5];
  const benches = benchAngles.map(a => {
    const b = createBench();
    const p = ring(a, 12.8);
    b.position.set(p.x, G(p.x, p.z), p.z);
    faceDir(b, C.x - p.x, C.z - p.z);
    g.add(b);
    return b;
  });
  for (const a of [2.6, 1.85, 1.3, 0.55, -1.1, -1.95]) {
    const l = createLamp(true);
    const p = ring(a, 14.2);
    l.position.set(p.x, G(p.x, p.z), p.z);
    g.add(l);
  }
  for (const a of [2.45, 0.62, -1.3]) {
    const b = createBin();
    const p = ring(a, 13.6);
    b.position.set(p.x, G(p.x, p.z), p.z);
    g.add(b);
  }
  // entrance avenue lamps
  for (let z = 96; z <= 126; z += 10) {
    for (const x of [-3, 3]) {
      const l = createLamp(true);
      l.position.set(x, G(x, z), z);
      g.add(l);
    }
  }
  const gate = createGate(SPOTS.southGate, 0, { sign: [['WILLOW PARK', 70, 64]] });
  g.add(gate.group);
  const board = createNoticeBoard();
  board.position.set(4.2, G(4.2, 121), 121);
  board.rotation.y = -0.9;
  g.add(board);
  // bicycle leaning against a lamp post near the avenue
  const bikeHolder = new THREE.Group();
  const bike = createBicycle('#3a7ab8');
  bike.rotation.x = 0.22;
  bikeHolder.add(bike);
  bikeHolder.position.set(-3.55, G(-3.55, 106), 106.6);
  bikeHolder.rotation.y = Math.PI / 2 + 0.08;
  g.add(bikeHolder);

  // ---- elderly couple on the west bench
  const bench = benches[0];
  const grandpa = new Person({
    skin: '#e3b393', topMat: new THREE.MeshStandardMaterial({ map: knitTexture('#7a5a3a'), roughness: 0.95 }),
    bottom: '#5a5a62', shoes: '#2a1a14', hair: '#d8d8d8', hairStyle: 'bald', hat: 'flatcap', hatColor: '#6b5a48',
    glasses: true, belly: true, brow: '#e8e8e8', build: 1.05,
  });
  const grandma = new Person({
    skin: '#f0c8a8', topMat: new THREE.MeshStandardMaterial({ map: knitTexture('#a98bc4'), roughness: 0.95 }),
    skirt: true, skirtMat: new THREE.MeshStandardMaterial({ map: floralTexture('#2f4f7a', ['#f2a0b8', '#ffffff', '#f6d56a']), side: THREE.DoubleSide, roughness: 0.9 }),
    skirtLen: 0.62, tights: '#d8b49a', hair: '#f4f2ee', hairStyle: 'bun', glasses: true, brow: '#dddddd', shoes: '#5a3030',
  });
  grandpa.sit(0.46); grandma.sit(0.46);
  grandpa.root.position.set(-0.45, 0, -0.04);
  grandma.root.position.set(0.47, 0, -0.04);
  grandpa.spine.rotation.x = 0.12;
  grandma.spine.rotation.x = 0.08;
  bench.add(grandpa.root, grandma.root);
  // skirt drapes over the knees when seated
  grandma.skirt.rotation.x = -1.2;
  grandma.skirt.position.set(0, -0.05, 0.2);
  grandma.skirt.scale.set(1, 0.7, 1);

  // grandpa: paper bag of crumbs in left hand, tossing with right
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.07), new THREE.MeshStandardMaterial({ color: '#c8a878', roughness: 1 }));
  bag.position.set(0, -0.05, 0.03);
  grandpa.hand.L.add(bag);
  grandpa.sh.L.rotation.x = -0.55; grandpa.el.L.rotation.x = -1.0;
  const cane = createCane();
  cane.position.set(-1.02, 0, 0.12);
  cane.rotation.z = -0.25;
  bench.add(cane);
  // grandma: knitting needles + red knitting + yarn ball
  const needleMat = new THREE.MeshStandardMaterial({ color: '#c0c0c8', metalness: 0.8, roughness: 0.3 });
  for (const h of [grandma.hand.L, grandma.hand.R]) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 5), needleMat);
    n.rotation.x = 1.2;
    n.position.z = 0.05;
    h.add(n);
  }
  const knit = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.16), new THREE.MeshStandardMaterial({ map: knitTexture('#c0303a'), side: THREE.DoubleSide, roughness: 1 }));
  knit.position.set(-0.08, -0.08, 0.06);
  grandma.hand.R.add(knit);
  const yarn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshStandardMaterial({ map: knitTexture('#c0303a'), roughness: 1 }));
  yarn.position.set(0.82, 0.52, 0.0);
  bench.add(yarn);
  const yarnLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#c0303a' }));
  g.add(yarnLine);
  // thermos & a red balloon tied to the bench arm
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 12), new THREE.MeshStandardMaterial({ color: '#2a6a4a', metalness: 0.4, roughness: 0.4 }));
  thermos.position.set(-0.85, 0.6, 0.05);
  bench.add(thermos);
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), new THREE.MeshStandardMaterial({ color: '#e8262e', roughness: 0.25, metalness: 0.05, emissive: '#400000' }));
  balloon.scale.set(1, 1.2, 1);
  bench.add(balloon);
  const balloonString = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#eeeeee' }));
  bench.add(balloonString);
  const dog = new Dog();
  dog.group.position.set(-1.25, 0, 0.75);
  dog.group.rotation.y = 0.9;
  bench.add(dog.group);

  // crumbs
  const crumbs = new CrumbParticles(g);

  // ---- birds at the fountain
  const birds = [];
  const rimBird = (style, a, rad, y, ph) => {
    const b = new Bird(style, 1.15);
    b.group.position.set(C.x + Math.cos(a) * rad, y, C.z + Math.sin(a) * rad);
    faceDir(b.group, -Math.cos(a), -Math.sin(a));
    b.phase = ph;
    g.add(b.group);
    birds.push({ b, a, rad, y, ph, style });
    return b;
  };
  rimBird('sparrow', -0.42, 4.62, 0.82, 0.2);
  rimBird('bluetit', -0.12, 4.62, 0.82, 1.1);
  rimBird('sparrow', 0.12, 4.62, 0.82, 2.0);
  rimBird('finch', 0.36, 4.62, 0.82, 0.7);
  rimBird('robin', 0.62, 4.62, 0.82, 2.6);
  rimBird('sparrow', -0.85, 4.62, 0.82, 1.6);
  rimBird('blackbird', 1.9, 4.62, 0.82, 0.4);
  rimBird('robin', 0.75, 2.24, 2.32, 1.3);
  rimBird('bluetit', -0.6, 2.24, 2.32, 0.1);
  const bather = new Bird('sparrow', 1.15);
  bather.group.position.set(C.x + Math.cos(0.15) * 4.15, 0.56, C.z + Math.sin(0.15) * 4.15);
  g.add(bather.group);
  // pigeons pecking near the couple's feet + a few elsewhere
  const pigeons = [];
  for (let i = 0; i < 9; i++) {
    const p = new Pigeon();
    g.add(p.group);
    const near = i < 6;
    const cx = near ? -9.7 + rr(-1.2, 1.2, r) : C.x + rr(-8, 8, r);
    const cz = near ? 78.7 + rr(-1.4, 1.4, r) : C.z + rr(6, 11, r) * (r() < 0.5 ? 1 : -1);
    p.group.position.set(cx, G(cx, cz), cz);
    pigeons.push({ p, cx, cz, ph: r() * 10, rad: rr(0.4, 1.0, r) });
  }
  // petals floating on the basin water & coins on the bottom
  const petalInst = new THREE.InstancedMesh(new THREE.CircleGeometry(0.035, 6).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#ffc8d8', roughness: 0.6, side: THREE.DoubleSide }), 40);
  const petalData = Array.from({ length: 40 }, () => ({ a: r() * 6.28, rad: rr(2.8, 4.3, r), sp: rr(0.01, 0.04, r) }));
  g.add(petalInst);
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 12),
    new THREE.MeshStandardMaterial({ color: '#d8a840', metalness: 1, roughness: 0.25 }), 34);
  const d = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.28, rad = rr(2.7, 4.2, r);
    d.position.set(C.x + Math.cos(a) * rad, 0.31, C.z + Math.sin(a) * rad);
    d.rotation.set(rr(-0.2, 0.2, r), 0, rr(-0.2, 0.2, r));
    d.updateMatrix();
    coins.setMatrixAt(i, d.matrix);
    coins.setColorAt(i, col.set(r() < 0.5 ? '#ffd27a' : '#c87a4a'));
  }
  g.add(coins);

  const trig = new Triggers();
  let rippleClock = 0, jetClock = 0;
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();

  return {
    group: g, center: V(C.x, 0, C.z),
    audio: { fountain: 1, birds: 1, wind: 0.35, water: 0, ducks: 0, chicks: 0 },
    update(t, time, dt, D) {
      // water curtains & fountain spray
      for (const c of F.curtains) c.material.map.offset.y = -time * 0.9;
      jetClock += dt;
      if (jetClock > 0.05) {
        jetClock = 0;
        ctx.splashes.emit(C.x, 4.0, C.z, 2, 0.35, 1.6, 3.33);
        const a = Math.random() * 6.28;
        ctx.splashes.emit(C.x + Math.cos(a) * 2.46, 0.62, C.z + Math.sin(a) * 2.46, 2, 0.5, 0.9, 0.6);
        const a2 = Math.random() * 6.28;
        ctx.splashes.emit(C.x + Math.cos(a2) * 1.22, 2.24, C.z + Math.sin(a2) * 1.22, 1, 0.4, 0.7, 2.23);
      }
      rippleClock += dt;
      if (rippleClock > 0.45) {
        rippleClock = 0;
        const a = Math.random() * 6.28;
        ripples.add(C.x + Math.cos(a) * 2.5, C.z + Math.sin(a) * 2.5, 0.5, time);
      }
      // grandpa tosses crumbs every few seconds
      const cyc = (time % 5.5) / 5.5;
      const toss = smoothstep(0.0, 0.12, cyc) * (1 - smoothstep(0.18, 0.3, cyc));
      grandpa.sh.R.rotation.x = -0.5 - toss * 0.9;
      grandpa.el.R.rotation.x = -1.0 + toss * 0.8;
      grandpa.sh.R.rotation.z = -0.1 - toss * 0.25;
      if (trig.on('toss', cyc > 0.14 && cyc < 0.3)) {
        grandpa.hand.R.getWorldPosition(tmpA);
        crumbs.throw(tmpA, bench, 9);
      }
      grandpa.idle(time, 0); grandma.idle(time, 2);
      // grandma knits
      const k = Math.sin(time * 5.5);
      grandma.sh.L.rotation.x = -0.7 + k * 0.05; grandma.el.L.rotation.x = -1.05 - k * 0.12;
      grandma.sh.R.rotation.x = -0.7 - k * 0.05; grandma.el.R.rotation.x = -1.05 + k * 0.12;
      grandma.sh.L.rotation.z = -0.2; grandma.sh.R.rotation.z = 0.2;
      grandma.neck.rotation.x = 0.35;
      // every so often they turn to each other and share a laugh
      const chat = (time % 14) / 14;
      const look = smoothstep(0.55, 0.62, chat) * (1 - smoothstep(0.85, 0.92, chat));
      const laugh = look * Math.max(0, Math.sin(time * 9)) * smoothstep(0.65, 0.7, chat) * (1 - smoothstep(0.8, 0.85, chat));
      grandpa.neck.rotation.y = -look * 0.6 + Math.sin(time * 0.3) * 0.1;
      grandpa.neck.rotation.x = 0.1 + (1 - look) * 0.15 - laugh * 0.15;
      grandma.neck.rotation.y = look * 0.55;
      grandma.neck.rotation.x = 0.35 * (1 - look) - laugh * 0.12;
      grandma.mouth.scale.y = 1 + laugh * 1.5;
      grandpa.mouth.scale.y = 1 + laugh * 1.5;
      dog.update(time);
      // yarn & balloon
      grandma.hand.R.getWorldPosition(tmpA);
      yarn.getWorldPosition(tmpB);
      yarnLine.geometry.setFromPoints([tmpB, tmpA]);
      const bx = 0.97 + Math.sin(time * 0.8) * 0.08, by = 1.65 + Math.sin(time * 1.3) * 0.04, bz = Math.cos(time * 0.6) * 0.1;
      balloon.position.set(bx, by, bz);
      balloonString.geometry.setFromPoints([V(0.95, 0.68, 0.0), V(bx, by - 0.2, bz)]);
      crumbs.update(dt);
      // birds drink, hop and preen
      for (const o of birds) {
        const tt = time + o.ph * 3;
        const hopCycle = (tt * 0.13) % 1;
        if (hopCycle < 0.06 && o.rad > 4) {
          const h = Math.sin((hopCycle / 0.06) * Math.PI);
          o.b.group.position.y = o.y + h * 0.06;
          o.b.peck(0);
          o.b.flap(time * 40, 0.4 * h);
        } else {
          o.b.group.position.y = o.y;
          o.b.fold();
          o.b.drink(tt);
        }
        o.b.group.rotation.z = 0;
      }
      bather.bathe(time);
      if (Math.random() < dt * 6) {
        bather.group.getWorldPosition(tmpA);
        ctx.splashes.emit(tmpA.x, 0.62, tmpA.z, 3, 0.6, 1.2, 0.6);
      }
      if (trig.on('bathe', (time % 1.5) < 0.1)) ripples.add(bather.group.position.x, bather.group.position.z, 0.4, time);
      // pigeons
      for (const o of pigeons) {
        const tt = time * 0.25 + o.ph;
        const target = crumbs.nearest(o.cx, o.cz);
        const cx = target ? lerp(o.cx, target.x, 0.6) : o.cx;
        const cz = target ? lerp(o.cz, target.z, 0.6) : o.cz;
        const x = cx + Math.sin(tt) * o.rad, z = cz + Math.cos(tt * 0.8) * o.rad;
        const px = o.p.group.position.x, pz = o.p.group.position.z;
        o.p.group.position.set(lerp(px, x, 0.04), G(x, z), lerp(pz, z, 0.04));
        const dx = x - px, dz = z - pz;
        if (dx * dx + dz * dz > 0.0004) o.p.group.rotation.y = lerp(o.p.group.rotation.y, Math.atan2(dx, dz), 0.1);
        const pk = Math.pow(Math.max(0, Math.sin(time * 2.2 + o.ph * 5)), 6);
        o.p.peck(pk);
        o.p.neck.position.z = 0.045 + Math.sin(time * 9 + o.ph) * 0.012 * (1 - pk);
      }
      // floating petals
      for (let i = 0; i < petalData.length; i++) {
        const p = petalData[i];
        p.a += p.sp * dt;
        d.position.set(C.x + Math.cos(p.a) * p.rad, 0.612, C.z + Math.sin(p.a) * p.rad);
        d.rotation.set(0, p.a * 3, 0);
        d.updateMatrix();
        petalInst.setMatrixAt(i, d.matrix);
      }
      petalInst.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Breadcrumbs thrown by grandpa: fall, then sit on the plaza until pecked. */
class CrumbParticles {
  constructor(parent) {
    this.n = 60;
    this.pos = new Float32Array(this.n * 3).fill(-999);
    this.vel = new Float32Array(this.n * 3);
    this.age = new Float32Array(this.n).fill(99);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({ color: '#d9b77a', size: 0.035 }));
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.i = 0;
    this.dir = new THREE.Vector3();
  }
  throw(from, bench, n) {
    bench.getWorldDirection(this.dir);
    for (let k = 0; k < n; k++) {
      const i = this.i++ % this.n;
      this.pos.set([from.x, from.y, from.z], i * 3);
      const s = rr(1.2, 2.6);
      this.vel.set([this.dir.x * s + rr(-0.6, 0.6), rr(1.0, 2.0), this.dir.z * s + rr(-0.6, 0.6)], i * 3);
      this.age[i] = 0;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] > 9) { this.pos[i * 3 + 1] = -999; continue; }
      const y0 = heightAt(this.pos[i * 3], this.pos[i * 3 + 2]) + 0.01;
      if (this.pos[i * 3 + 1] > y0) {
        this.vel[i * 3 + 1] -= 9.8 * dt;
        for (let a = 0; a < 3; a++) this.pos[i * 3 + a] += this.vel[i * 3 + a] * dt;
        if (this.pos[i * 3 + 1] < y0) this.pos[i * 3 + 1] = y0;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  nearest(x, z) {
    let best = null, bd = 9;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] > 7 || this.pos[i * 3 + 1] < -100) continue;
      const dx = this.pos[i * 3] - x, dz = this.pos[i * 3 + 2] - z;
      const dd = dx * dx + dz * dz;
      if (dd < bd) { bd = dd; best = { x: this.pos[i * 3], z: this.pos[i * 3 + 2] }; }
    }
    return best;
  }
}

// ============================================================ 2. Great Oak
function buildOak(ctx) {
  const g = new THREE.Group();
  const oak = createGreatOak();
  ctx.scene.add(oak.group); // landmark: never culled with the scene's small details
  const wood = oak.group.children[0];
  const ray = new THREE.Raycaster();
  const surface = (from, dir) => {
    ray.set(from, dir.normalize());
    const hit = ray.intersectObject(wood, false)[0];
    return hit;
  };
  const down = V(0, -1, 0);

  // squirrel on its stub
  const squirrel = new Squirrel();
  const sqHit = surface(oak.perches.squirrel.clone().add(V(0, 0.45, 0)), down.clone());
  const sqBase = sqHit ? sqHit.point.clone() : oak.perches.squirrel.clone();
  squirrel.group.position.copy(sqBase);
  const sqOut = V(sqBase.x - OAK.x, 0, sqBase.z - OAK.z).normalize();
  // face out and a little toward the approaching camera
  faceDir(squirrel.group, sqOut.x * Math.cos(-0.7) - sqOut.z * Math.sin(-0.7), sqOut.x * Math.sin(-0.7) + sqOut.z * Math.cos(-0.7));
  const sqRot = squirrel.group.quaternion.clone();
  squirrel.group.scale.setScalar(1.25);
  g.add(squirrel.group);
  // dash path: along the stub to the trunk, then spiral up the bark
  const dash = [];
  const aS = Math.atan2(sqBase.z - OAK.z, sqBase.x - OAK.x);
  dash.push(sqBase.clone());
  for (let i = 0; i <= 24; i++) {
    const k = i / 24;
    const a = aS + k * Math.PI * 2.4;
    const rad = lerp(1.55, 1.15, k);
    dash.push(V(OAK.x + Math.cos(a) * rad, sqBase.y + 0.2 + k * 7.5, OAK.z + Math.sin(a) * rad));
  }
  const dashCurve = new THREE.CatmullRomCurve3(dash);

  // nest with three hungry chicks
  const nest = createNest();
  const nHit = surface(oak.perches.nest.clone().add(V(0, 0.35, 0)), down.clone());
  const nestBase = nHit ? nHit.point.clone() : oak.perches.nest.clone();
  nest.position.copy(nestBase).add(V(0, -0.03, 0));
  g.add(nest);
  const nestOut = V(nestBase.x - OAK.x, 0, nestBase.z - OAK.z).normalize();
  const chicks = [V(-0.08, 0.05, 0.04), V(0.08, 0.05, 0.03), V(0.0, 0.05, -0.07)].map((p, i) => {
    const c = new Chick();
    c.group.position.copy(p);
    c.group.scale.setScalar(1.15);
    faceDir(c.group, -nestOut.x * 0.3 + Math.cos(i * 2.1) * 0.6, -nestOut.z * 0.3 + Math.sin(i * 2.1) * 0.6);
    nest.add(c.group);
    return c;
  });
  // parent robin flying in with a worm
  const parent = new Bird('robin', 1.35);
  g.add(parent.group);
  const worm = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.05, 2, 5), new THREE.MeshStandardMaterial({ color: '#d27a7a', roughness: 0.5 }));
  worm.rotation.z = Math.PI / 2;
  worm.position.set(0, 0.008, 0.06);
  parent.neck.add(worm);
  const perchP = nestBase.clone().add(nestOut.clone().multiplyScalar(0.26)).add(V(0, 0.15, 0));
  const tangent = V(-nestOut.z, 0, nestOut.x);
  const flyIn = new THREE.CatmullRomCurve3([
    nestBase.clone().add(nestOut.clone().multiplyScalar(9)).add(tangent.clone().multiplyScalar(-4)).add(V(0, 3, 0)),
    nestBase.clone().add(nestOut.clone().multiplyScalar(4)).add(tangent.clone().multiplyScalar(-1.5)).add(V(0, 1.2, 0)),
    perchP.clone().add(nestOut.clone().multiplyScalar(0.8)).add(V(0, 0.3, 0)),
    perchP,
  ]);
  const flyOut = new THREE.CatmullRomCurve3([
    perchP,
    perchP.clone().add(nestOut.clone().multiplyScalar(1.5)).add(V(0, 0.6, 0)),
    nestBase.clone().add(nestOut.clone().multiplyScalar(8)).add(tangent.clone().multiplyScalar(5)).add(V(0, 2.5, 0)),
  ]);

  // kite
  const kite = createKite();
  kite.group.position.copy(oak.perches.kite);
  const kOut = V(oak.perches.kite.x - OAK.x, 0, oak.perches.kite.z - OAK.z).normalize();
  faceDir(kite.group, -kOut.x * 0.5 - kOut.z, -kOut.z * 0.5 + kOut.x);
  kite.group.rotateZ(0.5);
  kite.group.rotateX(-0.25);
  g.add(kite.group);

  // carved heart in the bark, facing visitors from the fountain
  const a0 = Math.atan2(SPOTS.fountain.z - OAK.z, SPOTS.fountain.x - OAK.x) + 0.22;
  const hHit = surface(V(OAK.x + Math.cos(a0) * 6, oak.baseY + 2.2, OAK.z + Math.sin(a0) * 6), V(-Math.cos(a0), 0, -Math.sin(a0)));
  if (hHit) {
    const tex = canvasTex(256, 256, (c, w) => {
      c.clearRect(0, 0, w, w);
      c.strokeStyle = 'rgba(40,24,12,0.9)'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(128, 210);
      c.bezierCurveTo(20, 130, 40, 30, 128, 80);
      c.bezierCurveTo(216, 30, 236, 130, 128, 210);
      c.stroke();
      c.strokeStyle = 'rgba(225,196,150,0.55)'; c.lineWidth = 3;
      c.stroke();
      c.font = 'bold 54px Georgia'; c.textAlign = 'center';
      c.fillStyle = 'rgba(40,24,12,0.9)';
      c.fillText('E + J', 128, 150);
      c.font = 'bold 30px Georgia';
      c.fillText('1962', 128, 186);
    });
    const heart = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    heart.position.copy(hHit.point).addScaledVector(hHit.face.normal.clone().transformDirection(wood.matrixWorld), 0.02);
    heart.lookAt(heart.position.clone().add(hHit.face.normal.clone().transformDirection(wood.matrixWorld)));
    g.add(heart);
  }
  // bird box on the trunk & bracket fungi
  const boxA = a0 + 1.2;
  const bHit = surface(V(OAK.x + Math.cos(boxA) * 6, oak.baseY + 3.6, OAK.z + Math.sin(boxA) * 6), V(-Math.cos(boxA), 0, -Math.sin(boxA)));
  if (bHit) {
    const box = new THREE.Group();
    const wm = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.2), wm); b.castShadow = true; box.add(b);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.26), new THREE.MeshStandardMaterial({ color: '#3a5a3a' }));
    roof.position.set(0, 0.17, 0.02); roof.rotation.x = 0.25; box.add(roof);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.035, 12), new THREE.MeshBasicMaterial({ color: '#120a05' }));
    hole.position.set(0, 0.05, 0.101); box.add(hole);
    box.position.copy(bHit.point).add(V(Math.cos(boxA) * 0.1, 0, Math.sin(boxA) * 0.1));
    faceDir(box, Math.cos(boxA), Math.sin(boxA));
    g.add(box);
  }
  const fungusMat = new THREE.MeshStandardMaterial({ color: '#d9b98a', roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const fa = a0 + 2.6 + i * 0.25;
    const fy = oak.baseY + 0.6 + (i % 3) * 0.28;
    const fh = surface(V(OAK.x + Math.cos(fa) * 6, fy, OAK.z + Math.sin(fa) * 6), V(-Math.cos(fa), 0, -Math.sin(fa)));
    if (!fh) continue;
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.05, 14, 1, false, 0, Math.PI), fungusMat);
    f.position.copy(fh.point);
    f.rotation.y = -fa + Math.PI / 2;
    g.add(f);
  }
  // bluebells around the roots
  const r = mulberry32(5);
  const bb = scatterFlowers(daisyGeometry('#ffffff', '#ffffff', 0.22, 0.8), 900, () => {
    const a = r() * 6.28, dd = 2.5 + Math.sqrt(r()) * 9;
    const x = OAK.x + Math.cos(a) * dd, z = OAK.z + Math.sin(a) * dd;
    return isLawn(x, z, 0.3) ? [x, z, 1] : null;
  }, ['#6a6ae6', '#7d5fd6', '#8a8af0'], r);
  g.add(bb);
  // a couple of other birds in the branches
  const extra = [];
  for (const [u, style] of [[0.35, 'bluetit'], [0.68, 'finch']]) {
    const b = new Bird(style, 1.2);
    const a = OAK_FEATURES.nest.a + (u - 0.5) * 6;
    const hit = surface(V(OAK.x + Math.cos(a) * 5, oak.baseY + 4 + u * 16 + 2, OAK.z + Math.sin(a) * 5), down.clone());
    if (hit && hit.point.y > oak.baseY + 4) {
      b.group.position.copy(hit.point);
      b.group.rotation.y = r() * 6;
      g.add(b.group);
      extra.push(b);
    }
  }

  const trig = new Triggers();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  return {
    group: g, center: V(OAK.x, 10, OAK.z), actors: { nest, squirrel, kite: kite.group, perches: oak.perches, nestBase },
    audio: { fountain: 0, birds: 1.2, wind: 0.6, leaves: 1, water: 0, chicks: 1, ducks: 0 },
    update(t, time, dt, D) {
      // shafts of light shimmer
      for (const s of oak.shafts.children) s.material.opacity = s.userData.base * (0.7 + 0.3 * Math.sin(time * 0.6 + s.userData.phase));
      // squirrel: nibble → alert → dash up the trunk
      const kd = act(t, 0.31, 3.2, D, 0.6);
      if (kd <= 0) {
        squirrel.group.visible = true;
        squirrel.group.position.copy(sqBase);
        squirrel.group.quaternion.copy(sqRot);
        const alert = smoothstep(0.27, 0.3, t);
        squirrel.pose(time, { nibble: 1 - alert, alert });
        squirrel.acorn.visible = true;
      } else if (kd < 1) {
        squirrel.acorn.visible = false;
        const k = ease(kd);
        dashCurve.getPointAt(k, tmp);
        dashCurve.getTangentAt(Math.min(0.999, k), tmp2);
        squirrel.group.position.copy(tmp);
        const outward = V(tmp.x - OAK.x, 0, tmp.z - OAK.z).normalize();
        squirrel.group.up.copy(outward);
        squirrel.group.lookAt(tmp.clone().add(tmp2));
        squirrel.run(time);
      } else squirrel.group.visible = false;

      // parent robin arrives with a worm, feeds, leaves
      const kin = act(t, 0.39, 2.6, D, 0.55);
      const kout = act(t, 0.56, 2.2, D, 0.75);
      let beg = 0.45;
      if (kin <= 0) parent.group.visible = false;
      else if (kin < 1) {
        parent.group.visible = true;
        flyIn.getPointAt(ease(kin), tmp);
        flyIn.getTangentAt(Math.min(0.99, ease(kin)), tmp2);
        parent.group.position.copy(tmp);
        faceDir(parent.group, tmp2.x, tmp2.z);
        parent.flap(time * 38, 1 - smoothstep(0.85, 1, kin) * 0.6);
        worm.visible = true;
        beg = 0.6 + kin * 0.4;
      } else if (kout <= 0) {
        parent.group.visible = true;
        parent.group.position.copy(perchP);
        facePoint(parent.group, nestBase.x, nestBase.z);
        parent.fold();
        const feed = act(t, 0.47, 1.2, D, 0.55);
        parent.peck(Math.sin(feed * Math.PI) * 0.9);
        worm.visible = feed < 0.6;
        beg = 1;
      } else if (kout < 1) {
        flyOut.getPointAt(ease(kout), tmp);
        flyOut.getTangentAt(Math.min(0.99, ease(kout)), tmp2);
        parent.group.position.copy(tmp);
        faceDir(parent.group, tmp2.x, tmp2.z);
        parent.flap(time * 38, 1);
        parent.peck(0);
        worm.visible = false;
        beg = 0.6;
      } else parent.group.visible = false;
      chicks.forEach(c => c.beg(time, beg));
      if (trig.on('peep', beg > 0.9)) ctx.sound('chirp', { n: 6 });

      kite.update(time);
      for (const b of extra) { b.peck(Math.pow(Math.max(0, Math.sin(time * 1.3 + b.phase)), 8)); }
    },
  };
}

// ============================================================ 3. Stream
function nearestOnStream(x, z) {
  let best = 0, bd = Infinity;
  const p = new THREE.Vector3();
  for (let i = 0; i <= 2000; i++) {
    streamCurve.getPointAt(i / 2000, p);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) { bd = d; best = i / 2000; }
  }
  return best;
}

function buildStream(ctx) {
  const g = new THREE.Group();
  const r = mulberry32(303);
  const ripples = new Ripples([ctx.streamMesh.material]);
  const P = new THREE.Vector3(), T = new THREE.Vector3();

  // fish holding station in the current
  const fishes = [];
  const fishCols = ['#7a6a4a', '#8a7a5a', '#6a6a58', '#c8782a', '#9a8a6a', '#7a7a6a', '#d88a3a', '#6a5a40', '#8a8070'];
  for (let i = 0; i < 9; i++) {
    const f = new Fish(fishCols[i], rr(0.13, 0.24, r));
    const s = nearestOnStream(rr(-29, -13, r), -30.5);
    fishes.push({ f, s, off: rr(-0.9, 0.9, r), ph: r() * 10, dart: rr(4, 9, r) });
    g.add(f.group);
  }
  // dragonflies, striders, kingfisher
  const flies = [];
  for (const [col, x, z] of [['#2a7ad8', -23, -30.5], ['#3aa86a', -17, -29.5], ['#d84a2a', -12, -28.6]]) {
    const d = new Dragonfly(col);
    d.group.scale.setScalar(1.6);
    g.add(d.group);
    flies.push({ d, home: V(x, WATER_Y + 0.5, z), pos: V(x, WATER_Y + 0.5, z), target: V(x, WATER_Y + 0.5, z), wait: 0 });
  }
  const striders = [];
  for (let i = 0; i < 7; i++) {
    const w = new WaterStrider();
    w.group.scale.setScalar(2);
    const s = nearestOnStream(rr(-28, -12, r), -30.5);
    const side = r() < 0.5 ? -1 : 1;
    striders.push({ w, s, off: side * rr(1.0, 1.7, r), ph: r() * 10 });
    g.add(w.group);
  }
  // mayfly swarm dancing in a sunbeam
  const swarmN = 70;
  const swarmGeo = new THREE.BufferGeometry();
  const swarmPos = new Float32Array(swarmN * 3);
  swarmGeo.setAttribute('position', new THREE.BufferAttribute(swarmPos, 3));
  const swarm = new THREE.Points(swarmGeo, new THREE.PointsMaterial({
    size: 0.03, map: softDotTexture('rgba(255,245,220,1)', 'rgba(255,230,180,0)'), color: '#fff0c8',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  swarm.frustumCulled = false;
  g.add(swarm);
  const swarmC = V(-20.5, 0.75, -29.6);

  // the boy with a net, ankle-deep in his wellies
  const boy = makeBoy();
  const sBoy = nearestOnStream(-15, -31);
  streamCurve.getPointAt(sBoy, P); streamCurve.getTangentAt(sBoy, T);
  let nrm = V(-T.z, 0, T.x);
  if (nrm.z > 0) nrm.negate(); // north bank
  const boyPos = P.clone().addScaledVector(nrm, STREAM_HALF_W + 0.85);
  boy.root.position.set(boyPos.x, G(boyPos.x, boyPos.z), boyPos.z);
  faceDir(boy.root, -nrm.x, -nrm.z);
  g.add(boy.root);
  const net = createNet();
  boy.root.add(net);
  // jam jar on the bank
  const jar = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16), new THREE.MeshStandardMaterial({ color: '#dff4f0', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1 }));
  glass.position.y = 0.08; jar.add(glass);
  const jw = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.11, 16), new THREE.MeshStandardMaterial({ color: '#7ab0a0', transparent: true, opacity: 0.5 }));
  jw.position.y = 0.06; jar.add(jw);
  const tadpole = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshStandardMaterial({ color: '#222' }));
  tadpole.position.set(0.02, 0.07, 0); jar.add(tadpole);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.003, 4, 16, Math.PI), new THREE.MeshStandardMaterial({ color: '#c8b088' }));
  handle.position.y = 0.16; jar.add(handle);
  const jarPos = boyPos.clone().addScaledVector(nrm, 1.0).addScaledVector(T, 0.7);
  jar.position.set(jarPos.x, G(jarPos.x, jarPos.z), jarPos.z);
  g.add(jar);

  // kingfisher on a dead stick over the water
  const sK = nearestOnStream(-9, -29.5);
  streamCurve.getPointAt(sK, P); streamCurve.getTangentAt(sK, T);
  let kn = V(-T.z, 0, T.x); if (kn.z > 0) kn.negate();
  const stickBase = P.clone().addScaledVector(kn, STREAM_HALF_W + 1.4);
  stickBase.y = G(stickBase.x, stickBase.z) - 0.1;
  const stickTip = P.clone().addScaledVector(kn, 0.3);
  stickTip.y = WATER_Y + 0.75;
  const stickCurve = new THREE.CatmullRomCurve3([stickBase, stickBase.clone().lerp(stickTip, 0.5).add(V(0, 0.25, 0)), stickTip]);
  const stick = new THREE.Mesh(taperedTube(stickCurve, 0.05, 0.015, 10, 6), new THREE.MeshStandardMaterial({ color: '#6a5a48', roughness: 1 }));
  stick.castShadow = true;
  g.add(stick);
  const kf = new Bird('sparrow', 1.25);
  const blue = new THREE.MeshStandardMaterial({ color: '#1a8ad8', roughness: 0.3, metalness: 0.3, emissive: '#05305a', emissiveIntensity: 0.4 });
  const orange = new THREE.MeshStandardMaterial({ color: '#e8762a', roughness: 0.6 });
  kf.group.traverse(o => { if (o.isMesh && o.geometry.type === 'SphereGeometry' && o.material.color.getHex() !== 0x111111) o.material = blue; });
  kf.body.children[1].material = orange; // belly
  const longBeak = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.06, 6), new THREE.MeshStandardMaterial({ color: '#111' }));
  longBeak.rotation.x = Math.PI / 2; longBeak.position.set(0, 0.01, 0.065);
  kf.neck.add(longBeak);
  const kfHome = stickTip.clone().add(V(0, 0.03, 0));
  g.add(kf.group);
  const kfOut = new THREE.CatmullRomCurve3([
    kfHome, kfHome.clone().add(V(0, -0.5, 0)).addScaledVector(T, 1.5),
    kfHome.clone().add(V(0, -0.6, 0)).addScaledVector(T, 6), kfHome.clone().add(V(0, 0.8, 0)).addScaledVector(T, 18),
  ]);

  // forget-me-nots along the banks
  g.add(scatterFlowers(daisyGeometry('#ffffff', '#ffe05a', 0.15, 0.6), 1400, () => {
    streamCurve.getPointAt(rr(0.32, 0.62, r), P);
    const a = r() * 6.28, dd = rr(STREAM_HALF_W + 1.2, STREAM_HALF_W + 4, r);
    const x = P.x + Math.cos(a) * dd, z = P.z + Math.sin(a) * dd;
    return isLawn(x, z, 0) || (distStream(x, z) > STREAM_HALF_W + 1.0 && distStream(x, z) < STREAM_HALF_W + 4) ? [x, z, 1] : null;
  }, ['#7ab0f0', '#8ac0ff', '#9aa8f0'], r));

  const trig = new Triggers();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  return {
    group: g, center: V(-18, 0, -30), actors: { boy, net },
    audio: { fountain: 0, birds: 0.8, wind: 0.3, water: 1, ducks: 0, chicks: 0 },
    update(t, time, dt, D) {
      // fish
      for (const o of fishes) {
        const dartK = Math.pow(Math.max(0, Math.sin(time / o.dart * 6.28 + o.ph)), 30);
        const s = o.s + Math.sin(time * 0.3 + o.ph) * 0.002 + dartK * 0.004;
        streamCurve.getPointAt(clamp(s, 0, 1), P);
        streamCurve.getTangentAt(clamp(s, 0, 1), T);
        const off = o.off + Math.sin(time * 0.7 + o.ph * 2) * 0.35;
        o.f.group.position.set(P.x - T.z * off, WATER_Y - 0.16 - Math.sin(time + o.ph) * 0.04, P.z + T.x * off);
        faceDir(o.f.group, -T.x + Math.sin(time * 1.3 + o.ph) * 0.25, -T.z + Math.cos(time * 1.1 + o.ph) * 0.25);
        o.f.swim(time, 0.4 + dartK * 2);
      }
      // dragonflies: hover, then dart
      for (const o of flies) {
        o.wait -= dt;
        if (o.wait <= 0) {
          o.wait = rr(0.8, 2.8);
          o.target.copy(o.home).add(V(rr(-3, 3), rr(-0.25, 0.6), rr(-1.2, 1.2)));
        }
        o.pos.lerp(o.target, 1 - Math.exp(-4 * dt));
        o.d.group.position.copy(o.pos).add(V(Math.sin(time * 7 + o.home.x) * 0.02, Math.sin(time * 5) * 0.02, 0));
        tmp.copy(o.target).sub(o.pos);
        if (tmp.lengthSq() > 0.01) o.d.group.rotation.y = lerp(o.d.group.rotation.y, Math.atan2(tmp.x, tmp.z), 0.2);
        o.d.flap(time);
      }
      // water striders skate in little bursts
      for (const o of striders) {
        const burst = (time * 0.4 + o.ph) % 1;
        const s = o.s + Math.floor(time * 0.4 + o.ph) * 0.0006 * 0 + smoothstep(0, 0.12, burst) * 0.0012 - 0.0006;
        streamCurve.getPointAt(clamp(s, 0, 1), P);
        streamCurve.getTangentAt(clamp(s, 0, 1), T);
        o.w.group.position.set(P.x - T.z * o.off, WATER_Y + 0.005, P.z + T.x * o.off);
        faceDir(o.w.group, -T.x, -T.z);
        if (trig.on('strider' + o.ph, burst < 0.05)) ripples.add(o.w.group.position.x, o.w.group.position.z, 0.15, time);
      }
      // mayflies
      for (let i = 0; i < swarmN; i++) {
        const ph = i * 1.37;
        swarmPos[i * 3] = swarmC.x + Math.sin(time * 0.8 + ph) * 0.6 + Math.sin(time * 3 + ph * 2) * 0.1;
        swarmPos[i * 3 + 1] = swarmC.y + Math.abs(Math.sin(time * 1.9 + ph)) * 0.6;
        swarmPos[i * 3 + 2] = swarmC.z + Math.cos(time * 0.7 + ph * 1.7) * 0.5;
      }
      swarmGeo.attributes.position.needsUpdate = true;

      // boy: watch, swipe, check the net, shake head
      boy.stand();
      boy.hip.L.rotation.z = 0.18; boy.hip.R.rotation.z = -0.18;
      const crouch = 0.5;
      boy.hip.L.rotation.x = -crouch * 0.6; boy.hip.R.rotation.x = -crouch * 0.6;
      boy.knee.L.rotation.x = crouch; boy.knee.R.rotation.x = crouch;
      boy.hips.position.y = boy.hipsHeight - 0.05;
      boy.spine.rotation.x = 0.35;
      boy.neck.rotation.x = 0.25;
      const s1 = act(t, 0.57, 3.6, D, 0.78);
      const s2 = act(t, 0.82, 3.6, D, 0.99);
      const sw = s1 > 0 && s1 < 1 ? s1 : s2 > 0 && s2 < 1 ? s2 : 0;
      // swipe arc: 0..0.25 lift, 0.25..0.4 sweep, 0.4..0.6 lift out, 0.6..1 inspect
      const sweep = smoothstep(0.25, 0.4, sw) - smoothstep(0.4, 0.55, sw) * 0.0;
      const lift = smoothstep(0.0, 0.2, sw) * (1 - smoothstep(0.25, 0.32, sw)) + smoothstep(0.42, 0.58, sw) * (1 - smoothstep(0.9, 1, sw));
      const idleSway = Math.sin(time * 0.6) * 0.25;
      const yaw = sw ? lerp(-0.6, 0.7, sweep) : idleSway;
      boy.spine.rotation.y = yaw * 0.6;
      net.position.set(0, 0.55, 0.22);
      net.rotation.set(1.15 - lift * 0.9 - (sw ? (1 - lift) * 0.15 : 0), yaw, 0);
      boy.sh.R.rotation.x = -1.2 + lift * 0.4; boy.sh.L.rotation.x = -1.0 + lift * 0.3;
      boy.el.R.rotation.x = -0.3; boy.el.L.rotation.x = -0.5;
      boy.sh.R.rotation.z = -0.25; boy.sh.L.rotation.z = 0.35;
      const inspect = sw > 0.6 ? Math.sin((sw - 0.6) / 0.4 * Math.PI) : 0;
      boy.neck.rotation.y = inspect * Math.sin(time * 9) * 0.35;
      boy.neck.rotation.x = 0.25 + inspect * 0.2;
      if (trig.on('splash1', sw > 0.3 && sw < 0.5)) {
        net.userData.bag.getWorldPosition(tmp);
        ctx.splashes.emit(tmp.x, WATER_Y + 0.02, tmp.z, 26, 1.5, 2.2, WATER_Y);
        ripples.add(tmp.x, tmp.z, 1, time);
        ctx.sound('splash');
        // fish scatter!
        for (const o of fishes) o.ph += 1.3;
      }
      // kingfisher
      const kk = act(t, 0.86, 2.2, D);
      if (kk <= 0) {
        kf.group.visible = true;
        kf.group.position.copy(kfHome);
        faceDir(kf.group, -kn.x, -kn.z);
        kf.fold();
        kf.peck(Math.max(0, Math.sin(time * 0.9)) * 0.25);
        kf.neck.rotation.y = Math.sin(time * 0.7) * 0.5;
      } else if (kk < 1) {
        kfOut.getPointAt(kk, tmp); kfOut.getTangentAt(Math.min(kk, 0.99), tmp2);
        kf.group.position.copy(tmp);
        faceDir(kf.group, tmp2.x, tmp2.z);
        kf.neck.rotation.y = 0;
        kf.flap(time * 45, 1);
      } else kf.group.visible = false;
    },
  };
}

// ============================================================ 4. Wildflower glade
function buildGlade(ctx) {
  const g = new THREE.Group();
  const r = mulberry32(404);
  const fox = new Fox();
  const rabbit = new Rabbit();
  rabbit.group.scale.setScalar(1.15);
  g.add(fox.group, rabbit.group);
  const F0 = V(7.5, 0, -84.4), F1 = V(19.4, 0, -85.7), R0 = V(24.2, 0, -86.2);
  const rabbitRun = new Walkway([[24.2, -86.2], [26.6, -90.6], [24.3, -95.2], [28.6, -100.3], [27, -107], [29, -112]]);
  const foxAway = new Walkway([[24.0, -86.1], [20, -89], [12, -93], [4, -98], [-2, -101]]);

  // picnic couple, watching from their blanket
  const C = V(40.6, 0, -91.6);
  const picnicGroup = new THREE.Group();
  picnicGroup.position.set(C.x, G(C.x, C.z), C.z);
  picnicGroup.rotation.y = -Math.PI / 2 - 0.15; // facing west toward the drama
  g.add(picnicGroup);
  const picnic = createPicnic();
  picnicGroup.add(picnic);
  const woman = new Person({
    skin: '#c98e6a', topMat: new THREE.MeshStandardMaterial({ map: floralTexture('#f3cf4a', ['#ffffff', '#e86a4a', '#ffffff']), roughness: 0.8 }),
    skirt: true, skirtMat: new THREE.MeshStandardMaterial({ map: floralTexture('#f3cf4a', ['#ffffff', '#e86a4a']), side: THREE.DoubleSide, roughness: 0.85 }),
    skirtLen: 0.6, sleeves: 'short', hair: '#3a2214', hairStyle: 'long', hat: 'sunhat', hatColor: '#e8d29a', ribbon: '#d65a7a', shoes: '#c8a070',
  });
  const man = new Person({
    skin: '#e8b896', top: '#a8c8e8', bottom: '#d8c8a0', hair: '#5a3a1e', hairStyle: 'curly', beard: true, shoes: '#6a4a30',
    sleeves: 'short',
  });
  picnicGroup.add(woman.root, man.root);
  woman.root.position.set(-0.5, 0, -0.1);
  man.root.position.set(0.55, 0, -0.25);
  woman.skirt.rotation.x = -1.35; woman.skirt.position.set(0.0, -0.04, 0.22); woman.skirt.scale.set(1.1, 0.75, 0.8);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.08, 10), new THREE.MeshStandardMaterial({ color: '#e04848' }));
  cup.position.set(0, -0.04, 0.03);
  woman.hand.L.add(cup);
  const sandwich = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 3), new THREE.MeshStandardMaterial({ color: '#e8c98a' }));
  sandwich.position.set(0, -0.04, 0.02);
  man.hand.L.add(sandwich);

  // butterflies, bees and drifting dandelion clocks
  const bflies = [];
  const kinds = ['orangetip', 'white', 'peacock', 'blue', 'white', 'orangetip', 'blue', 'peacock', 'white', 'white'];
  kinds.forEach((k, i) => {
    const b = new Butterfly(k, 2.4);
    g.add(b.group);
    bflies.push({ b, c: V(SPOTS.glade.x + rr(-14, 14, r), 0, SPOTS.glade.z + rr(-12, 12, r)), ph: r() * 10, rad: rr(1, 3.5, r) });
  });
  const bees = [];
  for (let i = 0; i < 6; i++) {
    const bee = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshStandardMaterial({ color: '#f2b81a' }));
    body.scale.set(1, 1, 1.4); bee.add(body);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.003, 4, 10), new THREE.MeshStandardMaterial({ color: '#1a1a1a' }));
    bee.add(stripe);
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.01), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    wing.position.y = 0.012; wing.rotation.x = -Math.PI / 2; bee.add(wing);
    bee.scale.setScalar(2);
    g.add(bee);
    bees.push({ bee, c: V(SPOTS.glade.x + rr(-8, 8, r), 0, SPOTS.glade.z + rr(-4, 10, r)), ph: r() * 10 });
  }
  const seedsN = 220;
  const seedGeo = new THREE.BufferGeometry();
  const seedPos = new Float32Array(seedsN * 3);
  const seedData = [];
  for (let i = 0; i < seedsN; i++) {
    seedData.push({ x: SPOTS.glade.x + rr(-30, 30, r), y: rr(0.2, 3.5, r), z: SPOTS.glade.z + rr(-30, 30, r), ph: r() * 10 });
  }
  seedGeo.setAttribute('position', new THREE.BufferAttribute(seedPos, 3));
  const seeds = new THREE.Points(seedGeo, new THREE.PointsMaterial({
    size: 0.06, map: softDotTexture('rgba(255,255,250,1)', 'rgba(255,255,250,0)'), color: '#fffaf0', transparent: true, depthWrite: false, opacity: 0.9,
  }));
  seeds.frustumCulled = false;
  g.add(seeds);

  const trig = new Triggers();
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
  const stalkProg = t => {
    const u = clamp((t - 0.04) / 0.5);
    const k = 4;
    return clamp(u - Math.sin(2 * Math.PI * k * u) / (2 * Math.PI * k) * 0.9);
  };
  const foxPosAt = (t, out) => out.copy(F0).lerp(F1, stalkProg(t));
  return {
    group: g, center: V(SPOTS.glade.x, 0, SPOTS.glade.z),
    audio: { fountain: 0, birds: 0.9, wind: 1.3, grass: 1, water: 0, ducks: 0, chicks: 0 },
    gust: 1,
    update(t, time, dt, D) {
      // ---- fox
      const pounce = act(t, 0.565, 11, D);
      const tau = pounce * 11; // seconds since pounce began
      if (pounce <= 0) {
        fox.group.visible = true;
        foxPosAt(t, tmp);
        fox.group.position.set(tmp.x, G(tmp.x, tmp.z), tmp.z);
        faceDir(fox.group, F1.x - F0.x, F1.z - F0.z);
        const distNow = F0.distanceTo(tmp);
        const speed = (foxPosAt(Math.min(1, t + 0.002), dir).distanceTo(tmp)) / (0.002 * D);
        const freeze = smoothstep(0.5, 0.54, t);
        fox.gait(distNow / 0.5 * Math.PI * 2, clamp(speed / 0.35) * (1 - freeze), 0.7 + freeze * 0.3);
        fox.head.rotation.y = Math.sin(time * 0.5) * 0.1 * (1 - freeze);
        fox.ears.forEach(e => (e.rotation.x = -0.2 * freeze));
      } else if (tau < 0.9) {
        const k = tau / 0.9;
        tmp.copy(F1).lerp(R0, ease(k));
        fox.group.position.set(tmp.x, G(tmp.x, tmp.z) + Math.sin(k * Math.PI) * 0.85, tmp.z);
        fox.pounce(k);
      } else if (tau < 4.2) {
        fox.body.rotation.x = 0;
        fox.group.position.set(R0.x - 0.2, G(R0.x, R0.z), R0.z);
        fox.gait(0, 0, Math.max(0, 1 - (tau - 0.9) * 2) * 0.8);
        fox.head.rotation.y = Math.sin((tau - 0.9) * 2.2) * 0.7;
        fox.head.rotation.x = 0.1;
      } else {
        const k = (tau - 4.2) / 6.8;
        const d = k * foxAway.total;
        foxAway.at(d, tmp, dir);
        fox.group.position.copy(tmp);
        faceDir(fox.group, dir.x, dir.z);
        fox.gait(d / 0.9 * Math.PI * 2, 1, 0);
        fox.head.rotation.y = 0;
        fox.group.visible = k < 0.98;
      }
      // ---- rabbit
      const flee = act(t, 0.575, 2.4, D);
      if (flee <= 0) {
        rabbit.group.visible = true;
        rabbit.group.position.set(R0.x, G(R0.x, R0.z), R0.z);
        faceDir(rabbit.group, 0.6, -0.8);
        const alert = smoothstep(0.46, 0.5, t);
        const nib = (1 - alert) * Math.max(0, Math.sin(time * 0.8));
        rabbit.pose(time, { nibble: nib, alert });
        rabbit.head.rotation.y = alert * -0.9;
      } else {
        const d = flee * rabbitRun.total;
        rabbitRun.at(d, tmp, dir);
        const hop = Math.abs(Math.sin(d / 1.1 * Math.PI));
        rabbit.group.position.set(tmp.x, tmp.y + hop * 0.38, tmp.z);
        faceDir(rabbit.group, dir.x, dir.z);
        rabbit.head.rotation.y = 0;
        rabbit.pose(time, { alert: 1, hop: 1 });
        rabbit.group.visible = flee < 0.97;
      }
      if (trig.on('pounce', pounce > 0.01 && pounce < 0.2)) ctx.sound('rustle');

      // ---- couple
      woman.sit(0.0);
      woman.hips.position.y = 0.14;
      woman.hip.L.rotation.set(-1.4, 0.55, 0); woman.hip.R.rotation.set(-1.45, 0.65, 0);
      woman.knee.L.rotation.x = 2.3; woman.knee.R.rotation.x = 2.25;
      woman.hips.rotation.y = -0.3;
      woman.spine.rotation.y = 0.25;
      man.sit(0.0);
      man.hips.position.y = 0.13;
      man.hip.L.rotation.set(-1.5, 0, 0.05); man.knee.L.rotation.x = 0.08;
      man.hip.R.rotation.set(-2.1, 0, -0.1); man.knee.R.rotation.x = 2.0;
      const alerted = smoothstep(0.5, 0.56, t);
      const pointing = smoothstep(0.5, 0.54, t) * (1 - smoothstep(0.72, 0.78, t));
      // woman sips, then points at the fox
      woman.sh.L.rotation.set(-0.9 - Math.max(0, Math.sin(time * 0.5)) * 0.4 * (1 - alerted), 0, 0.15);
      woman.el.L.rotation.x = -1.6;
      woman.sh.R.rotation.set(lerp(0.25, -1.45, pointing), 0, lerp(-0.45, -0.1, pointing));
      woman.el.R.rotation.x = lerp(-0.2, -0.1, pointing);
      woman.mouth.scale.y = 1 + alerted * 1.5 * (1 - smoothstep(0.8, 0.9, t));
      // man leans back on his hands, then sits up to look
      man.spine.rotation.x = lerp(-0.4, 0.15, alerted);
      man.sh.L.rotation.set(lerp(0.8, -0.8, alerted), 0, lerp(0.3, 0.1, alerted));
      man.el.L.rotation.x = lerp(0, -1.2, alerted);
      man.sh.R.rotation.set(lerp(0.8, -0.6, alerted), 0, lerp(-0.3, -0.25, alerted));
      man.el.R.rotation.x = lerp(0, -0.6, alerted);
      // heads follow the action
      fox.group.getWorldPosition(tmp);
      for (const p of [woman, man]) {
        p.root.updateWorldMatrix(true, false);
        const local = p.root.worldToLocal(tmp.clone());
        const yaw = clamp(Math.atan2(local.x, local.z), -1.0, 1.0);
        const attention = 0.25 + alerted * 0.75;
        p.neck.rotation.y = lerp(Math.sin(time * 0.4 + (p === man ? 2 : 0)) * 0.4, yaw - p.spine.rotation.y, attention);
        p.idle(time, p === man ? 1 : 3);
      }
      // ---- insects & seeds
      for (const o of bflies) {
        const tt = time * 0.5 + o.ph;
        const x = o.c.x + Math.sin(tt * 0.7) * o.rad + Math.sin(tt * 2.1) * 0.4;
        const z = o.c.z + Math.cos(tt * 0.5) * o.rad + Math.cos(tt * 1.7) * 0.4;
        const y = G(x, z) + 0.6 + Math.sin(tt * 3.1) * 0.25 + Math.abs(Math.sin(tt * 1.1)) * 0.3;
        const p = o.b.group.position;
        faceDir(o.b.group, x - p.x, z - p.z);
        p.set(x, y, z);
        o.b.flap(time);
      }
      for (const o of bees) {
        const tt = time * 0.9 + o.ph;
        const x = o.c.x + Math.sin(tt) * 1.2 + Math.sin(tt * 5) * 0.15, z = o.c.z + Math.cos(tt * 0.8) * 1.2;
        o.bee.position.set(x, G(x, z) + 0.45 + Math.sin(tt * 4) * 0.1, z);
        o.bee.rotation.y = tt;
      }
      const gust = 0.6 + 0.6 * Math.max(0, Math.sin(time * 0.45));
      for (let i = 0; i < seedsN; i++) {
        const s = seedData[i];
        s.x += (1.1 * gust + Math.sin(time + s.ph) * 0.2) * dt;
        s.z += (0.7 * gust + Math.cos(time * 0.8 + s.ph) * 0.2) * dt;
        s.y += Math.sin(time * 1.3 + s.ph) * 0.15 * dt;
        if (s.x > SPOTS.glade.x + 32 || s.z > SPOTS.glade.z + 32) {
          s.x = SPOTS.glade.x - 30 + Math.random() * 10; s.z = SPOTS.glade.z + rr(-30, 20); s.y = rr(0.3, 2.5);
        }
        seedPos[i * 3] = s.x; seedPos[i * 3 + 1] = G(s.x, s.z) + s.y; seedPos[i * 3 + 2] = s.z;
      }
      seedGeo.attributes.position.needsUpdate = true;
    },
  };
}

// ============================================================ 5. Duck pond → home
function buildPond(ctx) {
  const g = new THREE.Group();
  const r = mulberry32(505);
  const ripples = new Ripples([ctx.pondMesh.material]);
  const gate = createGate(SPOTS.eastGate, Math.PI / 2, { sign: [['WILLOW PARK', 70, 64]] });
  g.add(gate.group);
  // pond-side bench + lamp
  const bench = createBench();
  bench.position.set(80, G(80, 45.5), 45.5);
  faceDir(bench, -0.2, -1);
  g.add(bench);
  const lamp = createLamp(true);
  lamp.position.set(83, G(83, 46), 46);
  g.add(lamp);
  for (const [x, z] of [[100, 28], [115, 31.8], [126, 27.8]]) {
    const l = createLamp(true);
    l.position.set(x, G(x, z), z);
    g.add(l);
  }

  // ducks
  const mother = new Duck('hen');
  const ducklings = Array.from({ length: 5 }, () => new Duck('duckling'));
  const drake = new Duck('drake');
  const bankHen = new Duck('hen');
  g.add(mother.group, drake.group, bankHen.group, ...ducklings.map(d => d.group));
  const loop = (s, out) => {
    // gentle rounded-rectangle loop in the pond
    const a = s / 9;
    const cx = 68, cz = 24.5;
    out.set(cx + Math.cos(a) * 9.5, WATER_Y + 0.005, cz + Math.sin(a) * 6.2 + Math.sin(a * 2) * 1.2);
    return out;
  };
  bankHen.group.position.set(58.2, G(58.2, 13.2) + 0.02, 13.2);
  bankHen.group.rotation.y = 0.6;
  // frog on a lily pad
  const frog = new THREE.Group();
  const fm = new THREE.MeshStandardMaterial({ color: '#5a8a2a', roughness: 0.6 });
  const fb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), fm); fb.scale.set(1, 0.6, 1.2); frog.add(fb);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: '#e8e0a0' }));
  throat.position.set(0, -0.012, 0.05); frog.add(throat);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), fm); e.position.set(sx * 0.03, 0.035, 0.04); frog.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 5), new THREE.MeshStandardMaterial({ color: '#111' })); p.position.set(sx * 0.035, 0.042, 0.05); frog.add(p);
  }
  frog.position.set(57.5, WATER_Y + 0.05, 28.2);
  frog.rotation.y = 1.2;
  g.add(frog);

  // the boy, his net on the grass, a satchel
  const boy = makeBoy();
  g.add(boy.root);
  const B0 = V(93.8, 0, 29.6);
  boy.root.position.set(B0.x, G(B0.x, B0.z), B0.z);
  const throwDir = V(-1, 0, -0.08).normalize();
  const net = createNet();
  g.add(net);
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.12), new THREE.MeshStandardMaterial({ color: '#2a5a8a', roughness: 0.8 }));
  satchel.castShadow = true;
  boy.spine.add(satchel);
  satchel.position.set(0, 0.2, -0.14);
  const stone = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.6 }));
  stone.scale.set(1.2, 0.45, 1);
  g.add(stone);

  const walk = new Walkway([[93.8, 29.6], [96, 28.6], [104, 29.6], [115, 30.1], [130, 30.2], [133.4, 30.2]]);
  const walkB = new Walkway([[133.4, 30.2], [134.2, 26], [134.3, 12], [134.3, -6]]);
  const hops = [6.2, 4.6, 3.4, 2.5, 1.8, 1.25, 0.85];
  const skipPts = [];
  {
    let d = 0;
    for (const h of hops) { d += h; skipPts.push(B0.clone().addScaledVector(throwDir, d + 0.6)); }
  }
  const trig = new Triggers();
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), hand = new THREE.Vector3();
  const camFollow = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const WALK_SPEED = 1.2;
  const LA = walk.total / WALK_SPEED, LB = walkB.total / WALK_SPEED, WAVE = 3.2;
  const L = LA + WAVE + LB;
  const state = { walkK: 0, tau: 0 };

  return {
    group: g, center: V(76, 0, 26),
    audio: { fountain: 0, birds: 0.9, wind: 0.4, water: 0.25, ducks: 1, chicks: 0 },
    update(t, time, dt, D) {
      // ---- ducks
      const s0 = time * 0.32;
      loop(s0, tmp); loop(s0 + 0.05, dir);
      mother.group.position.copy(tmp);
      faceDir(mother.group, dir.x - tmp.x, dir.z - tmp.z);
      mother.bob(time);
      ducklings.forEach((d, i) => {
        const si = s0 - (i + 1) * 0.65 + Math.sin(time * 0.8 + i) * 0.08;
        loop(si, tmp); loop(si + 0.05, dir);
        d.group.position.copy(tmp);
        faceDir(d.group, dir.x - tmp.x, dir.z - tmp.z);
        d.bob(time * 1.6 + i);
      });
      if (trig.on('quack', (time % 9) < 0.1)) ctx.sound('quack');
      drake.group.position.set(62 + Math.sin(time * 0.1) * 1.5, WATER_Y + 0.005, 32 + Math.cos(time * 0.1) * 1.0);
      drake.group.rotation.y = time * 0.1 + Math.PI / 2;
      const dab = (time % 8) / 8;
      drake.dabble(smoothstep(0.6, 0.66, dab) * (1 - smoothstep(0.85, 0.9, dab)));
      if (trig.on('dabble', dab > 0.62 && dab < 0.7)) ripples.add(drake.group.position.x, drake.group.position.z, 0.35, time);
      bankHen.neck.rotation.y = Math.sin(time * 0.7) * 1.4;
      bankHen.neck.rotation.x = 0.3 + Math.sin(time * 1.9) * 0.1;
      throat.scale.setScalar(1 + Math.pow(Math.max(0, Math.sin(time * 1.7)), 8) * 0.8);

      // ---- the boy: skim a stone
      const tl = act(t, 0.2, 8, D, 0.5) * 8;   // seconds into the throw sequence
      const throwK = clamp(tl / 2.0);          // wind-up & throw
      const flight = tl - 1.55;                // seconds since the stone left his hand
      const walkK = act(t, 0.55, L, D, 0.985);
      const tau = walkK * L;
      boy.stand();
      if (walkK <= 0) {
        boy.root.position.set(B0.x, G(B0.x, B0.z), B0.z);
        faceDir(boy.root, throwDir.x, throwDir.z);
        // net lies in the grass beside him
        net.position.set(B0.x + 0.6, G(B0.x + 0.6, B0.z + 0.9) + 0.04, B0.z + 0.9);
        net.rotation.set(Math.PI / 2, 0, 0.6);
        // wind-up (side-arm), throw, follow-through
        const wind = smoothstep(0.05, 0.6, throwK) * (1 - smoothstep(0.7, 0.78, throwK));
        const fling = smoothstep(0.7, 0.8, throwK);
        boy.hips.position.y = boy.hipsHeight - wind * 0.08;
        boy.knee.L.rotation.x = wind * 0.5; boy.knee.R.rotation.x = wind * 0.5;
        boy.hip.L.rotation.x = -wind * 0.3; boy.hip.R.rotation.x = -wind * 0.25;
        boy.spine.rotation.x = 0.2 * wind + 0.15 * fling * (1 - smoothstep(0.9, 1, throwK));
        boy.spine.rotation.y = wind * 0.9 - fling * 0.7 * (1 - smoothstep(0.92, 1, throwK) * 0.5);
        boy.spine.rotation.z = wind * -0.15;
        boy.sh.R.rotation.set(-0.3 - fling * 0.5, 0, -1.2 * wind - fling * 0.6);
        boy.el.R.rotation.x = -0.6 * wind;
        boy.sh.L.rotation.set(-0.6 * wind, 0, 0.5 * wind);
        // celebration after the skips
        const cheer = flight > 2.4 && flight < 5 ? Math.sin(((flight - 2.4) / 2.6) * Math.PI) : 0;
        if (cheer > 0) {
          boy.sh.R.rotation.set(-2.6 * cheer, 0, -0.2);
          boy.el.R.rotation.x = -1.2 * cheer;
          boy.hips.position.y = boy.hipsHeight + Math.abs(Math.sin(flight * 7)) * 0.06 * cheer;
        }
        // pick up the net, ready to go
        const pick = act(t, 0.5, 1.4, D, 0.55);
        if (pick > 0) {
          const bend = Math.sin(pick * Math.PI);
          boy.spine.rotation.x = bend * 0.9;
          boy.knee.L.rotation.x = bend * 0.7; boy.knee.R.rotation.x = bend * 0.7;
          boy.hip.L.rotation.x = -bend * 0.6; boy.hip.R.rotation.x = -bend * 0.6;
          boy.hips.position.y = boy.hipsHeight - bend * 0.12;
          boy.sh.R.rotation.set(-1.0 * bend, 0, -0.1);
          if (pick > 0.5) faceDir(boy.root, 0.4, -0.2);
        }
        // stone in hand → flight with skips
        if (flight < 0) {
          boy.hand.R.getWorldPosition(hand);
          stone.position.copy(hand);
          stone.visible = throwK < 0.8;
        } else {
          stone.visible = true;
          // first leg: 0.32 s from his hand to the first skip, then shrinking hops
          const release = B0.clone().addScaledVector(throwDir, 0.6).setY(G(B0.x, B0.z) + 0.75);
          let tStart = 0, done = true;
          for (let i = 0; i < skipPts.length; i++) {
            const seg = i === 0 ? 0.32 : 0.12 + hops[i] * 0.07;
            const tEnd = tStart + seg;
            if (flight < tEnd) {
              const k = (flight - tStart) / seg;
              const a = i === 0 ? release : skipPts[i - 1].clone().setY(WATER_Y);
              const b = skipPts[i].clone().setY(WATER_Y);
              stone.position.copy(a).lerp(b, k);
              stone.position.y += Math.sin(k * Math.PI) * (i === 0 ? 0.12 : 0.05 + hops[i] * 0.045) + 0.02;
              stone.rotation.y = flight * 40;
              done = false;
              break;
            }
            if (trig.on('skip' + i, true)) {
              ripples.add(skipPts[i].x, skipPts[i].z, i === skipPts.length - 1 ? 1.2 : 0.7, time);
              for (let k = 0; k < 8; k++) ctx.splashes.emitV(skipPts[i].x, WATER_Y + 0.02, skipPts[i].z, throwDir.x * 1.2, 1.2, throwDir.z * 1.2, WATER_Y, 0.6);
              ctx.sound(i === skipPts.length - 1 ? 'plop' : 'skip', { i });
            }
            tStart = tEnd;
          }
          if (done) stone.visible = false;
        }
        if (flight < 0) for (let i = 0; i < skipPts.length; i++) trig.on('skip' + i, false);
      } else {
        stone.visible = false;
        // net over his shoulder
        boy.hand.R.add(net);
        net.position.set(0, 0, 0);
        net.rotation.set(-2.6, 0, 0);
        boy.sh.R.rotation.set(-2.5, 0, -0.15);
        boy.el.R.rotation.x = -1.6;
        if (tau < LA) {
          walk.at(tau * WALK_SPEED, tmp, dir);
          boy.root.position.copy(tmp);
          faceDir(boy.root, dir.x, dir.z);
          boy.walk(tau * WALK_SPEED / 0.62 * Math.PI, 1);
          boy.sh.R.rotation.set(-2.5, 0, -0.15);
          if (trig.on('gate', tmp.x > 127)) ctx.sound('creak');
        } else if (tau < LA + WAVE) {
          walk.at(walk.total, tmp);
          boy.root.position.copy(tmp);
          // turn back and wave goodbye
          const k = (tau - LA) / WAVE;
          faceDir(boy.root, -1, -0.15 * Math.sin(k * 3));
          boy.sh.L.rotation.set(-0.3, 0, 2.6 * Math.sin(Math.min(1, k * 1.4) * Math.PI));
          boy.el.L.rotation.set(0, 0, 0);
          boy.el.L.rotation.x = -0.2;
          boy.sh.L.rotation.z = 2.4 + Math.sin(time * 9) * 0.3 * Math.sin(k * Math.PI);
          if (k > 0.85) boy.sh.L.rotation.z = lerp(2.4, 0.08, (k - 0.85) / 0.15);
        } else {
          const d = (tau - LA - WAVE) * WALK_SPEED;
          walkB.at(d, tmp, dir);
          boy.root.position.copy(tmp);
          faceDir(boy.root, dir.x, dir.z);
          boy.walk(d / 0.62 * Math.PI, 1);
          boy.sh.R.rotation.set(-2.5, 0, -0.15);
        }
      }
      if (walkK <= 0 && net.parent !== g) {
        g.add(net);
      }
      state.walkK = walkK; state.tau = tau;
      // follow camera target: trail behind the boy but stop inside the gate
      const sBoy = walkK <= 0 ? 0 : Math.min(tau * WALK_SPEED, walk.total);
      walk.at(clamp(sBoy - 6.2, 0, 1e9), camFollow.pos);
      if (camFollow.pos.x > 123) camFollow.pos.x = 123;
      camFollow.pos.y += 1.75;
      boy.root.getWorldPosition(camFollow.look);
      camFollow.look.y += 1.0;
    },
    /** after the throw the camera tags along behind the boy */
    camera(t, D, pos, look) {
      if (state.walkK <= 0) return;
      const k = smoothstep(0, 3, state.tau);
      pos.lerp(camFollow.pos, k);
      look.lerp(camFollow.look, k);
    },
  };
}

// ============================================================ world assembly
export function createScenes(ctx) {
  // bridges wherever a footpath crosses the stream
  const bridges = new THREE.Group();
  for (const path of PATHS) {
    const pts = path.getSpacedPoints(Math.ceil(path.getLength() * 2));
    let best = null;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = distStream(pts[i].x, pts[i].z);
      if (d < 0.6 && (!best || d < best.d)) best = { d, i };
    }
    if (best && pts[best.i].x < 60) {
      const p = pts[best.i];
      const dirv = pts[best.i + 1].clone().sub(pts[best.i - 1]).normalize();
      const b = createBridge(V(p.x, Math.max(G(p.x + dirv.x * 4, p.z + dirv.z * 4), G(p.x - dirv.x * 4, p.z - dirv.z * 4)) - 0.05, p.z), -Math.atan2(dirv.z, dirv.x), 8.5, 2.3, 0.85);
      bridges.add(b);
    }
  }
  ctx.scene.add(bridges);
  const list = [buildFountain(ctx), buildOak(ctx), buildStream(ctx), buildGlade(ctx), buildPond(ctx)];
  list.forEach((s, i) => {
    s.index = i;
    s.def = SCENES[i];
    ctx.scene.add(s.group);
  });
  return list;
}
