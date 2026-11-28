/*
 * Willow Park — single-player story walk.
 * The flythrough is narrated with the browser's text-to-speech; captions highlight each
 * word as it is read (English and/or Simplified Chinese subtitles). After each place the
 * student answers listening and observation questions.
 */
import { ParkWorld } from './world/world.js';
import { ParkAudio } from './audio.js';
import { STORY, zh } from './story.js';

const $ = id => document.getElementById(id);
const INTRO_MS = 6500;           // float from one place to the next
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
}
let toastTimer;
function toast(msg, ms = 2500) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ------------------------------------------------------------ subtitles
const SUBS = ['en', 'zh', 'both', 'off'];
const SUBS_LABEL = { en: 'EN', zh: '中文', both: 'EN+中', off: 'Subs off' };
let subs = store.get('park-subs') || 'both';
function setSubs(m) {
  subs = m;
  store.set('park-subs', m);
  document.body.classList.remove(...SUBS.map(s => 'subs-' + s));
  document.body.classList.add('subs-' + m);
  for (const b of document.querySelectorAll('#subsSeg button')) b.classList.toggle('on', b.dataset.subs === m);
  $('subsBtn').textContent = SUBS_LABEL[m];
}
for (const b of document.querySelectorAll('#subsSeg button')) b.addEventListener('click', () => setSubs(b.dataset.subs));
$('subsBtn').addEventListener('click', () => setSubs(SUBS[(SUBS.indexOf(subs) + 1) % SUBS.length]));
setSubs(subs);

// ------------------------------------------------------------ text-to-speech
const synth = window.speechSynthesis;
const tts = {
  ok: !!synth && typeof window.SpeechSynthesisUtterance === 'function',
  voice: null,
  rate: parseFloat(store.get('park-rate') || '0.85'),
  token: 0,
  voices() { return this.ok ? synth.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang)) : []; },
  pickDefault() {
    const vs = this.voices();
    const saved = store.get('park-voice');
    const score = v => (v.name === saved ? 100 : 0) + (/en-GB/i.test(v.lang) ? 8 : /en-AU/i.test(v.lang) ? 7 : /en-US/i.test(v.lang) ? 5 : 1)
      + (v.localService ? 3 : 0) + (/natural|neural|google|samantha|libby|sonia|serena|karen/i.test(v.name) ? 2 : 0);
    this.voice = vs.sort((a, b) => score(b) - score(a))[0] || null;
  },
  cancel() { this.token++; if (this.ok) synth.cancel(); },
  /**
   * Speak text; onWord(charIndex) as words are read; resolves when finished (or cancelled).
   * Falls back to a timer (and estimated word timing) if speech isn't available.
   */
  speak(text, onWord = () => {}) {
    this.cancel();
    const my = this.token;
    const est = (text.split(/\s+/).length * 0.42 + 0.4) / this.rate * 1000;
    return new Promise(resolve => {
      let done = false, gotBoundary = false;
      const finish = () => { if (!done) { done = true; clearInterval(timer); resolve(my === this.token); } };
      // estimated word timing — used until (or unless) the voice reports real word boundaries
      const starts = []; text.replace(/\S+/g, (m, i) => { starts.push(i); return m; });
      const t0 = performance.now();
      const timer = setInterval(() => {
        if (my !== this.token) return finish();
        if (!gotBoundary) {
          const k = Math.min(starts.length - 1, Math.floor(((performance.now() - t0) / est) * starts.length));
          onWord(starts[k]);
        }
        if (!this.ok && performance.now() - t0 > est) finish();
      }, 90);
      if (!this.ok) return;
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) { u.voice = this.voice; u.lang = this.voice.lang; } else u.lang = 'en-GB';
      u.rate = this.rate;
      u.pitch = 1.05;
      u.onboundary = e => { if (e.name === 'word' || e.charIndex > 0) { gotBoundary = true; onWord(e.charIndex); } };
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
      // safety: never hang if a voice fails to fire onend
      setTimeout(finish, est * 2.2 + 3000);
    });
  },
};
function fillVoices() {
  const vs = tts.voices();
  const sel = $('voiceSel');
  if (!tts.ok || !vs.length) {
    sel.innerHTML = '<option>(no voice found — captions only)</option>';
    sel.disabled = true;
    $('ttsWarn').textContent = tts.ok ? 'No English voice is installed on this device, so the story will show captions without reading aloud.' : 'This browser cannot read aloud, so the story will show captions only.';
    return;
  }
  tts.pickDefault();
  sel.disabled = false;
  sel.innerHTML = vs.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
  sel.value = tts.voice?.name || '';
  $('ttsWarn').textContent = '';
}
if (tts.ok) synth.onvoiceschanged = fillVoices;
fillVoices();
setTimeout(fillVoices, 800);
$('voiceSel').addEventListener('change', e => {
  tts.voice = tts.voices().find(v => v.name === e.target.value) || tts.voice;
  store.set('park-voice', e.target.value);
});
$('rateIn').value = tts.rate;
$('rateOut').textContent = tts.rate.toFixed(2) + '×';
$('rateIn').addEventListener('input', e => {
  tts.rate = parseFloat(e.target.value);
  $('rateOut').textContent = tts.rate.toFixed(2) + '×';
  store.set('park-rate', tts.rate);
});
$('testVoice').addEventListener('click', () => tts.speak('Hello! Welcome to Willow Park.'));

