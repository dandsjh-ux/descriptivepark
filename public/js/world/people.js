import * as THREE from 'three';
import { canvasTex, bakeGroup } from './util.js';

/*
 * Stylised, articulated people built from primitives. Each person faces +Z.
 * Joint rotations (radians): negative X on a hip/shoulder swings the limb forward,
 * positive X on a knee folds the shin back, negative X on an elbow bends the forearm up.
 */
const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

function capsule(r, len, mat) {
  const g = new THREE.CapsuleGeometry(r, len, 4, 10);
  g.translate(0, -len / 2, 0);   // hangs down from its joint
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

export function stripeTexture(a, b, n = 8) {
  return canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = a; c.fillRect(0, 0, w, h);
    c.fillStyle = b;
    for (let i = 0; i < n; i++) if (i % 2) c.fillRect(0, (i / n) * h, w, h / n);
  }, { repeat: true });
}
export function floralTexture(base, dots) {
  return canvasTex(128, 128, (c, w) => {
    c.fillStyle = base; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 60; i++) {
      const x = Math.random() * w, y = Math.random() * w;
      c.fillStyle = dots[i % dots.length];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        c.beginPath(); c.arc(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.2, 0, 7); c.fill();
      }
      c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(x, y, 1.5, 0, 7); c.fill();
    }
  }, { repeat: true });
}
export function knitTexture(base) {
  return canvasTex(64, 64, (c, w) => {
    c.fillStyle = base; c.fillRect(0, 0, w, w);
    c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 1.5;
    for (let x = 0; x < w; x += 6) for (let y = 0; y < w; y += 6) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3, y + 5); c.lineTo(x + 6, y); c.stroke();
    }
  }, { repeat: true });
}

