/*
 * Willow Park Explorer — single-player first-person free roam.
 *  - Treasure hunt: clue 1 is given at the gate; each clue's riddle leads to the next
 *    hidden scroll; the last one leads to the Park Keeper's treasure chest.
 *  - Every scroll after the first is SEALED: it is only revealed once the player wins the
 *    mini-game linked to it (feed the birds, climb the oak, fish, keepy-uppy, skip stones).
 *    Each game has a clear goal shown before it starts, and earns a badge.
 *  - Keyboard + mouse (pointer lock) or tablet (virtual joystick, drag to look).
 */
import * as THREE from 'three';
import { ParkWorld } from './world/world.js';
import { ParkAudio } from './audio.js';
import {
  heightAt, pondDist, PARK_HALF, SPOTS, PATHS, POND, streamCurve, STREAM_HALF_W, WATER_Y, FOOTBALL_SPOT, distStream,
} from './world/layout.js';
import { SCENES, OAK, OAK_SPIN } from './world/paths.js';
import { Bird, Fish } from './world/animals.js';
import { Ripples } from './world/water.js';
import { createFootball } from './world/props.js';
import { canvasTex, softDotTexture, clamp, lerp, ease } from './world/util.js';

const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id || (id === 'modal' && s.id === 'hud')); }
let toastT;
function bigToast(msg, ms = 1800) {
  const t = $('toast2'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
const speak = text => {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[📜🌰🪁⭐🐦🌳🎣🪨✨💡🏅]/gu, ''));
  const v = speechSynthesis.getVoices().find(x => /en-GB/i.test(x.lang)) || speechSynthesis.getVoices().find(x => /^en/i.test(x.lang));
  if (v) u.voice = v;
  u.rate = 0.9;
  speechSynthesis.speak(u);
};

// ------------------------------------------------------------ world
const world = new ParkWorld($('world'));
window.__world = world;
const audio = new ParkAudio();

// ------------------------------------------------------------ places
const streamPoint = (x, z) => {
  let best = 0, bd = Infinity; const p = V(0, 0, 0);
  for (let i = 0; i <= 1500; i++) { streamCurve.getPointAt(i / 1500, p); const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i / 1500; } }
  const P = streamCurve.getPointAt(best), T = streamCurve.getTangentAt(best);
  let N = V(-T.z, 0, T.x); if (N.z < 0) N.negate(); // south bank normal
  return { P, T, N };
};
const a0 = OAK_SPIN.a0;
const polar = (a, r) => V(OAK.x + Math.cos(a) * r, 0, OAK.z + Math.sin(a) * r);
const fishBank = streamPoint(-26, -30);
const bridgeBank = streamPoint(-4, -28.5);
const STATIONS = {
  feed: { name: 'Feed the Birds', badge: '🐦', badgeName: 'Bird Friend', icon: '🐦', pos: V(-7.5, 0, 89.4), yaw: 0, pitch: -0.4, face: V(0.3, 0, 1) },
  climb: { name: 'Climb the Great Oak', badge: '🌳', badgeName: 'Tree Climber', icon: '🌳', pos: polar(a0 - 0.25, 4.4), face: V(Math.cos(a0 - 0.25), 0, Math.sin(a0 - 0.25)) },
  fish: { name: 'Go Fishing', badge: '🎣', badgeName: 'Gentle Angler', icon: '🎣', pos: fishBank.P.clone().addScaledVector(fishBank.N, STREAM_HALF_W + 1.9) },
  kick: { name: 'Keepy-Uppy', badge: '⚽', badgeName: 'Keepy-Uppy Champ', icon: '⚽', pos: FOOTBALL_SPOT.clone().add(V(-1.6, 0, 3.4)), yaw: 0.2, pitch: -0.05, face: V(0, 0, 1) },
  skip: { name: 'Skip Stones', badge: '🪨', badgeName: 'Skipping Star', icon: '🪨', pos: V(71, 0, 6.8), yaw: Math.PI, pitch: -0.12, face: V(0, 0, -1) },
};
// the goal of each game, shown before it starts and at the top of the screen while playing
const GOALS = {
  feed: {
    goal: 'Feed all 10 birds in 35 seconds. You only have 14 handfuls of crumbs!',
    how: 'Throw crumbs right next to a hungry bird — birds only notice crumbs that land close to them. Careful: the greedy pigeons keep eating even when they are full!',
  },
  climb: {
    goal: 'Climb 20 metres to the stuck kite in 35 seconds.',
    how: 'Press LEFT, RIGHT, LEFT, RIGHT… Pressing the same side twice makes you slip. When an acorn falls, HOLD ON quickly or you get knocked down!',
  },
  fish: {
    goal: 'Catch 5 fish in 75 seconds.',
    how: 'Cast, then wait. Small nibbles are tricks — only STRIKE when the bobber dives under and you see “Strike!”. Then stop the arrow inside the green to reel the fish in.',
  },
  kick: {
    goal: 'Do 10 keepy-ups in a row before the time (60 s) runs out.',
    how: 'Kick when the ball drops into the green zone, just above your foot. Too early or too late and the streak starts again. Every kick makes the ball faster!',
  },
  skip: {
    goal: 'Make ONE stone skip 7 times. You have 5 stones.',
    how: 'Stop the POWER bar in the green (full power), then stop the ANGLE bar in the green (nice and flat). Both bars are fast!',
  },
};
STATIONS.fish.yaw = Math.atan2(fishBank.N.x, fishBank.N.z); // face the water (−N)
STATIONS.fish.pitch = -0.32;
STATIONS.fish.face = fishBank.N.clone();
STATIONS.climb.yaw = Math.atan2(-(OAK.x - STATIONS.climb.pos.x), -(OAK.z - STATIONS.climb.pos.z));

const CLUES = [
  { at: null, text: 'Find the place where water jumps and splashes. The next clue is on the ground beside the big stone bowl.' },
  { at: V(-1.6, 0, 70.4), text: 'Well done! Now find the oldest, biggest tree in the park. The next clue is hiding between its roots.' },
  { at: polar(a0 + 2.4, 4.6), text: 'Listen for running water. Follow the path to the little wooden bridge. Look by the water near the bridge.' },
  { at: bridgeBank.P.clone().addScaledVector(bridgeBank.N, STREAM_HALF_W + 1.1).addScaledVector(bridgeBank.T, 2.0), text: 'Find the meadow full of red poppies. Someone lost their football there. Look next to the ball!' },
  { at: FOOTBALL_SPOT.clone().add(V(0.7, 0, 0.35)), text: 'Go to the pond where the ducks swim. Look behind the curtain of the weeping willow tree.' },
  { at: V(52.6, 0, 32.8), text: 'This is the last clue! The treasure is by the gate where you can see houses. Look next to the lamp post.' },
];
const TREASURE = V(124.3, 0, 26.6);
// each scroll (clue index) is sealed until this mini-game has been won
const SEAL = { 1: 'feed', 2: 'climb', 3: 'fish', 4: 'kick', 5: 'skip' };

// ------------------------------------------------------------ game state
const G = {
  phase: 'loading',   // loading | start | play | modal | mg | done
  clue: 0,            // index of the clue the player is currently following (0 = clue 1)
  badges: new Set(),
  startTime: 0,
  hintUntil: 0,
  finished: false,
};
const P = { pos: V(0, 0, 126.5), yaw: 0, pitch: -0.04, bob: 0, y: 0, speed: 0 };
const keys = new Set();
const joy = { x: 0, y: 0, id: null };
let camOverride = null; // mini-games can take over the camera