// ------------------------------------------------------------ world + music
const audio = new ParkAudio();
const world = new ParkWorld($('world'));
window.__world = world;
window.__story = { get S() { return S; } }; // for automated tests
let musicOn = store.get('park-music') !== 'off';
audio.setEnabled(musicOn);
$('musicBtn').textContent = musicOn ? '🎵' : '🔇';
$('musicBtn').addEventListener('click', () => {
  musicOn = !musicOn;
  audio.setEnabled(musicOn);
  store.set('park-music', musicOn ? 'on' : 'off');
  $('musicBtn').textContent = musicOn ? '🎵' : '🔇';
});

// ------------------------------------------------------------ story state
const S = {
  phase: 'title',     // title | story | quiz | end
  place: 0,
  clock: 0,           // ms into the current place (incl. intro float)
  paused: false,
  next: 0,            // next narration line to read
  speaking: false,
  lastEnd: 0,
  doneAt: 0,
  replay: false,      // "watch again" from the quiz
  q: 0,
  tries: 0,
  scores: STORY.map(() => []),   // per place: true/false (right first time)
};
const sceneMode = () => ({
  type: 'scene', index: S.place, getElapsed: () => S.clock,
  introMs: INTRO_MS, durationMs: INTRO_MS + STORY[S.place].seconds * 1000,
});

function renderCaption(text, charIndex = -1) {
  const cap = $('caption');
  if (!text) { cap.classList.add('empty'); return; }
  cap.classList.remove('empty');
  const html = [];
  let i = 0;
  text.replace(/\S+/g, (w, at) => {
    html.push(text.slice(i, at).replace(/</g, '&lt;'));
    const cls = charIndex < 0 ? '' : at + w.length <= charIndex ? ' said' : at <= charIndex ? ' now' : '';
    html.push(`<span class="w${cls}">${w.replace(/</g, '&lt;')}</span>`);
    i = at + w.length;
    return w;
  });
  $('capEn').innerHTML = html.join('');
  $('capZh').textContent = zh(text);
}

async function say(text) {
  S.speaking = true;
  audio.setDuck(0.45);
  renderCaption(text, 0);
  const finished = await tts.speak(text, ci => renderCaption(text, ci));
  if (finished) renderCaption(text, text.length + 1);
  audio.setDuck(1);
  S.speaking = false;
  S.lastEnd = performance.now();
  return finished;
}

function startPlace(i, { replay = false } = {}) {
  S.phase = 'story';
  S.place = i;
  S.next = 0;
  S.doneAt = 0;
  S.paused = false;
  S.replay = replay;
  S.clock = replay ? INTRO_MS : 0;
  tts.cancel();
  renderCaption('');
  const def = STORY[i];
  $('sceneNum').textContent = i + 1;
  $('sceneTitle').textContent = def.title;
  $('sceneTitleZh').textContent = zh(def.title);
  $('introEyebrow').textContent = `Place ${i + 1} of ${STORY.length} · 第${i + 1}站`;
  $('introTitle').textContent = def.title;
  $('introZh').textContent = zh(def.title);
  $('pauseBtn').textContent = '⏸';
  if (replay) world.flash(1);
  world.setMode(sceneMode());
  show('hud');
  if (!replay) setTimeout(() => { if (S.phase === 'story' && S.place === i) say(def.title); }, 1200);
}