export class Person {
  constructor(o = {}) {
    const s = o.scale ?? 1;
    const child = !!o.child;
    this.child = child;
    const skin = M(o.skin ?? '#e8b896', { roughness: 0.6 });
    const top = o.topMat ?? M(o.top ?? '#4a6fa5');
    const bottom = o.bottomMat ?? M(o.bottom ?? '#3b3b4a');
    const shoes = M(o.shoes ?? '#3a2a20', { roughness: 0.5 });
    const hairMat = M(o.hair ?? '#4a3020', { roughness: 0.9 });
    const legLen = child ? 0.3 : 0.42;
    const armLen = child ? 0.22 : 0.28;
    const torsoLen = child ? 0.36 : 0.5;
    const width = o.build ?? 1;

    this.root = new THREE.Group();
    this.root.scale.setScalar(s);
    this.hipsHeight = legLen * 2 + 0.1;
    const hips = this.hips = new THREE.Group();
    hips.position.y = this.hipsHeight;
    this.root.add(hips);

    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.13 * width, 0.08, 4, 10), bottom);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.scale.set(1, 1, 0.8);
    pelvis.castShadow = true;
    hips.add(pelvis);

    const spine = this.spine = new THREE.Group();
    spine.position.y = 0.04;
    hips.add(spine);
    const torsoGeo = new THREE.CapsuleGeometry(0.15 * width, torsoLen - 0.2, 4, 12);
    torsoGeo.translate(0, torsoLen / 2 - 0.02, 0);
    // taper: broader shoulders, a little belly for the elderly
    const tp = torsoGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i) / torsoLen;
      const sx = 0.95 + y * 0.32;
      const sz = 0.72 + (o.belly ? Math.max(0, 0.5 - Math.abs(y - 0.3)) * 0.45 : 0);
      tp.setX(i, tp.getX(i) * sx);
      tp.setZ(i, tp.getZ(i) * sz);
    }
    torsoGeo.computeVertexNormals();
    const torso = new THREE.Mesh(torsoGeo, top);
    torso.castShadow = true;
    spine.add(torso);
    this.torso = torso;

    // neck & head
    const neck = this.neck = new THREE.Group();
    neck.position.y = torsoLen + 0.02;
    spine.add(neck);
    const neckM = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8), skin);
    neckM.position.y = 0.02;
    neck.add(neckM);
    const head = this.head = new THREE.Group();
    head.position.y = 0.06;
    neck.add(head);
    const hr = child ? 0.125 : 0.115;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(hr, 20, 16), skin);
    skull.scale.set(0.95, 1.08, 1);
    skull.position.y = hr;
    skull.castShadow = true;
    head.add(skull);
    const eyeMat = M('#1d1712', { roughness: 0.2 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(child ? 0.021 : 0.017, 10, 8), eyeMat);
      eye.position.set(sx * 0.042, hr * 1.06, hr * 0.9);
      eye.scale.set(1, 1.15, 0.6);
      head.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.008, 0.01), M(o.brow ?? o.hair ?? '#4a3020'));
      brow.position.set(sx * 0.042, hr * 1.32, hr * 0.9);
      brow.rotation.z = sx * -0.15;
      head.add(brow);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), skin);
      ear.scale.set(0.5, 1, 0.8);
      ear.position.set(sx * hr * 0.95, hr, 0);
      head.add(ear);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), M('#e89a8a', { transparent: true, opacity: 0.5 }));
      cheek.position.set(sx * 0.06, hr * 0.85, hr * 0.85);
      head.add(cheek);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), skin);
    nose.position.set(0, hr * 0.95, hr * 1.02);
    head.add(nose);
    const mouth = this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 4, 10, Math.PI), M('#8a3a3a'));
    mouth.position.set(0, hr * 0.68, hr * 0.94);
    mouth.rotation.z = Math.PI;
    head.add(mouth);
    if (o.glasses) {
      const gm = M('#2a2a2a', { metalness: 0.6, roughness: 0.3 });
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.004, 6, 14), gm);
        ring.position.set(sx * 0.042, hr * 1.08, hr * 1.0);
        head.add(ring);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.004), gm);
      bridge.position.set(0, hr * 1.1, hr * 1.02);
      head.add(bridge);
    }
    if (o.beard) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.82, 14, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), hairMat);
      b.position.set(0, hr * 0.95, 0.012);
      head.add(b);
    }
    this.addHair(o.hairStyle ?? 'short', hairMat, hr, o);
    if (o.hat) this.addHat(o.hat, hr, o);
    mouth.userData.keep = true;
    if (this.longHair) this.longHair.userData.keep = true;
    bakeGroup(head);
    head.traverse(m => { if (m.isMesh) m.castShadow = true; });

    // arms
    const armR = child ? 0.04 : 0.048;
    this.sh = {}; this.el = {}; this.hand = {};
    for (const [k, sx] of [['L', 1], ['R', -1]]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(sx * (0.2 * width + (child ? -0.03 : 0)), torsoLen - 0.06, 0);
      spine.add(shoulder);
      const upper = capsule(armR, armLen, o.sleeves === 'short' ? top : top);
      shoulder.add(upper);
      if (o.sleeves === 'short') {
        upper.scale.set(1.15, 0.45, 1.15);
        const bare = capsule(armR * 0.85, armLen * 0.55, skin);
        bare.position.y = -armLen * 0.45;
        shoulder.add(bare);
      }
      const elbow = new THREE.Group();
      elbow.position.y = -armLen - 0.02;
      shoulder.add(elbow);
      const fore = capsule(armR * 0.9, armLen * 0.9, o.sleeves === 'short' ? skin : top);
      elbow.add(fore);
      const hand = new THREE.Group();
      hand.position.y = -armLen * 0.95 - 0.04;
      elbow.add(hand);
      const handM = new THREE.Mesh(new THREE.SphereGeometry(armR * 1.05, 10, 8), skin);
      handM.scale.set(0.8, 1.1, 0.6);
      hand.add(handM);
      this.sh[k] = shoulder; this.el[k] = elbow; this.hand[k] = hand;
      shoulder.rotation.z = sx * 0.08;
    }

    // legs
    this.hip = {}; this.knee = {}; this.foot = {};
    const legR = child ? 0.055 : 0.065;
    for (const [k, sx] of [['L', 1], ['R', -1]]) {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.085 * width, -0.03, 0);
      hips.add(hip);
      const thigh = capsule(legR * width, legLen, o.shorts ? bottom : bottom);
      hip.add(thigh);
      if (o.shorts) {
        thigh.scale.set(1.1, 0.55, 1.1);
        const bare = capsule(legR * 0.85, legLen * 0.5, skin);
        bare.position.y = -legLen * 0.48;
        hip.add(bare);
      }
      const knee = new THREE.Group();
      knee.position.y = -legLen - 0.02;
      hip.add(knee);
      const shin = capsule(legR * 0.85, legLen * 0.95, o.shorts || o.skirt ? (o.tights ? M(o.tights) : skin) : bottom);
      knee.add(shin);
      if (o.boots) {
        const boot = new THREE.Mesh(new THREE.CylinderGeometry(legR * 1.15, legR * 1.1, legLen * 0.6, 10), M(o.boots, { roughness: 0.35 }));
        boot.position.y = -legLen * 0.68;
        boot.castShadow = true;
        knee.add(boot);
      }
      const foot = new THREE.Group();
      foot.position.y = -legLen - 0.03;
      knee.add(foot);
      const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.1, 4, 8), o.boots ? M(o.boots, { roughness: 0.35 }) : shoes);
      shoe.rotation.x = Math.PI / 2;
      shoe.position.set(0, -0.02, 0.05);
      shoe.scale.set(1.05, 1, 0.75);
      shoe.castShadow = true;
      foot.add(shoe);
      this.hip[k] = hip; this.knee[k] = knee; this.foot[k] = foot;
    }
    if (o.skirt) {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * width, 0.3 * width, o.skirtLen ?? 0.55, 18, 1, true), o.skirtMat ?? bottom);
      skirt.position.y = -(o.skirtLen ?? 0.55) / 2 + 0.06;
      skirt.material.side = THREE.DoubleSide;
      skirt.castShadow = true;
      hips.add(skirt);
      this.skirt = skirt;
    }
    this.legLen = legLen;
    this.armLen = armLen;
  }

  addHair(style, mat, hr, o) {
    const h = this.head;
    const cap = (phiLen = Math.PI * 0.55, sc = 1.06) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(hr * sc, 18, 12, 0, Math.PI * 2, 0, phiLen), mat);
      m.position.y = hr;
      m.rotation.x = -0.35;
      m.castShadow = true;
      h.add(m);
      return m;
    };
    if (style === 'short') cap(Math.PI * 0.5);
    if (style === 'bun') {
      cap(Math.PI * 0.55);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.45, 12, 10), mat);
      bun.position.set(0, hr * 1.85, -hr * 0.55);
      h.add(bun);
    }
    if (style === 'bald') {
      for (const sx of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.4, 10, 8), mat);
        t.scale.set(0.6, 1, 1.4);
        t.position.set(sx * hr * 0.88, hr * 1.05, -hr * 0.3);
        h.add(t);
      }
      const back = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.9, 14, 10, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.3), mat);
      back.position.set(0, hr, -0.01);
      h.add(back);
    }
    if (style === 'long') {
      cap(Math.PI * 0.55);
      const back = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.95, hr * 1.15, hr * 2.6, 14, 1, true, Math.PI * 0.5, Math.PI), mat);
      back.material.side = THREE.DoubleSide;
      back.position.set(0, hr * 0.2, -0.01);
      back.rotation.y = Math.PI;
      h.add(back);
      this.longHair = back;
    }
    if (style === 'curly') {
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2, b = (i % 3) * 0.35 + 0.2;
        const c = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.32, 8, 6), mat);
        c.position.set(Math.cos(a) * hr * Math.cos(b) * 1.0, hr + Math.sin(b) * hr * 1.0 + 0.02, Math.sin(a) * hr * Math.cos(b) * 0.95 - 0.02);
        if (c.position.z > hr * 0.6 && c.position.y < hr * 1.4) continue;
        h.add(c);
      }
    }
  }

  addHat(type, hr, o) {
    const h = this.head;
    if (type === 'cap') {
      const m = M(o.hatColor ?? '#c0392b');
      // crown sits on top of the head so the eyes and face stay visible
      const crown = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.06, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), m);
      crown.position.y = hr * 1.32;
      crown.scale.set(1, 0.85, 1.02);
      crown.castShadow = true;
      h.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.06, hr * 1.04, hr * 0.12, 18, 1, true), m);
      band.position.y = hr * 1.27;
      h.add(band);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.9, hr * 0.9, 0.012, 18, 1, false, -Math.PI / 2, Math.PI), m);
      brim.position.set(0, hr * 1.24, hr * 0.62);
      brim.scale.set(0.95, 1, 0.9);
      brim.rotation.x = 0.12;
      brim.castShadow = true;
      h.add(brim);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), m);
      btn.position.y = hr * 2.22;
      h.add(btn);
    }
    if (type === 'flatcap') {
      const m = M(o.hatColor ?? '#6b5a48', { map: knitTexture(o.hatColor ?? '#6b5a48') });
      const crown = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), m);
      crown.scale.set(1, 0.6, 1.15);
      crown.position.set(0, hr * 1.45, 0.01);
      crown.rotation.x = 0.12;
      crown.castShadow = true;
      h.add(crown);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.85, hr * 0.85, 0.014, 16, 1, false, -Math.PI / 2, Math.PI), m);
      brim.position.set(0, hr * 1.5, hr * 0.62);
      brim.rotation.x = 0.25;
      h.add(brim);
    }
    if (type === 'sunhat') {
      const m = M(o.hatColor ?? '#e8cf8f', { roughness: 0.95 });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.85, hr * 1.05, hr * 0.8, 18), m);
      crown.position.y = hr * 1.85;
      crown.castShadow = true;
      h.add(crown);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 2.3, hr * 2.35, 0.012, 28), m);
      brim.position.y = hr * 1.5;
      brim.rotation.x = -0.12;
      brim.castShadow = true;
      h.add(brim);
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.06, hr * 1.06, hr * 0.22, 18, 1, true), M(o.ribbon ?? '#d65a7a'));
      ribbon.position.y = hr * 1.6;
      h.add(ribbon);
    }
  }

  /** Reset to a neutral standing pose */
  stand() {
    for (const k of ['L', 'R']) {
      this.hip[k].rotation.set(0, 0, 0);
      this.knee[k].rotation.set(0, 0, 0);
      this.foot[k].rotation.set(0, 0, 0);
      this.sh[k].rotation.set(0, 0, k === 'L' ? 0.08 : -0.08);
      this.el[k].rotation.set(-0.12, 0, 0);
    }
    this.spine.rotation.set(0, 0, 0);
    this.neck.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.hips.position.y = this.hipsHeight;
    this.hips.rotation.set(0, 0, 0);
  }

  /** Sit on a seat of the given height (metres, unscaled) */
  sit(seat = 0.46) {
    this.stand();
    this.hips.position.y = seat + 0.07;
    for (const k of ['L', 'R']) {
      this.hip[k].rotation.x = -Math.PI / 2 + 0.08;
      this.knee[k].rotation.x = Math.PI / 2 - 0.05;
      this.foot[k].rotation.x = 0.05;
    }
    this.hip.L.rotation.z = 0.06; this.hip.R.rotation.z = -0.06;
  }

  /** Walk cycle; phase in radians, amount 0..1 */
  walk(phase, amount = 1) {
    const a = amount;
    const sL = Math.sin(phase), sR = Math.sin(phase + Math.PI);
    this.hip.L.rotation.x = -sL * 0.45 * a;
    this.hip.R.rotation.x = -sR * 0.45 * a;
    this.knee.L.rotation.x = Math.max(0, Math.sin(phase - 1.2)) * 0.8 * a + 0.05;
    this.knee.R.rotation.x = Math.max(0, Math.sin(phase + Math.PI - 1.2)) * 0.8 * a + 0.05;
    this.sh.L.rotation.x = sR * 0.4 * a;
    this.sh.R.rotation.x = sL * 0.4 * a;
    this.el.L.rotation.x = -0.25 - Math.max(0, -sR) * 0.3 * a;
    this.el.R.rotation.x = -0.25 - Math.max(0, -sL) * 0.3 * a;
    this.hips.position.y = this.hipsHeight + Math.abs(Math.cos(phase)) * 0.025 * a - 0.01 * a;
    this.hips.rotation.y = Math.sin(phase) * 0.08 * a;
    this.spine.rotation.y = -Math.sin(phase) * 0.1 * a;
  }

  /** Blink + subtle breathing */
  idle(time, seed = 0) {
    this.spine.scale.set(1, 1 + Math.sin(time * 1.6 + seed) * 0.008, 1 + Math.sin(time * 1.6 + seed) * 0.015);
  }
}