// ------------------------------------------------------------ 3D props: clue scrolls, chest, station signs
const sparkleTex = softDotTexture('rgba(255,240,170,1)', 'rgba(255,200,80,0)');
function makeScroll() {
  const g = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 14), new THREE.MeshStandardMaterial({ color: '#f6e7c2', roughness: 0.8 }));
  paper.rotation.z = Math.PI / 2; paper.castShadow = true;
  g.add(paper);
  for (const x of [-0.17, 0.17]) {
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 14), new THREE.MeshStandardMaterial({ color: '#8a5a2a' }));
    end.rotation.z = Math.PI / 2; end.position.x = x; g.add(end);
  }
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.012, 6, 16), new THREE.MeshStandardMaterial({ color: '#d0303a' }));
  ribbon.rotation.y = Math.PI / 2; g.add(ribbon);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkleTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
  glow.scale.setScalar(0.9); glow.position.y = 0.05;
  g.add(glow);
  g.userData.glow = glow;
  return g;
}
const scrolls = CLUES.map((c, i) => {
  if (!c.at) return null;
  const s = makeScroll();
  s.position.set(c.at.x, heightAt(c.at.x, c.at.z) + 0.1, c.at.z);
  s.visible = false;
  return s;
});
function makeChest() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#8a5530', roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: '#f2c040', metalness: 0.8, roughness: 0.25, emissive: '#5a3a00' });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.45), wood); box.position.y = 0.2; box.castShadow = true; g.add(box);
  for (const x of [-0.3, 0.3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.47), gold); b.position.set(x, 0.2, 0); g.add(b); }
  const lid = new THREE.Group(); lid.position.set(0, 0.4, -0.225); g.add(lid);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.7, 16, 1, false, 0, Math.PI), wood);
  top.rotation.z = Math.PI / 2; top.position.z = 0.225; top.castShadow = true; lid.add(top);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), gold); lock.position.set(0, 0.36, 0.24); g.add(lock);
  const acorn = new THREE.Group();
  const nut = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), gold); nut.scale.set(1, 1.25, 1); acorn.add(nut);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), gold); cap.position.y = 0.05; acorn.add(cap);
  acorn.position.y = 0.32; acorn.visible = false; g.add(acorn);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkleTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  glow.scale.setScalar(1.6); glow.position.y = 0.45; g.add(glow);
  g.userData = { lid, acorn, glow };
  return g;
}
const chest = makeChest();
chest.position.set(TREASURE.x, heightAt(TREASURE.x, TREASURE.z), TREASURE.z);
chest.rotation.y = -Math.PI / 2 + 0.3;
chest.visible = false;

function signTex(icon, text) {
  return canvasTex(512, 256, g => {
    g.fillStyle = '#6b4a2a'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#f2d08a'; g.lineWidth = 12; g.strokeRect(10, 10, 492, 236);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '100px sans-serif'; g.fillText(icon, 256, 96);
    g.fillStyle = '#fff3d6'; g.font = 'bold 44px Georgia, serif';
    let fs = 44; while (g.measureText(text).width > 460 && fs > 20) { fs -= 2; g.font = `bold ${fs}px Georgia, serif`; }
    g.fillText(text, 256, 200);
  });
}
const ringTex = canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,220,120,0)'); gr.addColorStop(0.75, 'rgba(255,220,120,0.9)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
function makeStationSign(st) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#7a5532', roughness: 0.9 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), wood); post.position.y = 0.75; post.castShadow = true; g.add(post);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshStandardMaterial({ map: signTex(st.icon, st.name), roughness: 0.8, side: THREE.DoubleSide }));
  board.position.y = 1.45; g.add(board);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.position.y = 0.04; g.add(ring);
  g.userData.ring = ring;
  return g;
}

// ------------------------------------------------------------ interactables
function near(pos, r) { return Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) < r; }
function currentInteract() {
  if (G.phase !== 'play') return null;
  const c = G.clue;
  if (c >= 1 && c < CLUES.length && scrolls[c] && near(scrolls[c].position, 2.2)) {
    const sealed = !G.badges.has(STATIONS[SEAL[c]].badge);
    return sealed
      ? { label: 'Sealed clue — break the seal', icon: '🔒', act: () => sealedClue(c) }
      : { label: 'Pick up the clue', icon: '📜', act: () => findClue(c) };
  }
  if (c >= CLUES.length && !G.finished && near(chest.position, 2.4)) return { label: 'Open the treasure chest', icon: '🧰', act: openChest };
  for (const [key, st] of Object.entries(STATIONS)) {
    if (near(st.pos, 2.4)) return { label: `${st.name}`, icon: st.icon, act: () => startGame(key) };
  }
  return null;
}

// ------------------------------------------------------------ modal helpers
function modal({ icon = '📜', title, text, buttons, scroll = false, say = false }) {
  G.phase = 'modal';
  document.exitPointerLock?.();
  $('modalIcon').textContent = icon;
  $('modalTitle').textContent = title;
  $('modalText').textContent = text;
  $('modalCard').classList.toggle('scroll', scroll);
  const wrap = $('modalBtns');
  wrap.innerHTML = '';
  for (const [label, fn, primary] of buttons) {
    const b = document.createElement('button');
    b.className = 'btn' + (primary ? ' primary' : '');
    b.textContent = label;
    b.addEventListener('click', () => { fn(); });
    wrap.appendChild(b);
  }
  show('modal');
  if (say) speak(`${title}. ${text}`);
}
function closeModal() {
  speechSynthesis?.cancel?.();
  G.phase = 'play';
  show('hud');
  if (!isTouch) world.renderer.domElement.requestPointerLock?.();
}

// ------------------------------------------------------------ clue chain
function updateQuest() {
  // G.clueShown = the clue whose riddle we're following; G.clue = index of the next scroll to find
  const shown = G.clueShown ?? 0;
  $('clueNum').textContent = String(shown + 1);
  const sealKey = G.sealed === G.clue ? SEAL[G.clue] : null;
  $('questText').textContent = G.finished ? 'You found the treasure! Keep exploring and try every game.'
    : sealKey ? `🔒 Clue ${G.clue + 1} is sealed! Win “${STATIONS[sealKey].name}” to open it. Goal: ${GOALS[sealKey].goal}`
      : CLUES[shown].text;
  $('badgeRow').innerHTML = Object.values(STATIONS).map(s => `<span class="${G.badges.has(s.badge) ? 'on' : ''}" title="${s.badgeName}">${s.badge}</span>`).join('');
  scrolls.forEach((s, i) => { if (s) s.visible = G.phase !== 'start' && i === G.clue; });
  chest.visible = G.clue >= CLUES.length;
}
function showClue(i, fresh = false) {
  const last = i === CLUES.length - 1;
  modal({
    icon: '📜', scroll: true, say: true,
    title: fresh ? `You found clue ${i + 1}!` : `Clue ${i + 1} of 6`,
    text: CLUES[i].text,
    buttons: [['🔊 Read it to me', () => speak(CLUES[i].text)], [last && fresh ? 'Find the treasure! ▶' : 'Let’s go! ▶', closeModal, true]],
  });
}
function sealedClue(i) {
  const key = SEAL[i], st = STATIONS[key];
  G.sealed = i;
  updateQuest();
  modal({
    icon: '🔒', scroll: true, say: true,
    title: `Clue ${i + 1} is sealed!`,
    text: `The Park Keeper sealed this scroll with wax. To break the seal you must win “${st.name}”.\n\n🎯 Goal: ${GOALS[key].goal}\n\n${GOALS[key].how}`,
    buttons: [['Not yet', closeModal], ['Play now ▶', () => startGame(key, false), true]],
  });
}
function findClue(i) {
  G.sealed = null;
  G.clueShown = i;       // read the riddle on this scroll…
  G.clue = i + 1;        // …which leads to the next scroll (or, after the last one, the treasure)
  updateQuest();
  confetti(60);
  showClue(i, true);
}
function openChest() {
  G.finished = true;
  const secs = Math.round((performance.now() - G.startTime) / 1000);
  let k = 0;
  const lid = chest.userData.lid;
  const anim = () => {
    k = Math.min(1, k + 0.03);
    lid.rotation.x = -ease(k) * 1.9;
    chest.userData.acorn.visible = k > 0.4;
    chest.userData.acorn.position.y = 0.32 + ease(Math.max(0, (k - 0.4) / 0.6)) * 0.35;
    if (k < 1) requestAnimationFrame(anim);
  };
  anim();
  confetti(220);
  for (let i = 0; i < 40; i++) world.splashes.emit(chest.position.x, chest.position.y + 0.5, chest.position.z, 1, 1.2, 3, chest.position.y);
  setTimeout(() => modal({
    icon: '🌰', title: 'You found the treasure!',
    text: `Inside the chest is the Park Keeper's GOLDEN ACORN!\n\nTime: ${Math.floor(secs / 60)} min ${secs % 60} s\nBadges: ${G.badges.size} of 5 ${[...G.badges].join(' ')}\n\n${G.badges.size < 5 ? 'Can you earn all five badges? Look for the signposts!' : 'Amazing — you earned every badge!'}`,
    say: true,
    buttons: [['Keep exploring ▶', () => { updateQuest(); closeModal(); }, true], ['Play again ↺', () => location.reload()]],
  }), 1400);
}

