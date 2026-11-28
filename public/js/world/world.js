import * as THREE from 'three';
import { createRenderer, createSkyAndLights, createPost, sunDir } from './env.js';
import { createTerrain, createGrass } from './terrain.js';
import { createStream, createPond, Splashes } from './water.js';
import { createTrees, createPetals } from './trees.js';
import { createFence, createStreet, createFlowers, createWaterside, createMotes } from './props.js';
import { createScenes } from './scenes.js';
import { SCENES, idlePose } from './paths.js';
import { Bird } from './animals.js';
import { globalUniforms, clamp, lerp, damp, ease, easeInOut, smoothstep } from './util.js';
import { heightAt, WATER_Y, distStream, pondDist, STREAM_HALF_W } from './layout.js';

const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export class ParkWorld {
  constructor(canvas, { sound } = {}) {
    this.canvas = canvas;
    this.sound = sound || (() => {});
    this.quality = isMobile || (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 2;
    this.mode = { type: 'idle' };
    this.clock = new THREE.Clock();
    this.time = 0;
    this.yaw = 0; this.pitch = 0;
    this.offset = new THREE.Vector3();
    this.keys = new Set();
    this.fade = 1;           // start faded in from cream
    this.fadeTarget = 0;
    this.listeners = [];
    this.audioMix = null;
  }

  async build(progress = () => {}) {
    const step = async (p, label) => { progress(p, label); await nextFrame(); };
    await step(0.02, 'Painting the sky…');
    const renderer = this.renderer = createRenderer(this.canvas);
    const scene = this.scene = new THREE.Scene();
    const camera = this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.08, 5000);
    camera.position.set(0, 40, 140);
    this.env = createSkyAndLights(scene, renderer);
    this.post = createPost(renderer, scene, camera);
    await step(0.12, 'Shaping the hills…');
    scene.add(createTerrain());
    await step(0.24, 'Filling the stream and pond…');
    this.streamMesh = createStream();
    this.pondMesh = createPond();
    scene.add(this.streamMesh, this.pondMesh);
    this.splashes = new Splashes(scene, 700);
    await step(0.34, 'Planting trees…');
    const trees = createTrees(this.quality >= 2 ? 1 : 0.7);
    scene.add(trees.group);
    this.petals = createPetals(trees.blossomSpots, this.quality >= 2 ? 600 : 300);
    scene.add(this.petals.mesh);
    await step(0.5, 'Building the gates and benches…');
    scene.add(createFence(), createStreet(), createWaterside());
    await step(0.6, 'Sowing wildflowers…');
    scene.add(createFlowers(this.quality >= 2 ? 1 : 0.6));
    await step(0.7, 'Growing the grass…');
    this.grass = createGrass(this.quality >= 2 ? 1 : 0.55);
    scene.add(this.grass);
    this.motes = createMotes(this.quality >= 2 ? 1800 : 900);
    scene.add(this.motes);
    await step(0.8, 'Waking up the animals…');
    this.scenes = createScenes({
      scene, splashes: this.splashes, streamMesh: this.streamMesh, pondMesh: this.pondMesh,
      sound: () => {}, // no sound effects: only the recorded park audio plays
    });
    // swallows swooping overhead
    this.swallows = [];
    for (let i = 0; i < 7; i++) {
      const b = new Bird('blackbird', 2.2);
      b.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
      scene.add(b.group);
      this.swallows.push({ b, ph: i * 0.9, r: 14 + i * 2.5, h: 12 + (i % 3) * 4, sp: 0.35 + (i % 4) * 0.06 });
    }
    // distance-culled detail (grass zones, flower drifts)
    this.lodObjects = [];
    scene.traverse(o => { if (o.userData.lod) this.lodObjects.push(o); });
    await step(0.9, 'Warming up the golden hour…');
    this.onResize();
    window.addEventListener('resize', () => this.onResize());
    this.applyQuality();
    // compile shaders up front to avoid hitches mid-scene
    try { renderer.compile(scene, camera); } catch (e) { /* ignore */ }
    this.render(0.016);
    await step(1, 'Ready');
    this.clock.start();
    const loop = () => {
      requestAnimationFrame(loop);
      this.frame();
    };
    loop();
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 75 : 62;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.post.composer.setSize(w, h);
  }

  applyQuality() {
    const q = this.quality;
    const pr = Math.min(window.devicePixelRatio, q >= 2 ? 1.6 : q === 1 ? 1.25 : 0.85);
    this.renderer.setPixelRatio(pr);
    this.post.composer.setPixelRatio(pr);
    const size = q >= 1 ? 2048 : 1024;
    const sh = this.env.sun.shadow;
    if (sh.mapSize.x !== size) {
      sh.mapSize.set(size, size);
      sh.map?.dispose();
      sh.map = null;
    }
    if (this.grass) for (const g of this.grass.children) g.count = q === 0 ? Math.floor(g.userData.fullCount * 0.5) : g.userData.fullCount;
    this.onResize();
  }

  // ------------------------------------------------------------ input
  addLook(dx, dy) {
    this.yaw -= dx * 0.0042;
    this.pitch = clamp(this.pitch - dy * 0.0036, -1.2, 1.2);
    this.lastInput = this.time;
  }
  resetView() { this.yaw = 0; this.pitch = 0; this.offset.set(0, 0, 0); }
  setKey(code, down) { if (down) this.keys.add(code); else this.keys.delete(code); }

  // ------------------------------------------------------------ modes
  /**
   * idle   : slow orbit above the park
   * scene  : { index, getElapsed() ms, introMs, durationMs }
   * review : { index, loopSeconds }
   * fixed  : { index, t, D } (debug)
   */
  setMode(mode) {
    const prev = this.mode;
    const sameScene = prev.type === mode.type && prev.index === mode.index;
    this.mode = mode;
    if (sameScene) return;
    this.fromPos = this.camera.position.clone();
    this.fromQuat = this.camera.quaternion.clone();
    this.modeStart = this.time;
    if (mode.type === 'scene') {
      // look offsets drift back to centre during the float between places
      this.recentre = true;
    }
    if (mode.type === 'review' || (mode.type === 'idle' && prev.type !== 'idle')) {
      this.flash(0.9);
      this.resetView();
    }
  }
  flash(strength = 1) { this.fade = Math.max(this.fade, strength); }

  /** current scene index & t for UI */
  get info() { return this.lastInfo || { index: -1, t: 0 }; }

  // ------------------------------------------------------------ per-frame
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    if (this.skipRender) return; // automated UI tests only
    this.trackPerformance(dt);
    this.render(dt);
  }

  trackPerformance(dt) {
    this.fpsAcc = (this.fpsAcc || 0) + dt;
    this.fpsN = (this.fpsN || 0) + 1;
    if (this.fpsAcc > 4) {
      const fps = this.fpsN / this.fpsAcc;
      this.fpsAcc = 0; this.fpsN = 0;
      if (document.hidden) return;
      if (fps < 26 && this.quality > 0) { this.quality--; this.applyQuality(); }
      else if (fps > 58 && this.quality < 2 && this.time > 20 && !this.upgraded) { this.quality++; this.upgraded = true; this.applyQuality(); }
    }
  }

  scenePose(index, t, D, pos, look) {
    const s = this.scenes[index];
    s.def.pos.at(t, pos);
    s.def.look.at(t, look);
    if (s.camera) s.camera(t, D, pos, look);
  }

  render(dt) {
    const time = this.time;
    globalUniforms.uTime.value = time;
    const cam = this.camera;
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    let activeIndex = -1, activeT = 0, D = 60, transitionK = 1;
    const m = this.mode;

    if (m.type === 'scene') {
      const el = m.getElapsed();
      activeIndex = m.index;
      D = Math.max(10, (m.durationMs - m.introMs) / 1000);
      if (el < m.introMs) {
        transitionK = clamp(el / m.introMs);
        activeT = 0;
      } else {
        activeT = clamp((el - m.introMs) / (m.durationMs - m.introMs));
      }
    } else if (m.type === 'review') {
      activeIndex = m.index;
      D = m.loopSeconds;
      const el = time - this.modeStart;
      activeT = (el / m.loopSeconds) % 1;
      // dip to cream at the loop seam
      const edge = Math.min(activeT, 1 - activeT) * m.loopSeconds;
      if (edge < 0.6 && el > 1) this.fade = Math.max(this.fade, 1 - edge / 0.6);
    } else if (m.type === 'fixed') {
      activeIndex = m.index; activeT = m.t; D = m.D || 120;
    }

    // ---- camera base pose
    const free = m.type === 'free';   // explorer mode: the game drives the camera itself
    if (free) {
      m.pose(cam, dt);
    } else if (activeIndex >= 0) {
      this.scenePose(activeIndex, activeT, D, pos, look);
      if (transitionK < 1) {
        // float from wherever we were, rising in an arc, to the scene's first pose
        const k = easeInOut(transitionK);
        const from = this.fromPos;
        const mid = from.clone().lerp(pos, 0.5);
        mid.y = Math.max(from.y, pos.y) + Math.min(14, from.distanceTo(pos) * 0.18) + 2;
        const p = new THREE.Vector3()
          .addScaledVector(from, (1 - k) * (1 - k))
          .addScaledVector(mid, 2 * k * (1 - k))
          .addScaledVector(pos, k * k);
        const qTo = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, THREE.Object3D.DEFAULT_UP));
        // look along the direction of travel mid-flight
        const travel = pos.clone().sub(from);
        travel.y *= 0.3;
        const qMid = travel.lengthSq() > 1
          ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, p.clone().add(travel), THREE.Object3D.DEFAULT_UP))
          : qTo;
        const qa = this.fromQuat.clone().slerp(qMid, smoothstep(0, 0.45, transitionK));
        cam.quaternion.copy(qa.slerp(qTo, smoothstep(0.55, 1, transitionK)));
        cam.position.copy(p);
      } else {
        cam.position.copy(pos);
        cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, THREE.Object3D.DEFAULT_UP));
      }
    } else {
      idlePose(time, pos, look);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, THREE.Object3D.DEFAULT_UP));
      const k = smoothstep(0, 3, time - (this.modeStart || 0));
      if (this.fromPos && k < 1) {
        cam.position.copy(this.fromPos).lerp(pos, ease(k));
        cam.quaternion.copy(this.fromQuat).slerp(q, ease(k));
      } else {
        cam.position.copy(pos);
        cam.quaternion.copy(q);
      }
    }

    // ---- free look + gentle movement (FPS-style)
    const interactive = activeIndex >= 0 && m.type !== 'fixed';
    if (this.recentre && transitionK < 1) {
      this.yaw = damp(this.yaw, 0, 2.5, dt);
      this.pitch = damp(this.pitch, 0, 2.5, dt);
      this.offset.multiplyScalar(Math.exp(-2.5 * dt));
    }
    if (interactive) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      fwd.y = 0; fwd.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const mv = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mv.add(fwd);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mv.sub(fwd);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mv.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mv.sub(right);
      if (this.keys.has('KeyE') || this.keys.has('Space')) mv.y += 1;
      if (this.keys.has('KeyQ') || this.keys.has('ShiftLeft')) mv.y -= 1;
      if (mv.lengthSq()) {
        this.offset.addScaledVector(mv.normalize(), dt * 2.2);
        const h = Math.hypot(this.offset.x, this.offset.z);
        if (h > 5) { this.offset.x *= 5 / h; this.offset.z *= 5 / h; }
        this.offset.y = clamp(this.offset.y, -1.2, 2.5);
      }
      cam.position.add(this.offset);
      // keep above ground / water
      let floor = heightAt(cam.position.x, cam.position.z);
      if (distStream(cam.position.x, cam.position.z) < STREAM_HALF_W + 1 || pondDist(cam.position.x, cam.position.z) < 1) floor = Math.max(floor, WATER_Y);
      cam.position.y = Math.max(cam.position.y, floor + 0.25);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.pitch);
      cam.quaternion.premultiply(qYaw).multiply(qPitch);
    }
    // subtle floating bob
    if (!free) cam.position.y += Math.sin(time * 0.7) * 0.03;
    cam.updateMatrixWorld();

    // ---- distance culling for small detail
    const camPos = cam.position;
    for (const o of this.lodObjects) {
      const bs = o.boundingSphere;
      if (!bs) continue;
      o.visible = bs.center.distanceTo(camPos) < bs.radius + o.userData.lod;
    }
    // ---- animate scenes near the camera
    for (const s of this.scenes) {
      const d = Math.hypot(camPos.x - s.center.x, camPos.z - s.center.z);
      const near = d < 115 || s.index === activeIndex || (transitionK < 1 && Math.abs(s.index - activeIndex) <= 1);
      s.group.visible = near;
      if (!near) continue;
      let t = 0.5, sd = D;
      if (free) { t = m.sceneT(s.index, time); sd = m.sceneD ? m.sceneD(s.index) : 60; }
      else if (activeIndex >= 0) t = s.index < activeIndex ? 1 : s.index > activeIndex ? 0 : activeT;
      s.update(t, time, dt, sd);
    }
    this.lastInfo = { index: activeIndex, t: activeT, transition: transitionK < 1 };

    // wind & sound mix follow the active scene
    let act = activeIndex >= 0 ? this.scenes[activeIndex] : null;
    if (free) {
      // sounds and wind follow whichever place you are walking through
      let best = 70;
      for (const sc of this.scenes) {
        const d = Math.hypot(camPos.x - sc.center.x, camPos.z - sc.center.z);
        if (d < best) { best = d; act = sc; }
      }
    }
    globalUniforms.uGust.value = damp(globalUniforms.uGust.value, act?.gust ? 1 : 0.15, 0.5, dt);
    globalUniforms.uWind.value = 1;
    this.audioMix = act ? act.audio : { wind: 0.5, birds: 0.6, leaves: 0.2 };

    // swallows
    const focus = act ? act.center : new THREE.Vector3(0, 0, 40);
    for (const o of this.swallows) {
      const a = time * o.sp + o.ph;
      const x = focus.x + Math.cos(a) * o.r + Math.sin(a * 2.3) * 4;
      const z = focus.z + Math.sin(a) * o.r * 0.7;
      const y = heightAt(x, z) + o.h + Math.sin(a * 3) * 3;
      const b = o.b.group;
      const dx = x - b.position.x, dz = z - b.position.z;
      b.position.set(x, y, z);
      b.rotation.y = Math.atan2(dx, dz);
      b.rotation.z = Math.sin(a * 2.3) * 0.5;
      const glide = Math.sin(time * 0.9 + o.ph) > 0.3;
      if (glide) { o.b.wings[0].rotation.z = -0.9; o.b.wings[1].rotation.z = 0.9; } else o.b.flap(time * 26 + o.ph, 1.2);
    }

    this.petals.update(dt, time);
    this.splashes.update(dt);
    this.env.clouds.rotation.y = time * 0.002;

    // ---- shadow frustum follows what we're looking at (texel-snapped to avoid shimmer)
    const sun = this.env.sun;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const focusPt = camPos.clone().addScaledVector(f, 22);
    focusPt.y = Math.min(focusPt.y, camPos.y);
    const sc = sun.shadow.camera;
    const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
    const R = new THREE.Vector3().crossVectors(sunDir, THREE.Object3D.DEFAULT_UP).normalize();
    const U = new THREE.Vector3().crossVectors(R, sunDir).normalize();
    const a = Math.round(focusPt.dot(R) / texel) * texel;
    const b = Math.round(focusPt.dot(U) / texel) * texel;
    const c = focusPt.dot(sunDir);
    focusPt.copy(R).multiplyScalar(a).addScaledVector(U, b).addScaledVector(sunDir, c);
    sun.target.position.copy(focusPt);
    sun.position.copy(focusPt).addScaledVector(sunDir, 220);
    sun.target.updateMatrixWorld();

    // ---- fade overlay
    this.fade = damp(this.fade, this.fadeTarget, 1.6, dt);
    this.post.grade.uniforms.uFade.value = this.fade < 0.002 ? 0 : this.fade;
    this.post.grade.uniforms.uTime.value = time;

    if (this.quality >= 2) {
      this.post.composer.render(dt);
    } else {
      // cheaper path: skip bloom, keep the colour grade
      this.post.bloom.enabled = false;
      this.post.composer.render(dt);
    }
    if (this.quality >= 2) this.post.bloom.enabled = true;
  }
}