/** A child's butterfly net: pole + rim + translucent mesh bag. */
/**
 * A child's dip net: a pole with a round hoop at the end and a mesh bag that hangs
 * below the hoop — wide opening at the top, pointed end at the bottom.
 * Local +y runs along the pole. Call levelNetHead(net) after posing so the hoop stays
 * level and the bag always hangs straight down.
 */
export function createNet() {
  const g = new THREE.Group();
  const L = 1.25, R = 0.17, H = 0.36;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, L, 8), M('#c79a5a'));
  pole.position.y = L / 2;
  pole.castShadow = true;
  g.add(pole);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), M('#d6332a'));
  grip.position.y = 0.12;
  g.add(grip);
  // the head: hoop + bag, attached at the tip of the pole
  const head = new THREE.Group();
  head.position.y = L;
  g.add(head);
  const rimMat = M('#2a5a9a', { metalness: 0.3 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.009, 6, 28), rimMat);
  rim.rotation.x = Math.PI / 2;               // horizontal hoop
  rim.position.z = R;                         // pole meets the hoop at its near edge
  rim.castShadow = true;
  head.add(rim);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.06, 8), rimMat);
  head.add(ferrule);
  const bagGeo = new THREE.ConeGeometry(R, H, 18, 5, true);
  bagGeo.rotateX(Math.PI);                    // point at the bottom
  bagGeo.translate(0, -H / 2, 0);             // wide opening level with the hoop
  const bag = new THREE.Mesh(bagGeo,
    new THREE.MeshStandardMaterial({ color: '#8ad8e6', transparent: true, opacity: 0.45, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }));
  bag.position.z = R;
  head.add(bag);
  const wire = new THREE.Mesh(bagGeo, new THREE.MeshBasicMaterial({ color: '#f0fcff', wireframe: true, transparent: true, opacity: 0.45 }));
  wire.position.z = R;
  head.add(wire);
  g.userData = { bag, wire, head, bagPivot: head, length: L };
  return g;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