// ------------------------------------------------------------ hint compass + minimap
function hintTarget() {
  if (G.finished) return null;
  if (G.clue >= CLUES.length) return chest.position;
  if (G.clue === 0) return CLUES[1].at;
  return scrolls[G.clue]?.position || null;
}
const map = { size: 180, ext: 136 };
const mapBase = document.createElement('canvas');
mapBase.width = mapBase.height = map.size;
const m2c = (x, z) => [(x + map.ext) / (map.ext * 2) * map.size, (z + map.ext) / (map.ext * 2) * map.size];
function drawMapBase() {
  const g = mapBase.getContext('2d');
  g.fillStyle = '#6a9a36'; g.fillRect(0, 0, map.size, map.size);
  g.fillStyle = '#7fae44';
  g.beginPath(); g.arc(...m2c(SPOTS.glade.x, SPOTS.glade.z), 30 / map.ext * map.size / 2, 0, 7); g.fill();
  g.strokeStyle = '#d9c08a'; g.lineWidth = 2.2; g.lineCap = 'round';
  for (const c of PATHS) {
    g.beginPath();
    c.getSpacedPoints(60).forEach((p, i) => (i ? g.lineTo(...m2c(p.x, p.z)) : g.moveTo(...m2c(p.x, p.z))));
    g.stroke();
  }
  g.strokeStyle = '#4a8ad0'; g.lineWidth = 3;
  g.beginPath(); streamCurve.getSpacedPoints(80).forEach((p, i) => (i ? g.lineTo(...m2c(p.x, p.z)) : g.moveTo(...m2c(p.x, p.z)))); g.stroke();
  g.fillStyle = '#4a8ad0';
  g.save(); g.translate(...m2c(POND.x, POND.z)); g.rotate(POND.rot);
  g.beginPath(); g.ellipse(0, 0, POND.rx / map.ext * map.size / 2, POND.rz / map.ext * map.size / 2, 0, 0, 7); g.fill(); g.restore();
  g.fillStyle = '#d8c49c'; g.beginPath(); g.arc(...m2c(0, 76), 15 / map.ext * map.size / 2, 0, 7); g.fill();
  g.fillStyle = '#2f5a22'; g.beginPath(); g.arc(...m2c(OAK.x, OAK.z), 12 / map.ext * map.size / 2, 0, 7); g.fill();
  g.strokeStyle = 'rgba(40,30,20,.6)'; g.lineWidth = 2;
  g.strokeRect(...m2c(-PARK_HALF, -PARK_HALF), PARK_HALF * 2 / map.ext * map.size / 2, PARK_HALF * 2 / map.ext * map.size / 2);
  g.font = '15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const st of Object.values(STATIONS)) g.fillText(st.icon, ...m2c(st.pos.x, st.pos.z));
  g.fillText('🚪', ...m2c(0, 128)); g.fillText('🚪', ...m2c(128, 30));
}
function drawMap(now) {
  const c = $('minimap'), g = c.getContext('2d');
  g.clearRect(0, 0, map.size, map.size);
  g.save();
  g.beginPath(); g.arc(map.size / 2, map.size / 2, map.size / 2, 0, 7); g.clip();
  g.drawImage(mapBase, 0, 0);
  const tgt = now < G.hintUntil ? hintTarget() : null;
  if (tgt) {
    g.fillStyle = 'rgba(255,220,80,0.9)';
    g.beginPath(); g.arc(...m2c(tgt.x, tgt.z), 6 + Math.sin(now / 150) * 2, 0, 7); g.fill();
  }
  const [px, py] = m2c(P.pos.x, P.pos.z);
  g.translate(px, py); g.rotate(-P.yaw);
  g.fillStyle = '#ff4a3a'; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function hint() {
  if (G.phase !== 'play' || !hintTarget()) return;
  G.hintUntil = performance.now() + 9000;
  bigToast('💡 Follow the arrow!', 1500);
}

// ------------------------------------------------------------ player movement
function blocked(x, z) {
  if (Math.abs(x) > PARK_HALF - 2.2 || Math.abs(z) > PARK_HALF - 2.2) return true;
  if (pondDist(x, z) < 0.4) return true;                         // don't walk into the pond
  if (Math.hypot(x - SPOTS.fountain.x, z - SPOTS.fountain.z) < 5.4) return true; // fountain basin
  if (Math.hypot(x - OAK.x, z - OAK.z) < 2.4) return true;      // oak trunk
  return false;
}
function movePlayer(dt) {
  let fx = 0, fz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fz -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1;
  let run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (joy.id !== null) { fx = joy.x; fz = -joy.y; run = Math.hypot(joy.x, joy.y) > 0.92; }
  const mag = Math.min(1, Math.hypot(fx, fz));
  const wading = distStream(P.pos.x, P.pos.z) < STREAM_HALF_W + 0.4;
  const speed = (run ? 6 : 3.3) * (wading ? 0.55 : 1) * mag;
  P.speed = lerp(P.speed, speed, 1 - Math.exp(-10 * dt));
  if (mag > 0.01) {
    const nx = fx / (mag || 1), nz = fz / (mag || 1);
    const s = Math.sin(P.yaw), c = Math.cos(P.yaw);
    const dx = (nx * c - nz * s) * P.speed * dt;
    const dz = (-nx * s - nz * c) * P.speed * dt;
    if (!blocked(P.pos.x + dx, P.pos.z)) P.pos.x += dx;
    if (!blocked(P.pos.x, P.pos.z + dz)) P.pos.z += dz;
    P.bob += P.speed * dt * 2.2;
  }
  let ground = heightAt(P.pos.x, P.pos.z);
  if (wading) ground = Math.max(ground, WATER_Y - 0.3);
  P.y = lerp(P.y || ground, ground, 1 - Math.exp(-12 * dt));
}
function firstPersonPose(cam) {
  cam.position.set(P.pos.x, P.y + 1.55 + Math.sin(P.bob) * 0.035 * Math.min(1, P.speed / 3), P.pos.z);
  cam.quaternion.setFromEuler(new THREE.Euler(P.pitch, P.yaw, 0, 'YXZ'));
}

// ============================================================ mini-games
const mgUI = {
  open(title, help) {
    document.body.classList.add('in-mg');
    document.exitPointerLock?.();
    $('mgTitle').textContent = title; $('mgHelp').textContent = help;
    $('mgStat').textContent = ''; $('mgTime').textContent = ''; $('mgMsg').textContent = ''; $('mgGoal').textContent = '';
    this.bar(false); this.buttons([]);
  },
  close() { document.body.classList.remove('in-mg'); this.buttons([]); },
  bar(on, { zone = null, needle = 0, label = '' } = {}) {
    $('mgBar').classList.toggle('show', on);
    if (!on) return;
    $('mgZone').style.display = zone ? 'block' : 'none';
    if (zone) { $('mgZone').style.left = zone[0] * 100 + '%'; $('mgZone').style.width = (zone[1] - zone[0]) * 100 + '%'; }
    $('mgNeedle').style.left = needle * 100 + '%';
    $('mgBarLabel').textContent = label;
  },
  buttons(list) {
    const w = $('mgButtons'); w.innerHTML = '';
    for (const [label, fn, primary] of list) {
      const b = document.createElement('button');
      b.className = 'btn big' + (primary ? ' primary' : '');
      b.textContent = label;
      b.addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
      w.appendChild(b);
    }
  },
  msg(t, color = '') { $('mgMsg').textContent = t; $('mgMsg').style.color = color; },
};
let MG = null; // active mini-game
function startGame(key, intro = true) {
  const st = STATIONS[key];
  if (intro) {
    return modal({
      icon: st.icon, title: st.name, say: true,
      text: `🎯 Goal: ${GOALS[key].goal}\n\n${GOALS[key].how}`,
      buttons: [['Not now', closeModal], ['Start ▶', () => startGame(key, false), true]],
    });
  }
  speechSynthesis?.cancel?.();
  show('hud');
  if (!G.ret) G.ret = { pos: P.pos.clone(), yaw: P.yaw, pitch: P.pitch };
  G.phase = 'mg';
  MG = GAMES[key]();
  MG.key = key;
  MG.start(st);
  $('mgGoal').textContent = `🎯 ${GOALS[key].goal}`;
}
function restorePlayer() {
  if (!G.ret) return;
  P.pos.copy(G.ret.pos); P.yaw = G.ret.yaw; P.pitch = G.ret.pitch;
  G.ret = null;
}
function endGame(won, summary) {
  const key = MG.key;
  const st = STATIONS[key];
  MG.cleanup?.();
  MG = null;
  camOverride = null;
  mgUI.close();
  const first = won && !G.badges.has(st.badge);
  if (won) G.badges.add(st.badge);
  updateQuest();
  if (won) confetti(120);
  const sealedHere = G.sealed != null && G.sealed === G.clue && SEAL[G.sealed] === key;
  const again = ['Try again ↺', () => startGame(key, false)];
  let buttons;
  if (won && sealedHere) {
    const i = G.sealed;
    buttons = [['Break the seal & read clue 📜', () => { restorePlayer(); findClue(i); }, true]];
  } else if (sealedHere) {
    buttons = [again, ['Later ▶', () => { restorePlayer(); closeModal(); }]];
  } else {
    buttons = [[won ? 'Play again ↺' : 'Try again ↺', () => startGame(key, false)], ['Keep exploring ▶', () => { restorePlayer(); closeModal(); }, true]];
  }
  modal({
    icon: won ? '🏅' : '🙂',
    title: won ? (first ? `Badge earned: ${st.badgeName}!` : 'Great job!') : 'Not quite!',
    text: `${won ? '' : `🎯 Goal: ${GOALS[key].goal}\n\n`}${summary}${won && sealedHere ? '\n\nThe wax seal cracks open…' : ''}`,
    say: true,
    buttons,
  });
}
function quitGame() { if (!MG) return; MG.cleanup?.(); MG = null; camOverride = null; mgUI.close(); restorePlayer(); updateQuest(); G.phase = 'play'; if (!isTouch) world.renderer.domElement.requestPointerLock?.(); }
$('mgQuit').addEventListener('click', quitGame);
const lockView = st => { P.pos.copy(st.pos); P.yaw = st.yaw ?? P.yaw; P.pitch = st.pitch ?? P.pitch; };

// ---------------------------------------------------------------- 1. feed the birds
function feedGame() {
  const CENTER = V(-7.2, 0, 84.4);
  const birds = [], crumbs = [];
  const styles = ['sparrow', 'robin', 'bluetit', 'sparrow', 'finch', 'pigeon', 'sparrow', 'robin', 'finch', 'pigeon'];
  const NOTICE = 3;         // birds only notice crumbs this close
  const hungry = o => !o.fed || o.greedy;
  const heartTex = canvasTex(64, 64, g => { g.font = '52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('❤️', 32, 36); });
  const crumbGeo = new THREE.SphereGeometry(0.025, 6, 4), crumbMat = new THREE.MeshStandardMaterial({ color: '#d9b070' });
  let time = 35, fed = 0, handfuls = 14;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(V(0, 1, 0), -heightAt(CENTER.x, CENTER.z));
  const onTap = e => {
    if (e.target !== world.renderer.domElement) return;
    const r = world.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, world.camera);
    const hit = ray.ray.intersectPlane(plane, V(0, 0, 0));
    if (handfuls <= 0) return mgUI.msg('No crumbs left in your bag!', '#b05a1a');
    if (!hit || hit.distanceTo(CENTER) > 7.5) return mgUI.msg('Too far! Throw the crumbs closer to the birds.', '#b05a1a');
    handfuls--;
    for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(crumbGeo, crumbMat);
      const to = hit.clone().add(V((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4));
      const from = world.camera.position.clone().add(V(0, -0.4, 0));
      m.position.copy(from);
      world.scene.add(m);
      crumbs.push({ m, from, to, t: 0, landed: false, eaten: false });
    }
  };
  return {
    start(st) {
      lockView(st);
      mgUI.open('🐦 Feed the Birds', isTouch ? 'Tap the ground right next to a hungry bird. Hearts = fed. Pigeons are greedy!' : 'Click the ground right next to a hungry bird. Hearts = fed. Pigeons are greedy!');
      styles.forEach((s, i) => {
        const b = new Bird(s, s === 'pigeon' ? 1.9 : 1.5);
        const a = (i / styles.length) * Math.PI * 2;
        const p = CENTER.clone().add(V(Math.cos(a) * 3.6, 0, Math.sin(a) * 2.8));
        b.group.position.set(p.x, heightAt(p.x, p.z), p.z);
        world.scene.add(b.group);
        const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
        heart.scale.setScalar(0.35); heart.visible = false; world.scene.add(heart);
        birds.push({ b, fed: false, greedy: s === 'pigeon', target: null, eat: 0, heart, heartT: 0, wander: p.clone(), ph: Math.random() * 10 });
      });
      window.addEventListener('pointerdown', onTap);
    },
    update(dt, now) {
      time -= dt;
      $('mgStat').textContent = `Fed: ${fed} / ${birds.length} · 🍞 ${handfuls}`;
      $('mgTime').textContent = `⏱ ${Math.max(0, Math.ceil(time))}`;
      for (const c of crumbs) {
        if (c.landed) continue;
        c.t = Math.min(1, c.t + dt / 0.5);
        c.m.position.lerpVectors(c.from, c.to, c.t);
        c.m.position.y += Math.sin(c.t * Math.PI) * 1.2;
        if (c.t >= 1) { c.landed = true; c.m.position.y = heightAt(c.to.x, c.to.z) + 0.02; }
      }
      for (const o of birds) {
        const g = o.b.group;
        if (o.eat > 0) {
          o.eat -= dt;
          o.b.peck(Math.abs(Math.sin(o.eat * 12)));
          if (o.eat <= 0) {
            o.target.eaten = true; world.scene.remove(o.target.m);
            o.target = null;
            if (!o.fed) { o.fed = true; fed++; o.heartT = 1.4; mgUI.msg(['Yum!', 'Tweet tweet!', 'Thank you!', 'Delicious!'][fed % 4]); }
          }
          continue;
        }
        if (hungry(o) && !o.target) {
          let best = null, bd = NOTICE;
          for (const c of crumbs) {
            if (!c.landed || c.eaten || crumbs.some(x => x === c && birds.some(bb => bb.target === c))) continue;
            const d = g.position.distanceTo(c.m.position);
            if (d < bd) { bd = d; best = c; }
          }
          o.target = best;
        }
        const goal = o.target ? o.target.m.position : o.wander;
        const dx = goal.x - g.position.x, dz = goal.z - g.position.z, d = Math.hypot(dx, dz);
        if (d > 0.12) {
          const sp = o.target ? (o.greedy ? 2.6 : 2.0) : 1.0;
          g.position.x += (dx / d) * Math.min(d, sp * dt);
          g.position.z += (dz / d) * Math.min(d, sp * dt);
          g.rotation.y = Math.atan2(dx, dz);
          o.ph += dt * (o.target ? 14 : 6);
          g.position.y = heightAt(g.position.x, g.position.z) + Math.abs(Math.sin(o.ph)) * 0.05;
          o.b.peck(0); o.b.fold();
        } else if (o.target) { o.eat = 0.9; }
        else {
          o.wander.copy(CENTER).add(V((Math.random() - 0.5) * 7, 0, (Math.random() - 0.5) * 5.5));
          o.b.peck(Math.max(0, Math.sin(now / 300 + o.ph)) * 0.6);
        }
        if (o.heartT > 0) {
          o.heartT -= dt;
          o.heart.visible = true;
          o.heart.position.copy(g.position).add(V(0, 0.4 + (1.4 - o.heartT) * 0.4, 0));
          o.heart.material.opacity = Math.min(1, o.heartT);
        } else o.heart.visible = false;
      }
      const crumbsLeft = crumbs.some(c => !c.eaten) || birds.some(o => o.eat > 0);
      if (fed >= birds.length) endGame(true, `You fed all ${birds.length} birds with ${handfuls} handful${handfuls === 1 ? '' : 's'} to spare! They chirp a happy song for you.`);
      else if (time <= 0) endGame(false, `You fed ${fed} of ${birds.length} birds before time ran out. Throw crumbs right next to the hungry birds — not near the pigeons!`);
      else if (handfuls <= 0 && !crumbsLeft) endGame(false, `You ran out of crumbs after feeding ${fed} of ${birds.length} birds. Aim each handful right beside a bird with no heart yet!`);
    },
    cleanup() {
      window.removeEventListener('pointerdown', onTap);
      for (const o of birds) { world.scene.remove(o.b.group); world.scene.remove(o.heart); }
      for (const c of crumbs) world.scene.remove(c.m);
    },
  };
}

// ---------------------------------------------------------------- 2. climb the oak
function climbGame() {
  const LIMIT = 35;
  let p = 0, last = null, time = 0, acorn = null, nextAcorn = 3, shake = 0;
  const tAt = k => OAK_SPIN.t0 + k * (OAK_SPIN.t1 - OAK_SPIN.t0);
  const pos = V(0, 0, 0), look = V(0, 0, 0);
  const step = side => {
    if (acorn && side !== 'hold') return mgUI.msg('Hold on — an acorn is falling! 🌰', '#b05a1a');
    if (side === 'hold') {
      if (acorn) { acorn = null; mgUI.msg('Phew! You held on tight. 💪'); bigToast('Safe!', 800); }
      return;
    }
    if (side === last) { p = Math.max(0, p - 0.03); shake = 0.3; mgUI.msg('Oops, you slipped! Use left, then right.', '#b05a1a'); }
    else { p = Math.min(1, p + 0.0125); shake = 0.12; mgUI.msg(''); }
    last = side;
  };
  const onKey = e => {
    if (e.repeat) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') step('L');
    if (e.code === 'ArrowRight' || e.code === 'KeyD') step('R');
    if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Space') step('hold');
  };
  return {
    start(st) {
      lockView(st);
      mgUI.open('🌳 Climb the Great Oak', isTouch ? 'Tap LEFT, RIGHT, LEFT, RIGHT to climb. When an acorn falls, tap HOLD ON fast!' : 'Press ← then → (or A then D) to climb. When an acorn falls, press ↓ (or S) fast to hold on!');
      mgUI.buttons([['✋ Left', () => step('L')], ['🤲 Hold on', () => step('hold')], ['Right ✋', () => step('R')]]);
      window.addEventListener('keydown', onKey);
      camOverride = cam => {
        SCENES[1].pos.at(tAt(p), pos); SCENES[1].look.at(tAt(p), look);
        pos.x += (Math.random() - 0.5) * shake * 0.2; pos.y += (Math.random() - 0.5) * shake * 0.2;
        cam.position.lerp(pos, 0.2);
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cam.position, look, THREE.Object3D.DEFAULT_UP));
        cam.quaternion.slerp(q, 0.2);
      };
    },
    update(dt) {
      time += dt;
      shake = Math.max(0, shake - dt);
      $('mgStat').textContent = `Height: ${Math.round(2 + p * 17.6)} m`;
      $('mgTime').textContent = `⏱ ${Math.max(0, Math.ceil(LIMIT - time))}`;
      this.bar = true;
      mgUI.bar(true, { needle: p, label: p < 0.2 ? '🐿️ squirrel' : p < 0.5 ? '🐣 nest' : p < 0.95 ? '🪁 kite' : '🪁 kite!' });
      if (!acorn) {
        nextAcorn -= dt;
        if (nextAcorn <= 0 && p > 0.05 && p < 0.98) { acorn = { t: 0.8 }; nextAcorn = 2.2 + Math.random() * 2; bigToast('🌰 Acorn! Hold on!', 800); mgUI.msg('🌰 Quick — hold on!', '#b05a1a'); }
      } else {
        acorn.t -= dt;
        if (acorn.t <= 0) { acorn = null; p = Math.max(0, p - 0.08); shake = 0.6; mgUI.msg('Bonk! The acorn knocked you down a bit.', '#b05a1a'); }
      }
      if (p >= 1) endGame(true, `You climbed 20 metres to the very top in ${Math.round(time)} seconds and rescued the stuck kite! 🪁`);
      else if (time >= LIMIT) endGame(false, `Time's up! You reached ${Math.round(2 + p * 17.6)} m of the 20 m. Keep a steady left-right rhythm and hold on as soon as an acorn falls.`);
    },
    cleanup() { window.removeEventListener('keydown', onKey); },
  };
}