// main loop
let last = performance.now();
function tick() {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  audio.setMix(world.audioMix);
  audio.update(dt);
  if (S.phase === 'story') storyTick(dt, now);
  requestAnimationFrame(tick);
}
function storyTick(dt, now) {
  if (S.paused) return;
  const def = STORY[S.place];
  S.clock += dt * 1000;
  const inIntro = S.clock < INTRO_MS;
  $('introCard').classList.toggle('show', inIntro && S.clock > 300);
  if (inIntro) return;
  const t = (S.clock - INTRO_MS) / (def.seconds * 1000);
  // read the next line once the flythrough reaches its moment (and the last one has finished)
  if (!S.speaking && S.next < def.lines.length && t >= def.lines[S.next].at && now - S.lastEnd > 450) {
    say(def.lines[S.next++].text);
  }
  // place finished: everything read and the camera has arrived
  if (t >= 1 && !S.speaking && S.next >= def.lines.length) {
    if (!S.doneAt) S.doneAt = now;
    if (now - S.doneAt > 1800) openQuiz(S.replay);
  }
}

$('pauseBtn').addEventListener('click', () => {
  if (S.phase !== 'story') return;
  S.paused = !S.paused;
  $('pauseBtn').textContent = S.paused ? '▶' : '⏸';
  if (S.paused) {
    tts.cancel();
    if (S.speaking && S.next > 0) S.next--;   // read that sentence again on resume
    S.speaking = false;
    audio.setDuck(1);
  }
  toast(S.paused ? '⏸ Paused · 暂停' : '▶ Playing · 继续');
});
$('againBtn').addEventListener('click', () => {
  if (S.phase !== 'story' || S.next === 0) return;
  tts.cancel();
  S.speaking = false;
  say(STORY[S.place].lines[S.next - 1].text);
});

// ------------------------------------------------------------ quiz
function openQuiz(resume = false) {
  S.phase = 'quiz';
  if (!resume) { S.q = 0; S.tries = 0; }
  renderCaption('');
  show('quiz');
  drawQuestion();
}
function qOf() { return STORY[S.place].questions[S.q]; }
function drawQuestion() {
  const def = STORY[S.place];
  const q = qOf();
  const look = q.type === 'look';
  $('qBadge').textContent = look ? '👀 Look closely · 仔细看' : '👂 Listen · 听一听';
  $('qBadge').classList.toggle('look', look);
  $('qCount').textContent = `${def.title} · Question ${S.q + 1} of ${def.questions.length}`;
  $('qText').textContent = q.q;
  $('qZh').textContent = zh(q.q);
  $('qFeedback').textContent = '';
  $('qFeedback').className = 'q-feedback';
  $('qNext').disabled = S.scores[S.place][S.q] === undefined;
  const wrap = $('qOpts');
  wrap.innerHTML = '';
  q.options.forEach(([em, label], i) => {
    const b = document.createElement('button');
    b.className = 'opt';
    // answers always show the English word (it's an English lesson); Chinese underneath when subtitles include it
    b.innerHTML = `<span class="em">${em}</span><span>${label}</span><span class="zh zh-only">${zh(label)}</span>`;
    b.addEventListener('click', () => answer(i, b));
    wrap.appendChild(b);
  });
  if (S.scores[S.place][S.q] !== undefined) markSolved();
  drawStars();
  readQuestion();
}
function readQuestion() {
  const q = qOf();
  const opts = q.options.map(o => o[1]).join('? ') + '?';
  tts.speak(`${q.q} ${opts}`);
}
function answer(i, btn) {
  const q = qOf();
  if (S.scores[S.place][S.q] !== undefined && $('qNext').disabled === false) return;
  S.tries++;
  if (i === q.answer) {
    if (S.scores[S.place][S.q] === undefined) S.scores[S.place][S.q] = S.tries === 1;
    markSolved();
    const praise = S.tries === 1 ? ['Well done!', '做得好！'] : ['Yes, that’s right!', '对了！'];
    $('qFeedback').className = 'q-feedback good';
    $('qFeedback').innerHTML = `⭐ ${praise[0]} <span class="zh zh-only">${praise[1]}</span>`;
    tts.speak(praise[0]);
    drawStars();
  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    $('qFeedback').className = 'q-feedback hint';
    $('qFeedback').innerHTML = `💡 Try again! ${q.hint} <span class="zh zh-only">再试一次！${zh(q.hint)}</span>`;
    tts.speak(`Try again! ${q.hint}`);
  }
}
function markSolved() {
  const q = qOf();
  [...$('qOpts').children].forEach((b, i) => { b.disabled = true; if (i === q.answer) b.classList.add('right'); });
  $('qNext').disabled = false;
}
function drawStars() {
  const r = S.scores[S.place];
  $('qStars').textContent = STORY[S.place].questions.map((_, i) => (r[i] === true ? '⭐' : r[i] === false ? '✩' : '·')).join(' ');
}
$('qSpeak').addEventListener('click', readQuestion);
$('qWatch').addEventListener('click', () => { tts.cancel(); startPlace(S.place, { replay: true }); });
$('qNext').addEventListener('click', () => {
  tts.cancel();
  S.tries = 0;
  if (S.q < STORY[S.place].questions.length - 1) { S.q++; drawQuestion(); return; }
  if (S.place < STORY.length - 1) startPlace(S.place + 1);
  else finish();
});