/** Keep the hoop level (bag hanging straight down), facing the way the pole points. */
export function levelNetHead(net, swing = 0) {
  net.updateWorldMatrix(true, false);
  net.getWorldQuaternion(_q);
  _v.set(0, 1, 0).applyQuaternion(_q);        // pole direction in world
  const yaw = Math.atan2(_v.x, _v.z);
  _q2.setFromAxisAngle(_up, yaw);
  if (swing) _q2.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), swing));
  net.userData.head.quaternion.copy(_q.invert()).multiply(_q2);
}

/**
 * Two-bone reach: bend a person's arm so the hand lands on a world-space point.
 * side: 'L' | 'R'
 */
export function reachArm(person, side, target) {
  const sh = person.sh[side], el = person.el[side];
  const parent = sh.parent;
  parent.updateWorldMatrix(true, false);
  const t = parent.worldToLocal(target.clone()).sub(sh.position);
  const s = person.root.scale.x;
  const a = (person.armLen + 0.02), b = (person.armLen * 0.95 + 0.04);
  const c = Math.min(Math.max(t.length() / 1, 0.05), a + b - 0.002);
  void s;
  const dir = t.clone().normalize();
  const alpha = Math.acos(THREE.MathUtils.clamp((a * a + c * c - b * b) / (2 * a * c), -1, 1));
  const flex = Math.PI - Math.acos(THREE.MathUtils.clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));
  const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  sh.quaternion.copy(q1).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), alpha));
  el.rotation.set(-flex, 0, 0);
}

/** A walking cane */
export function createCane() {
  const g = new THREE.Group();
  const m = M('#3a2416', { roughness: 0.4 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6), m);
  shaft.position.y = 0.425;
  g.add(shaft);
  const crook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), m);
  crook.position.set(0.05, 0.85, 0);
  g.add(crook);
  return g;
}