// ---------------------------------------------------------------- 3. go fishing
const FISH = [
  { name: 'Minnow', em: '🐟', min: 5, max: 9, color: '#8a8a6a', speed: 1.9, zone: 0.18 },
  { name: 'Stickleback', em: '🐟', min: 4, max: 8, color: '#7a8a5a', speed: 2.1, zone: 0.17 },
  { name: 'Roach', em: '🐟', min: 14, max: 24, color: '#b0b0a0', speed: 2.4, zone: 0.15 },
  { name: 'Perch', em: '🐠', min: 15, max: 28, color: '#8aa04a', speed: 2.7, zone: 0.13 },
  { name: 'Brown Trout', em: '🐠', min: 22, max: 40, color: '#9a7a4a', speed: 3.1, zone: 0.11 },
];
function fishGame() {
  const GOAL = 5;
  let state = 'ready', timer = 0, caught = 0, time = 75, fish = null, needle = 0, zone = [0.4, 0.6], log = [], nibble = 0, nextNibble = 0;
  const rod = new THREE.Group();
  const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 1.5, 6), new THREE.MeshStandardMaterial({ color: '#7a4a2a' }));
  rodMesh.position.y = 0.75; rod.add(rodMesh);
  const tip = new THREE.Object3D(); tip.position.y = 1.5; rod.add(tip);
  rod.position.set(0.28, -0.42, -0.55); rod.rotation.set(-0.95, 0, -0.25);
  const bobber = new THREE.Group();
  const bw = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e8262e' }));
  const bb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  bobber.add(bw, bb);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#f4f0e0' }));
  line.frustumCulled = false;
  const ripples = new Ripples([world.streamMesh.material]);
  const landing = V(0, 0, 0), tipW = V(0, 0, 0);
  let jumper = null;
  const act = () => {
    if (state === 'ready') {
      state = 'cast'; timer = 0;
      const s = (Math.random() - 0.5) * 3;
      landing.copy(fishBank.P).addScaledVector(fishBank.T, s).addScaledVector(fishBank.N, (Math.random() - 0.5) * 1.2);
      landing.y = WATER_Y + 0.02;
      mgUI.msg('Splash! Now wait… don’t fall for the nibbles!');
    } else if (state === 'bite') {
      state = 'reel'; fish = FISH[Math.floor(Math.random() ** 1.6 * FISH.length)];
      const w = fish.zone; const z0 = 0.1 + Math.random() * (0.8 - w); zone = [z0, z0 + w]; timer = 0;
      mgUI.msg(`Something is on the line! Stop the arrow in the green!`, '#2a6aa0');
    } else if (state === 'reel') {
      if (needle >= zone[0] && needle <= zone[1]) {
        caught++;
        const len = Math.round(fish.min + Math.random() * (fish.max - fish.min));
        log.push(`${fish.em} ${fish.name} (${len} cm)`);
        bigToast(`${fish.em} You caught a ${fish.name}! ${len} cm`, 2000);
        mgUI.msg(`You gently let the ${fish.name} swim home. 💚`);
        jumper = { f: new Fish(fish.color, 0.22 + len / 120), t: 0 };
        world.scene.add(jumper.f.group);
        world.splashes.emit(landing.x, WATER_Y + 0.02, landing.z, 20, 1.2, 2, WATER_Y);
        ripples.add(landing.x, landing.z, 1, world.time);
      } else {
        mgUI.msg('Oh no — it wriggled away! Try again.', '#b05a1a');
      }
      state = 'rest'; timer = 0;
    } else if (state === 'wait') {
      // striking at a nibble (or at nothing) scares the fish away
      state = 'rest'; timer = 0;
      mgUI.msg(nibble > 0 ? 'That was only a nibble — you scared the fish away!' : 'Too early! The fish swam away. Wait for “Strike!”.', '#b05a1a');
    }
  };
  const onKey = e => { if (!e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter')) { e.preventDefault(); act(); } };
  const onClick = e => { if (e.target === world.renderer.domElement) act(); };
  return {
    start(st) {
      lockView(st);
      world.scene.add(world.camera);
      world.camera.add(rod);
      world.scene.add(bobber, line);
      bobber.visible = false;
      mgUI.open('🎣 Go Fishing', isTouch ? 'Tap CAST. Ignore the little nibbles — when it says STRIKE, tap fast! Then stop the arrow in the green.' : 'Click or press Space to cast. Ignore the little nibbles — when it says STRIKE, strike fast! Then stop the arrow in the green.');
      mgUI.buttons([['🎣 Cast / Strike', act, true]]);
      window.addEventListener('keydown', onKey);
      window.addEventListener('pointerdown', onClick);
    },
    update(dt, now) {
      time -= dt; timer += dt;
      $('mgStat').textContent = `Fish: ${caught} / ${GOAL}`;
      $('mgTime').textContent = `⏱ ${Math.max(0, Math.ceil(time))}`;
      tip.getWorldPosition(tipW);
      if (state === 'ready') { bobber.visible = false; mgUI.bar(false); }
      if (state === 'cast') {
        const k = Math.min(1, timer / 0.6);
        bobber.visible = true;
        bobber.position.lerpVectors(tipW, landing, k);
        bobber.position.y += Math.sin(k * Math.PI) * 0.8;
        if (k >= 1) { state = 'wait'; timer = 0; this.wait = 2 + Math.random() * 3.5; nibble = 0; nextNibble = 0.6 + Math.random() * 1.2; ripples.add(landing.x, landing.z, 0.6, world.time); }
      }
      if (state === 'wait' || state === 'bite') {
        bobber.position.copy(landing);
        bobber.position.y = WATER_Y + Math.sin(now / 300) * 0.01;
        if (state === 'wait') {
          // fake-out nibbles: a small twitch that is NOT a bite
          nibble = Math.max(0, nibble - dt);
          if (timer > nextNibble && timer < this.wait - 0.5) { nibble = 0.35; nextNibble = timer + 0.9 + Math.random() * 1.4; ripples.add(landing.x, landing.z, 0.25, world.time); }
          if (nibble > 0) bobber.position.y = WATER_Y - 0.015 + Math.sin(now / 35) * 0.012;
        }
        if (state === 'wait' && timer > this.wait) { state = 'bite'; timer = 0; bigToast('❗ Strike!', 700); mgUI.msg('❗ It’s biting — strike now!', '#c0302a'); }
        if (state === 'bite') {
          bobber.position.y = WATER_Y - 0.06 + Math.sin(now / 40) * 0.03;
          if (Math.random() < dt * 8) ripples.add(landing.x, landing.z, 0.4, world.time);
          if (timer > 0.75) { state = 'rest'; timer = 0; mgUI.msg('Too slow — the fish swam away. Try again!', '#b05a1a'); }
        }
      }
      if (state === 'reel') {
        needle = 0.5 + 0.5 * Math.sin(timer * fish.speed * 2.4);
        mgUI.bar(true, { zone, needle, label: 'reel it in!' });
        bobber.position.y = WATER_Y - 0.08 + Math.sin(now / 30) * 0.04;
        if (timer > 4) { state = 'rest'; timer = 0; mgUI.msg('The fish got tired of waiting and swam off!', '#b05a1a'); }
      }
      if (state === 'rest') { mgUI.bar(false); bobber.visible = false; if (timer > 1.6) { state = 'ready'; mgUI.msg(caught < GOAL ? 'Cast again!' : ''); } }
      line.visible = bobber.visible;
      if (bobber.visible) line.geometry.setFromPoints([tipW, bobber.position]);
      if (jumper) {
        jumper.t += dt;
        const k = jumper.t / 1.1;
        jumper.f.group.position.copy(landing).add(V(0, Math.sin(Math.min(1, k) * Math.PI) * 0.7, 0));
        jumper.f.group.rotation.set(-Math.PI / 2 + k * Math.PI, 0, 0);
        jumper.f.swim(now / 1000, 2);
        if (k >= 1) { world.splashes.emit(landing.x, WATER_Y, landing.z, 14, 1, 1.5, WATER_Y); world.scene.remove(jumper.f.group); jumper = null; }
      }
      if (caught >= GOAL && !jumper) endGame(true, `You caught ${GOAL} fish and let them all go home:\n${log.join('\n')}`);
      else if (time <= 0 && state !== 'reel') endGame(false, caught ? `You caught ${caught} of ${GOAL} fish:\n${log.join('\n')}` : 'No fish this time. Ignore the nibbles and strike the moment you see “Strike!”.');
    },
    cleanup() {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onClick);
      world.camera.remove(rod);
      world.scene.remove(bobber, line);
      if (jumper) world.scene.remove(jumper.f.group);
    },
  };
}