// ------------------------------------------------------------ the end
function finish() {
  S.phase = 'end';
  world.setMode({ type: 'idle' });
  show('end');
  const total = S.scores.flat().filter(Boolean).length;
  const max = STORY.reduce((n, s) => n + s.questions.length, 0);
  $('endScore').textContent = `⭐ ${total} / ${max}`;
  $('endPlaces').innerHTML = STORY.map((s, i) => {
    const r = S.scores[i];
    const got = r.filter(Boolean).length;
    return `<div class="end-place"><span>${i + 1}. ${s.title}<small>${zh(s.title)} · 👂 listening & 👀 looking</small></span>
      <span class="st">${s.questions.map((_, k) => (r[k] ? '⭐' : '✩')).join('')} ${got}/${s.questions.length}</span></div>`;
  }).join('');
  tts.speak(total >= max * 0.8 ? 'Fantastic! You are a super listener and a super looker!' : 'Well done! You finished the story walk!');
  confetti();
}
$('replayBtn').addEventListener('click', () => { S.scores = STORY.map(() => []); startPlace(0); });
$('printBtn').addEventListener('click', () => window.print());
function confetti() {
  const c = $('confetti');
  const g = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#f5b301', '#e8716a', '#4f7d3a', '#6aa8f0', '#f7a1c4', '#ffffff'];
  const bits = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vy: 2 + Math.random() * 3, r: Math.random() * 6, s: 5 + Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)] }));
  let f = 0;
  (function step() {
    g.clearRect(0, 0, c.width, c.height);
    for (const b of bits) {
      b.x += Math.sin((f + b.r * 20) * 0.03); b.y += b.vy; b.r += 0.05;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.col;
      g.beginPath(); g.ellipse(0, 0, b.s * 0.5, b.s, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    if (++f < 400) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  })();
}

// ------------------------------------------------------------ look around (drag)
const canvas = $('world');
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  world.addLook(e.clientX - drag.x, e.clientY - drag.y);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
window.addEventListener('keydown', e => {
  if (e.code === 'Space' && S.phase === 'story') { e.preventDefault(); $('pauseBtn').click(); }
});
setTimeout(() => $('controlsHint').classList.add('fade'), 20000);

// ------------------------------------------------------------ boot
(async function boot() {
  try {
    await world.build((p, label) => {
      $('loadBar').style.width = `${Math.round(p * 100)}%`;
      $('loadText').textContent = label;
    });
  } catch (e) {
    console.error(e);
    $('loadText').textContent = 'Sorry — this computer could not start the 3D park (WebGL is needed).';
    return;
  }
  world.fadeTarget = 0;
  show('title');
  if (new URLSearchParams(location.search).has('test')) world.skipRender = true;
  tick();
})();
$('startBtn').addEventListener('click', () => {
  audio.start();
  if (tts.ok) synth.cancel();
  S.scores = STORY.map(() => []);
  startPlace(0);
});