// ---------------------------------------------------------------- 4. skip stones
function skipGame() {
  const TARGET = 7, BEST_ANGLE = 12;
  let state = 'power', timer = 0, power = 0, angle = 0, throws = 5, best = 0, flight = null;
  const ripples = new Ripples([world.pondMesh.material]);
  const stone = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6), new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.6 }));
  stone.scale.set(1.2, 0.45, 1);
  const act = () => {
    if (state === 'power') { state = 'angle'; timer = 0; mgUI.msg('Now the angle — flat is best!'); }
    else if (state === 'angle') { throwStone(); }
  };
  function throwStone() {
    state = 'fly';
    // best angle is about 12° (nearly flat); steeper throws plop straight in
    const quality = clamp(1 - Math.abs(angle - BEST_ANGLE) / 14);
    const skips = angle > 32 ? 0 : Math.round(clamp(power * 9 * (0.3 + 0.7 * quality), 0, 10));
    const dir = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    const start = world.camera.position.clone().add(V(0, -0.5, 0)).addScaledVector(dir, 0.6);
    const pts = []; let d = 4.2 + power * 4; let hop = d * 0.8;
    for (let i = 0; i <= skips; i++) {
      const p = P.pos.clone().addScaledVector(dir, d); p.y = WATER_Y;
      if (i > 0 && pondDist(p.x, p.z) > -0.5) break;
      pts.push(p); hop *= 0.72; d += hop;
    }
    flight = { start, pts, i: -1, t: 0, count: 0, skips: Math.max(0, pts.length - 1) };
    stone.position.copy(start); stone.visible = true;
    throws--;
  }
  const onKey = e => { if (!e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter')) { e.preventDefault(); act(); } };
  const onClick = e => { if (e.target === world.renderer.domElement) act(); };
  return {
    start(st) {
      lockView(st);
      world.scene.add(stone); stone.visible = false;
      mgUI.open('🪨 Skip Stones', isTouch ? 'Tap THROW to stop the power bar in the green, then tap again to stop the angle in the green.' : 'Click or press Space to stop the power bar in the green, then again to stop the angle in the green.');
      mgUI.buttons([['🪨 Throw', act, true]]);
      window.addEventListener('keydown', onKey);
      window.addEventListener('pointerdown', onClick);
      mgUI.msg('Choose your power!');
    },
    update(dt) {
      timer += dt;
      $('mgStat').textContent = `Best: ${best} / ${TARGET} skips`;
      $('mgTime').textContent = `Stones left: ${throws}`;
      if (state === 'power') { power = 0.5 - 0.5 * Math.cos(timer * 4.6); mgUI.bar(true, { zone: [0.88, 1], needle: power, label: 'POWER' }); }
      if (state === 'angle') { angle = 45 * (0.5 - 0.5 * Math.cos(timer * 5)); mgUI.bar(true, { zone: [(BEST_ANGLE - 5) / 45, (BEST_ANGLE + 5) / 45], needle: angle / 45, label: `ANGLE ${Math.round(angle)}° — flat ⟵ ⟶ steep` }); }
      if (state === 'fly') {
        mgUI.bar(false);
        const f = flight;
        f.t += dt;
        const segDur = f.i < 0 ? 0.45 : 0.18 + 0.05 * (f.pts.length - f.i);
        const a = f.i < 0 ? f.start : f.pts[f.i];
        const b = f.pts[f.i + 1];
        if (!b) {
          // sinks
          stone.visible = false;
          if (a) { ripples.add(a.x, a.z, 1.2, world.time); world.splashes.emit(a.x, WATER_Y, a.z, 16, 0.8, 1.6, WATER_Y); }
          best = Math.max(best, f.skips);
          bigToast(f.skips ? `${f.skips} skip${f.skips === 1 ? '' : 's'}!` : 'Plop!', 1300);
          mgUI.msg(f.skips >= TARGET ? '⭐ Brilliant throw!' : f.skips ? `${f.skips} skips — you need ${TARGET}. Stop both bars inside the green!` : 'Plop! Try a flatter angle.');
          state = 'done'; timer = 0;
        } else {
          const k = Math.min(1, f.t / segDur);
          stone.position.lerpVectors(a, b, k);
          stone.position.y += Math.sin(k * Math.PI) * (f.i < 0 ? 0.25 : 0.06 + 0.05 * (f.pts.length - f.i) / 3);
          stone.rotation.y += dt * 30;
          if (k >= 1) {
            f.i++; f.t = 0;
            if (f.i > 0) { f.count++; mgUI.msg(`Skip ${f.count}!`); }
            ripples.add(b.x, b.z, 0.8, world.time);
            for (let n = 0; n < 6; n++) world.splashes.emitV(b.x, WATER_Y + 0.02, b.z, 0, 1.1, 0, WATER_Y, 0.5);
          }
        }
      }
      if (state === 'done' && timer > 1.6) {
        if (best >= TARGET) return endGame(true, `Your stone skipped ${best} times! You are a Skipping Star.`);
        if (throws <= 0) return endGame(false, `Your best throw skipped ${best} times — you need ${TARGET}. Stop the power bar right at the end and the angle bar in the green.`);
        state = 'power'; timer = 0; mgUI.msg('Choose your power!');
      }
    },
    cleanup() {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onClick);
      world.scene.remove(stone);
    },
  };
}
// ---------------------------------------------------------------- 5. keepy-uppy
function kickGame() {
  const GOAL = 10, LIMIT = 60, TOP = 2.0;
  let time = LIMIT, streak = 0, best = 0, state = 'serve', timer = 0, y = 1.2, vy = 0, cool = 0, spin = 0;
  const ball = createFootball(0.14);
  const base = V(0, 0, 0);
  const grav = () => 3.2 * (1 + streak * 0.045);
  const zoneH = () => Math.max(0.5, 0.8 - streak * 0.035);   // the kick window shrinks…
  const serve = () => { state = 'up'; y = 0.9; vy = 2.2; timer = 0; };
  const kick = () => {
    if (state !== 'up' || cool > 0) return;
    if (vy < 0 && y <= zoneH() && y > 0) {
      streak++; best = Math.max(best, streak);
      vy = Math.sqrt(2 * grav() * (1.25 + Math.random() * 0.6));   // …and each kick flies a different height
      cool = 0.25; spin = 14;
      mgUI.msg(streak >= GOAL ? '⭐ Ten in a row!' : ['Nice!', 'Keep going!', 'Great touch!', 'Again!'][streak % 4]);
      bigToast(String(streak), 500);
    } else {
      miss(vy >= 0 ? 'Too early — wait for the ball to come down!' : 'Too early — let it drop into the green!');
    }
  };
  function miss(text) {
    if (streak) bigToast('Streak lost!', 900);
    streak = 0; state = 'drop'; timer = 0;
    mgUI.msg(text, '#b05a1a');
  }
  const onKey = e => { if (!e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'KeyW')) { e.preventDefault(); kick(); } };
  const onClick = e => { if (e.target === world.renderer.domElement) kick(); };
  return {
    start(st) {
      lockView(st);
      const dir = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      base.copy(st.pos).addScaledVector(dir, 3.2);
      base.y = heightAt(base.x, base.z) + 0.14;
      ball.position.copy(base); world.scene.add(ball);
      mgUI.open('⚽ Keepy-Uppy', isTouch ? 'Tap KICK when the ball falls into the green zone.' : 'Click or press Space when the ball falls into the green zone.');
      mgUI.buttons([['⚽ Kick', kick, true]]);
      window.addEventListener('keydown', onKey);
      window.addEventListener('pointerdown', onClick);
      mgUI.msg('Get ready…');
    },
    update(dt) {
      time -= dt; timer += dt; cool = Math.max(0, cool - dt); spin = Math.max(0, spin - dt * 6);
      $('mgStat').textContent = `In a row: ${streak} / ${GOAL} · best ${best}`;
      $('mgTime').textContent = `⏱ ${Math.max(0, Math.ceil(time))}`;
      if (state === 'serve' && timer > 0.9) { serve(); mgUI.msg('Kick when it drops into the green!'); }
      if (state === 'up') {
        vy -= grav() * dt; y += vy * dt;
        if (y <= 0) { y = 0; miss('Too late — it hit the ground!'); }
      }
      if (state === 'drop') {
        // the ball bounces away a little, then you pick it up
        y = Math.max(0, Math.abs(Math.sin(timer * 7)) * 0.25 * Math.max(0, 1 - timer));
        if (timer > 1.1) { state = 'serve'; timer = 0; mgUI.msg('Pick it up — go again!'); }
      }
      ball.position.set(base.x, base.y + y, base.z);
      ball.rotation.x += dt * (2 + spin);
      mgUI.bar(true, { zone: [0, zoneH() / TOP], needle: clamp(y / TOP), label: 'ball height' });
      if (streak >= GOAL) return endGame(true, `${GOAL} keepy-ups in a row! Your best streak was ${best}. The football is very impressed.`);
      if (time <= 0) return endGame(false, `Time's up! Your best streak was ${best} of ${GOAL}. Watch the ball and kick just as it drops into the green.`);
    },
    cleanup() {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onClick);
      world.scene.remove(ball);
    },
  };
}
const GAMES = { feed: feedGame, climb: climbGame, fish: fishGame, kick: kickGame, skip: skipGame };

// ------------------------------------------------------------ input: keyboard + mouse
const canvas = $('world');
window.addEventListener('keydown', e => {
  keys.add(e.code);
  if (G.phase === 'play') {
    if (e.code === 'KeyE' || e.code === 'Enter') currentInteract()?.act();
    if (e.code === 'KeyH') hint();
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => {
  if (!isTouch && G.phase === 'play' && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
});
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas || G.phase !== 'play') return;
  P.yaw -= e.movementX * 0.0023;
  P.pitch = clamp(P.pitch - e.movementY * 0.0023, -1.35, 1.35);
});
document.addEventListener('pointerlockchange', () => {
  if (!isTouch && G.phase === 'play' && document.pointerLockElement !== canvas) pause();
});
function pause() {
  if (G.phase !== 'play') return;
  modal({
    icon: '⏸', title: 'Paused',
    text: isTouch ? 'Take a break!' : 'WASD / arrows — walk · Shift — run · mouse — look\nE — pick up / play · H — hint · Esc — pause',
    buttons: [['🔊 Sound on/off', () => { audio.setEnabled(!audio.enabled); toastMsg(audio.enabled ? 'Sound on' : 'Sound off'); }], ['Continue ▶', closeModal, true]],
  });
}
const toastMsg = m => { const t = $('toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1500); };
$('pauseBtn').addEventListener('click', pause);
$('clueBtn').addEventListener('click', () => { if (G.phase === 'play') showClue(Math.min(G.clueShown ?? 0, CLUES.length - 1)); });
$('sayBtn').addEventListener('click', () => speak($('questText').textContent));
$('hintBtn').addEventListener('click', hint);

// ------------------------------------------------------------ input: touch (joystick + drag to look)
const joyEl = $('joy'), knob = $('joyKnob');
joyEl.addEventListener('pointerdown', e => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); moveJoy(e); });
joyEl.addEventListener('pointermove', e => { if (e.pointerId === joy.id) moveJoy(e); });
const endJoy = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; } };
joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy);
function moveJoy(e) {
  const r = joyEl.getBoundingClientRect();
  let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  joy.x = x; joy.y = y;
  knob.style.transform = `translate(${x * 37}px, ${y * 37}px)`;
}
const looks = new Map();
canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); } });
canvas.addEventListener('pointermove', e => {
  const l = looks.get(e.pointerId);
  if (!l || G.phase !== 'play') return;
  P.yaw -= (e.clientX - l.x) * 0.0055;
  P.pitch = clamp(P.pitch - (e.clientY - l.y) * 0.0045, -1.3, 1.3);
  l.x = e.clientX; l.y = e.clientY;
});
const endLook = e => looks.delete(e.pointerId);
canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);
$('actBtn').addEventListener('pointerdown', e => { e.preventDefault(); currentInteract()?.act(); });

// ------------------------------------------------------------ main loop
let last = performance.now();
function tick() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.phase === 'play') movePlayer(dt);
  if (G.phase === 'mg' && MG) MG.update(dt, now);
  // glowing things
  for (const s of scrolls) if (s && s.visible) { s.rotation.y += dt; s.position.y = heightAt(s.position.x, s.position.z) + 0.12 + Math.sin(now / 400) * 0.05; s.userData.glow.material.opacity = 0.6 + Math.sin(now / 250) * 0.3; }
  if (chest.visible) chest.userData.glow.material.opacity = 0.4 + Math.sin(now / 300) * 0.25;
  for (const s of signs) s.userData.ring.material.opacity = 0.5 + Math.sin(now / 400) * 0.3;
  // prompt
  const it = currentInteract();
  $('prompt').classList.toggle('show', !!it);
  if (it) $('prompt').innerHTML = isTouch ? `${it.icon} ${it.label} — tap ✋` : `${it.icon} ${it.label} — press <kbd>E</kbd>`;
  $('actBtn').classList.toggle('ready', !!it);
  // hint compass
  const tgt = now < G.hintUntil ? hintTarget() : null;
  $('compass').classList.toggle('show', !!tgt && G.phase === 'play');
  if (tgt) {
    const ang = Math.atan2(tgt.x - P.pos.x, tgt.z - P.pos.z);       // world bearing
    const rel = ang - Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw)); // relative to facing
    $('compassArrow').style.transform = `rotate(${-rel}rad)`;
    $('compassDist').textContent = `${Math.round(Math.hypot(tgt.x - P.pos.x, tgt.z - P.pos.z))} m`;
  }
  if (G.phase !== 'loading') drawMap(now);
  audio.setMix(world.audioMix);
  audio.update(dt);
  requestAnimationFrame(tick);
}

// scene ambience while exploring: each place shows a calm moment (the glade replays the fox hunt)
const sceneT = (i, time) => [0.5, 0.22, 0.5, (time % 110) / 110, 0.12][i];
const sceneD = i => (i === 3 ? 110 : 60);
let signs = [];

// ------------------------------------------------------------ confetti
function confetti(n = 140) {
  const c = $('confetti'), g = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#f5b301', '#e8716a', '#4f7d3a', '#6aa8f0', '#f7a1c4', '#ffffff'];
  const bits = Array.from({ length: n }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.4, vy: 2 + Math.random() * 3, r: Math.random() * 6, s: 5 + Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)] }));
  let f = 0;
  (function step() {
    g.clearRect(0, 0, c.width, c.height);
    for (const b of bits) { b.x += Math.sin((f + b.r * 20) * 0.03); b.y += b.vy; b.r += 0.05; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.col; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore(); }
    if (++f < 300) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  })();
}

// ------------------------------------------------------------ boot
(async function boot() {
  try {
    await world.build((p, label) => { $('loadBar').style.width = `${Math.round(p * 100)}%`; $('loadText').textContent = label; });
  } catch (e) {
    console.error(e);
    $('loadText').textContent = 'Sorry — this computer could not start the 3D park (WebGL is needed).';
    return;
  }
  for (const s of scrolls) if (s) world.scene.add(s);
  world.scene.add(chest);
  signs = Object.values(STATIONS).map(st => {
    const s = makeStationSign(st);
    const f = st.face.clone().setY(0).normalize();
    const side = V(f.z, 0, -f.x);   // stand the post just to one side of the spot
    const x = st.pos.x + side.x * 1.3, z = st.pos.z + side.z * 1.3;
    s.position.set(x, heightAt(x, z), z);
    s.rotation.y = Math.atan2(f.x, f.z);
    // the glowing ring marks the spot itself
    s.userData.ring.position.set(-side.x * 1.3, 0.04, -side.z * 1.3).applyAxisAngle(V(0, 1, 0), -s.rotation.y);
    world.scene.add(s);
    return s;
  });
  drawMapBase();
  P.y = heightAt(P.pos.x, P.pos.z);
  world.setMode({
    type: 'free', sceneT, sceneD,
    pose: (cam, dt) => (camOverride ? camOverride(cam, dt) : firstPersonPose(cam)),
  });
  world.fade = 0;
  if (new URLSearchParams(location.search).has('test')) world.skipRender = true;
  G.phase = 'start';
  show('start');
  updateQuest();
  tick();
})();
window.__explore = { G, P, STATIONS, CLUES, SEAL, scrolls, chest, startGame, sealedClue, currentInteract, findClue: i => findClue(i), get MG() { return MG; } };

$('startBtn').addEventListener('click', () => {
  audio.start();
  G.startTime = performance.now();
  G.clue = 1;               // clue 1 is handed to you at the gate; you are now looking for clue 2
  G.clueShown = 0;
  G.phase = 'play';
  updateQuest();
  modal({
    icon: '📜', scroll: true, say: true, title: 'Clue 1 of 6',
    text: `Welcome, explorer! The Park Keeper has hidden a treasure in Willow Park.\nEvery other clue is sealed — win the game beside it to break the seal.\n\n${CLUES[0].text}`,
    buttons: [['🔊 Read it to me', () => speak(CLUES[0].text)], ['Let’s go! ▶', closeModal, true]],
  });
});
