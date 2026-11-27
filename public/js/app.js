import { ParkWorld } from './world/world.js';
import { ParkAudio } from './audio.js';
import { SCENES } from './world/paths.js';

// ------------------------------------------------------------ data
const ANIMALS = [
  { id: 'bunny', name: 'Bunny', emoji: '🐰' },
  { id: 'fox', name: 'Fox', emoji: '🦊' },
  { id: 'panda', name: 'Panda', emoji: '🐼' },
  { id: 'koala', name: 'Koala', emoji: '🐨' },
  { id: 'penguin', name: 'Penguin', emoji: '🐧' },
  { id: 'owl', name: 'Owl', emoji: '🦉' },
  { id: 'hedgehog', name: 'Hedgehog', emoji: '🦔' },
  { id: 'otter', name: 'Otter', emoji: '🦦' },
  { id: 'kitten', name: 'Kitten', emoji: '🐱' },
  { id: 'puppy', name: 'Puppy', emoji: '🐶' },
  { id: 'duckling', name: 'Duckling', emoji: '🐥' },
  { id: 'hamster', name: 'Hamster', emoji: '🐹' },
];
const animal = id => ANIMALS.find(a => a.id === id) || { name: '?', emoji: '❔' };

const PROMPTS = [
  {
    chips: [
      ['👀', 'See', 'What colours does the low golden sun paint on the stone, the blossom and the water?'],
      ['👂', 'Hear', 'Listen: the splash of the fountain, birdsong, the rustle of a paper bag of crumbs…'],
      ['👃', 'Smell', 'Blossom, damp stone, warm grass — what scents drift on the evening air?'],
      ['✋', 'Touch', 'Imagine the cool spray on your face and the sun-warmed stone under your hand.'],
      ['💭', 'Feelings', 'How do the old couple on the bench feel? What clues tell you?'],
      ['✨', 'Simile', 'Try a simile: “The water tumbled like…”'],
    ],
    words: ['shimmering', 'cascading', 'glinting', 'amber', 'weathered', 'dappled', 'trickling', 'fluttering', 'blossom-scented', 'tranquil', 'sun-warmed', 'gilded'],
  },
  {
    chips: [
      ['👀', 'See', 'Notice the twisted bark, the shafts of light, and the leaves glowing as you rise.'],
      ['👂', 'Hear', 'Hear the chicks begging, leaves whispering, a squirrel scrabbling on bark.'],
      ['✋', 'Touch', 'How would the gnarled bark feel? Rough, ridged, mossy, cool?'],
      ['💭', 'Feelings', 'What does it feel like to float upward through the branches?'],
      ['🧓', 'Personify', 'What has the ancient oak seen in its long life? Give it a personality.'],
      ['🔍', 'Details', 'Find small surprises: a stuck kite, a carved heart, a bird box…'],
    ],
    words: ['gnarled', 'towering', 'ancient', 'sprawling', 'rustling', 'ravenous', 'scurrying', 'tangled', 'knotted', 'sun-dappled', 'majestic', 'fluttering'],
  },
  {
    chips: [
      ['👀', 'See', 'How does the water move? Look at the fish, the light on the ripples, the boy’s net.'],
      ['👂', 'Hear', 'What does the stream sound like? Try onomatopoeia: babble, gurgle, splosh!'],
      ['✋', 'Touch', 'Imagine dipping your fingers in: icy? smooth pebbles? slippery weed?'],
      ['💭', 'Feelings', 'How does the boy feel when his net comes up empty?'],
      ['⚡', 'Verbs', 'Use powerful verbs: darted, skimmed, flitted, plunged, wriggled…'],
      ['✨', 'Imagery', 'Describe the dragonflies or kingfisher as jewels or flashes of light.'],
    ],
    words: ['babbling', 'glistening', 'darting', 'skimming', 'sparkling', 'murky', 'crystal-clear', 'flitting', 'gurgling', 'swirling', 'mossy', 'iridescent'],
  },
  {
    chips: [
      ['🌬️', 'Wind', 'How do the flowers and grasses move when the wind sweeps through?'],
      ['👀', 'Colour', 'Which colours stand out? Poppies, bluebells, buttercups, daisies…'],
      ['🦊', 'Tension', 'Build suspense: describe the fox’s slow, careful stalk.'],
      ['🐇', 'Action', 'Show the rabbit’s escape with short, quick sentences.'],
      ['💭', 'Feelings', 'How do the couple on the picnic blanket react?'],
      ['✨', 'Metaphor', 'Try a metaphor: “The meadow was a…”'],
    ],
    words: ['swaying', 'rippling', 'crimson', 'stealthy', 'crouching', 'pounced', 'bolted', 'zigzagging', 'whispering', 'golden', 'bobbing', 'scattered'],
  },
  {
    chips: [
      ['👀', 'See', 'Look at the ducklings in a line, the lily pads and the rings spreading across the water.'],
      ['👂', 'Hear', 'What sounds does the skipping stone make? Plip… plip… plop!'],
      ['✋', 'Touch', 'How does the air feel as the sun sinks lower and the shadows stretch?'],
      ['💭', 'Feelings', 'How does the boy feel heading home? How do YOU feel leaving the park?'],
      ['🌅', 'Ending', 'Finish with a strong final image as the gate closes behind him.'],
      ['✨', 'Personify', 'Try personification: the pond “swallowed” the stone…'],
    ],
    words: ['rippling', 'glassy', 'bobbing', 'paddling', 'skimming', 'widening', 'glowing', 'lengthening', 'drowsy', 'homeward', 'creaking', 'farewell'],
  },
];

// ------------------------------------------------------------ helpers
const $ = id => document.getElementById(id);
const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const words = s => (s.trim().match(/\S+/g) || []).length;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
let toastTimer;
function toast(msg, ms = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
  document.body.classList.toggle('in-hud', id === 'hud' || id === 'review');
}
function setRole(r) {
  role = r;
  document.body.classList.toggle('role-host', r === 'host');
  document.body.classList.toggle('role-player', r === 'player');
}

// ------------------------------------------------------------ state
let role = null;           // 'host' | 'player'
let code = null;
let room = null;           // last server view
let receivedAt = 0;
let lastPhaseKey = '';
let writingScene = -1;
let selectedAnimal = null;
let reviewIdx = 0;
let reviewScene = -1;
let resultsShown = false;
const params = new URLSearchParams(location.search);
const debug = params.has('debug');

const audio = new ParkAudio();
const world = new ParkWorld($('world'), { sound: (n, o) => audio.play(n, o) });
window.__world = world;
if (params.has('test')) world.skipRender = true;
const socket = window.io ? window.io({ transports: ['websocket', 'polling'] }) : null;

const elapsedNow = () => (!room ? 0 : room.paused ? room.elapsed : room.elapsed + (performance.now() - receivedAt));

// ------------------------------------------------------------ boot
(async function boot() {
  try {
    await world.build((p, label) => {
      $('loadBar').style.width = `${Math.round(p * 100)}%`;
      $('loadText').textContent = label;
    });
  } catch (e) {
    console.error(e);
    $('loadText').textContent = 'Sorry — your browser could not start the 3D park (WebGL is needed).';
    return;
  }
  world.fadeTarget = 0;
  if (debug) {
    show(null);
    document.querySelector('.corner-tools').style.display = 'none';
    const s = parseInt(params.get('scene') || '0', 10);
    if (params.has('t')) world.setMode({ type: 'fixed', index: s, t: parseFloat(params.get('t')), D: parseFloat(params.get('D') || '120') });
    world.fade = 0;
    if (params.has('q')) { world.quality = +params.get('q'); world.applyQuality(); }
    return;
  }
  route();
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    uiTick();
    audio.setMix(world.audioMix);
    audio.update(dt);
    requestAnimationFrame(tick);
  };
  tick();
})();

function route() {
  const m = location.pathname.match(/^\/(r|host)\/([A-Za-z0-9]{4,6})/);
  if (!m) { show('home'); return; }
  code = m[2].toUpperCase();
  if (m[1] === 'host') {
    const token = store.get('park-host-' + code);
    if (!token) { toast('That host link only works on the computer that created it.'); history.replaceState(null, '', '/r/' + code); return route(); }
    setRole('host');
    socket.emit('host:resume', { code, hostToken: token }, res => {
      if (res?.error) { toast(res.error); show('home'); history.replaceState(null, '', '/'); }
    });
    return;
  }
  hello();
}

function hello() {
  socket.emit('player:hello', { code, token: store.get('park-player-' + code) }, res => {
    if (res?.error) { toast(res.error, 5000); show('home'); history.replaceState(null, '', '/'); return; }
    if (res.rejoined) { setRole('player'); return; }
    if (res.phase === 'results') { toast('This game has already finished.'); show('home'); return; }
    showPicker(res.takenAnimals || []);
  });
}

if (socket) {
  let first = true;
  socket.on('connect', () => {
    if (first) { first = false; return; }
    // reconnect: re-identify
    if (role === 'host') socket.emit('host:resume', { code, hostToken: store.get('park-host-' + code) });
    else if (role === 'player') { draftsSynced = false; socket.emit('player:hello', { code, token: store.get('park-player-' + code) }); }
  });
  socket.on('disconnect', () => toast('Connection lost — reconnecting…', 4000));
  socket.on('state', s => {
    room = s;
    receivedAt = performance.now();
    render();
  });
  socket.on('taken', list => { if (!role) updateAnimalGrid(list); });
  socket.on('kicked', () => {
    store.set('park-player-' + code, '');
    setRole(null);
    toast('The host removed you from the room.');
    show('home');
    history.replaceState(null, '', '/');
  });
}

// ------------------------------------------------------------ home
const secOut = () => { $('sceneSecondsOut').textContent = fmt(+$('sceneSeconds').value); };
$('sceneSeconds').addEventListener('input', secOut);
secOut();
$('createBtn').addEventListener('click', () => {
  audio.start();
  $('createBtn').disabled = true;
  socket.emit('host:create', { sceneSeconds: +$('sceneSeconds').value, voteSeconds: +$('voteSeconds').value }, res => {
    $('createBtn').disabled = false;
    if (!res?.code) return toast('Could not create a room.');
    code = res.code;
    store.set('park-host-' + code, res.hostToken);
    history.replaceState(null, '', '/host/' + code);
    setRole('host');
  });
});
const joinByCode = () => {
  const c = $('joinCode').value.trim().toUpperCase();
  if (c.length < 4) return toast('Type the 5-letter room code.');
  audio.start();
  history.replaceState(null, '', '/r/' + c);
  code = c;
  hello();
};
$('joinCodeBtn').addEventListener('click', joinByCode);
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinByCode(); });

// ------------------------------------------------------------ animal picker
function showPicker(taken) {
  show('pick');
  const grid = $('animalGrid');
  grid.innerHTML = '';
  for (const a of ANIMALS) {
    const b = document.createElement('button');
    b.className = 'animal';
    b.dataset.id = a.id;
    b.innerHTML = `<span class="em">${a.emoji}</span><span>${a.name}</span>`;
    b.addEventListener('click', () => {
      selectedAnimal = a.id;
      for (const x of grid.children) x.classList.toggle('sel', x === b);
      validatePick();
    });
    grid.appendChild(b);
  }
  updateAnimalGrid(taken);
  setTimeout(() => $('playerName').focus(), 200);
}
function updateAnimalGrid(taken) {
  for (const b of $('animalGrid').children) {
    const t = taken.includes(b.dataset.id);
    b.disabled = t;
    if (t && selectedAnimal === b.dataset.id) { selectedAnimal = null; b.classList.remove('sel'); }
  }
  validatePick();
}
function validatePick() {
  $('joinBtn').disabled = !($('playerName').value.trim() && selectedAnimal);
}
$('playerName').addEventListener('input', validatePick);
$('playerName').addEventListener('keydown', e => { if (e.key === 'Enter' && !$('joinBtn').disabled) $('joinBtn').click(); });
$('joinBtn').addEventListener('click', () => {
  audio.start();
  $('pickError').textContent = '';
  $('joinBtn').disabled = true;
  socket.emit('player:join', { code, name: $('playerName').value, animal: selectedAnimal }, res => {
    if (res?.error) { $('pickError').textContent = res.error; validatePick(); return; }
    store.set('park-player-' + code, res.token);
    setRole('player');
    audio.play('chime');
  });
});

// ------------------------------------------------------------ render from server state
let draftsSynced = false;
/** After (re)joining, push any local drafts the server is missing (e.g. typed just before a refresh). */
function syncDrafts() {
  if (draftsSynced || role !== 'player' || !room?.you || !['scene', 'collecting'].includes(room.phase)) return;
  draftsSynced = true;
  const last = room.phase === 'collecting' ? SCENES.length - 1 : room.sceneIndex;
  for (let s = 0; s <= last; s++) {
    const local = store.get(`park-draft-${code}-${s}`) || '';
    if (local.trim() && local.length > (room.you.texts[s] || '').length) {
      socket.emit('player:text', { sceneIndex: s, text: local });
    }
  }
}

function render() {
  if (!room) return;
  syncDrafts();
  const phaseKey = `${room.phase}:${room.sceneIndex}`;
  const changed = phaseKey !== lastPhaseKey;
  lastPhaseKey = phaseKey;

  if (room.phase === 'lobby') {
    if (changed) { world.setMode({ type: 'idle' }); resultsShown = false; }
    renderLobby();
    show('lobby');
  } else if (room.phase === 'scene') {
    show('hud');
    world.setMode({
      type: 'scene', index: room.sceneIndex, getElapsed: elapsedNow,
      introMs: room.introMs, durationMs: room.duration,
    });
    if (changed) onSceneStart();
    renderHostPanel();
    $('pausedBadge').classList.toggle('show', room.paused);
    $('pauseBtn').textContent = room.paused ? '▶ Resume' : '⏸ Pause';
  } else if (room.phase === 'collecting') {
    flushText();
    show('collecting');
  } else if (room.phase === 'review') {
    show('review');
    world.setMode({ type: 'review', index: room.sceneIndex, loopSeconds: 75 });
    renderReview(changed);
    $('revPause').textContent = room.paused ? '▶' : '⏸';
  } else if (room.phase === 'results') {
    if (changed) world.setMode({ type: 'idle' });
    show('results');
    if (!resultsShown) { resultsShown = true; renderResults(); }
  }
}

// ---------------- lobby
const SCENE_SECONDS_OPTIONS = [30, 60, 90, 120, 150, 180, 240, 300, 420, 600];
$('lobbySceneSeconds').innerHTML = SCENE_SECONDS_OPTIONS.map(s => `<option value="${s}">${fmt(s)}</option>`).join('');
function renderLobby() {
  const link = `${location.origin}/r/${room.code}`;
  $('shareLink').value = link;
  $('roomCode').textContent = room.code;
  const sel = $('lobbySceneSeconds');
  if (![...sel.options].some(o => +o.value === room.settings.sceneSeconds)) {
    sel.insertAdjacentHTML('beforeend', `<option value="${room.settings.sceneSeconds}">${fmt(room.settings.sceneSeconds)}</option>`);
  }
  sel.value = room.settings.sceneSeconds;
  $('lobbyVoteSeconds').value = room.settings.voteSeconds;
  $('playerCount').textContent = room.players.length;
  const wrap = $('lobbyPlayers');
  const html = room.players.map(p => {
    const a = animal(p.animal);
    const me = room.you?.id === p.id ? ' me' : '';
    return `<div class="lp${me}${p.connected ? '' : ' off'}" title="${a.name}">${a.emoji}${room.isHost ? `<button class="kick" data-id="${p.id}" title="Remove">✕</button>` : ''}</div>`;
  }).join('') || '<p class="muted">Waiting for explorers to arrive…</p>';
  if (wrap.dataset.html !== html) { wrap.innerHTML = html; wrap.dataset.html = html; }
  $('startBtn').disabled = room.players.length === 0;
  if (room.you) {
    const a = animal(room.you.animal);
    $('meEmoji').textContent = a.emoji;
    $('meAnimal').textContent = a.name;
    $('meMini').textContent = a.emoji;
  }
}
$('lobbyPlayers').addEventListener('click', e => {
  const id = e.target?.dataset?.id;
  if (id) socket.emit('host:kick', id);
});
$('copyLink').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('shareLink').value); toast('Link copied — paste it to your class!'); }
  catch { $('shareLink').select(); document.execCommand('copy'); toast('Link copied'); }
});
$('lobbySceneSeconds').addEventListener('change', e => socket.emit('host:settings', { sceneSeconds: +e.target.value }));
$('lobbyVoteSeconds').addEventListener('change', e => socket.emit('host:settings', { voteSeconds: +e.target.value }));
$('startBtn').addEventListener('click', () => {
  audio.start();
  socket.emit('host:start', null, res => { if (res?.error) toast(res.error); });
});

// ---------------- scenes & writing
function onSceneStart() {
  const s = room.sceneIndex;
  const def = SCENES[s];
  $('sceneNum').textContent = s + 1;
  $('sceneTitle').textContent = def.title;
  $('introEyebrow').textContent = `Place ${s + 1} of ${SCENES.length}`;
  $('introTitle').textContent = def.title;
  $('introSub').textContent = def.subtitle;
  if (role !== 'player') return;
  // save whatever was written for the previous place
  flushText();
  writingScene = s;
  const fromServer = room.you?.texts?.[s] || '';
  const local = store.get(`park-draft-${code}-${s}`) || '';
  $('text').value = fromServer.length >= local.length ? fromServer : local;
  if (local.length > fromServer.length) sendText();
  updateWordCount();
  buildPrompts(s);
  $('writer').classList.remove('hidden');
  $('expandBtn').classList.remove('show');
}

function buildPrompts(s) {
  const p = PROMPTS[s];
  const wrap = $('prompts');
  wrap.innerHTML = '';
  $('promptText').classList.remove('show');
  for (const [icon, label, text] of p.chips) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = `${icon} ${label}`;
    b.addEventListener('click', () => {
      const on = !b.classList.contains('on');
      for (const c of wrap.children) c.classList.remove('on');
      b.classList.toggle('on', on);
      $('promptText').textContent = text;
      $('promptText').classList.toggle('show', on);
    });
    wrap.appendChild(b);
  }
  const bank = $('wordBank');
  bank.innerHTML = '';
  bank.classList.remove('show');
  for (const w of p.words) {
    const b = document.createElement('button');
    b.textContent = w;
    b.addEventListener('click', () => insertWord(w));
    bank.appendChild(b);
  }
}
function insertWord(w) {
  const ta = $('text');
  const st = ta.selectionStart ?? ta.value.length, en = ta.selectionEnd ?? st;
  const before = ta.value.slice(0, st), after = ta.value.slice(en);
  const pre = before && !/\s$/.test(before) ? ' ' : '';
  const post = after && !/^\s/.test(after) ? ' ' : '';
  ta.value = before + pre + w + post + after;
  const pos = (before + pre + w + post).length;
  ta.focus();
  ta.setSelectionRange(pos, pos);
  onTextInput();
}
$('wordsBtn').addEventListener('click', () => $('wordBank').classList.toggle('show'));
$('collapseBtn').addEventListener('click', () => { $('writer').classList.add('hidden'); $('expandBtn').classList.add('show'); });
$('expandBtn').addEventListener('click', () => { $('writer').classList.remove('hidden'); $('expandBtn').classList.remove('show'); $('text').focus(); });

let sendTimer = null;
function updateWordCount() {
  const n = words($('text').value);
  $('wordCount').textContent = `${n} word${n === 1 ? '' : 's'}`;
}
function onTextInput() {
  updateWordCount();
  store.set(`park-draft-${code}-${writingScene}`, $('text').value);
  $('saveState').textContent = 'Saving…';
  clearTimeout(sendTimer);
  sendTimer = setTimeout(sendText, 700);
}
function sendText() {
  if (role !== 'player' || writingScene < 0) return;
  socket.emit('player:text', { sceneIndex: writingScene, text: $('text').value });
  $('saveState').textContent = 'Saved ✓';
}
function flushText() {
  if (sendTimer) { clearTimeout(sendTimer); sendTimer = null; }
  if (role === 'player' && writingScene >= 0) sendText();
}
$('text').addEventListener('input', onTextInput);
$('text').addEventListener('blur', flushText);
window.addEventListener('pagehide', flushText);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushText(); });

function renderHostPanel() {
  if (role !== 'host') return;
  $('hpCode').textContent = room.code;
  const s = room.sceneIndex;
  const html = room.players.map(p => {
    const a = animal(p.animal);
    const w = p.words[s] || 0;
    return `<div class="hpp${p.connected ? '' : ' off'}" title="${a.name}"><span class="em">${a.emoji}</span>${w ? '✍️' : '💤'}<span class="w">${w}</span></div>`;
  }).join('');
  if ($('hpPlayers').dataset.html !== html) { $('hpPlayers').innerHTML = html; $('hpPlayers').dataset.html = html; }
}
$('pauseBtn').addEventListener('click', () => socket.emit('host:pause'));
$('extendBtn').addEventListener('click', () => socket.emit('host:extend', 30));
$('nextBtn').addEventListener('click', () => {
  if (room?.sceneIndex === SCENES.length - 1 && !confirm('Finish writing and move on to voting?')) return;
  socket.emit('host:next');
});
$('hpToggle').addEventListener('click', () => {
  const b = $('hpBody');
  b.hidden = !b.hidden;
  $('hpToggle').textContent = b.hidden ? '+' : '–';
});

// per-frame UI: timer, intro card
function uiTick() {
  if (!room) return;
  if (room.phase === 'scene') {
    const el = elapsedNow();
    const intro = el < room.introMs;
    $('introCard').classList.toggle('show', intro && el > 400 || (el > room.introMs && el < room.introMs + 2500));
    const total = (room.duration - room.introMs) / 1000;
    const left = intro ? total : (room.duration - el) / 1000;
    $('timerText').textContent = fmt(left);
    $('timerFill').style.width = `${Math.max(0, Math.min(1, left / total)) * 100}%`;
    $('timerFill').parentElement.parentElement.classList.toggle('low', !intro && left < 20);
    if (left < 10.5 && left > 9.5 && !room.paused && !uiTick.warned) { uiTick.warned = true; if (role === 'player') toast('⏳ 10 seconds left — finish your sentence!'); }
    if (left > 11) uiTick.warned = false;
  } else if (room.phase === 'review' && room.duration) {
    const left = (room.duration - elapsedNow()) / 1000;
    $('revSub').textContent = `Rate each description · ${fmt(left)} left`;
  }
}

// ---------------- review & voting
function renderReview(changed) {
  const s = room.sceneIndex;
  const def = SCENES[s];
  $('revNum').textContent = s + 1;
  $('revTitle').textContent = def.title;
  if (!room.duration) $('revSub').textContent = role === 'host' ? 'Read them aloud while everyone rates them' : 'Rate each description out of 5 stars';
  const list = room.review || [];
  if (changed || reviewScene !== s) {
    reviewScene = s;
    // start at the first paragraph that still needs a rating
    const firstTodo = list.findIndex(p => !p.mine && !p.myVote);
    reviewIdx = Math.max(0, firstTodo);
  }
  reviewIdx = Math.min(reviewIdx, list.length - 1);
  const rated = list.filter(p => !p.mine && p.myVote).length;
  const ratable = list.filter(p => !p.mine).length;
  $('rcProgress').textContent = role === 'player' ? `You've rated ${rated} of ${ratable}` : '';
  const players = room.players.length;
  $('votersDone').textContent = `${room.votersDone || 0} of ${players} explorers have rated every paragraph`;
  drawReviewCard();
}
function drawReviewCard() {
  const list = room.review || [];
  const card = $('reviewCard');
  if (!list.length) {
    $('rcText').textContent = 'Nobody wrote about this place.';
    return;
  }
  const p = list[reviewIdx];
  $('rcCounter').textContent = `Paragraph ${reviewIdx + 1} of ${list.length}`;
  if ($('rcText').dataset.id !== p.id) {
    $('rcText').dataset.id = p.id;
    $('rcText').textContent = p.text;
    $('rcText').style.animation = 'none';
    void $('rcText').offsetWidth;
    $('rcText').style.animation = '';
    $('rcText').scrollTop = 0;
  }
  card.classList.toggle('mine', !!p.mine);
  const stars = $('stars');
  if (!stars.children.length) {
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement('button');
      b.className = 'star';
      b.textContent = '★';
      b.dataset.n = i;
      b.setAttribute('aria-label', `${i} star${i > 1 ? 's' : ''}`);
      b.addEventListener('mouseenter', () => paintStars(i));
      b.addEventListener('mouseleave', () => paintStars(room.review?.[reviewIdx]?.myVote || 0));
      b.addEventListener('click', () => vote(i));
      stars.appendChild(b);
    }
  }
  paintStars(p.myVote || 0);
  $('hostVotes').textContent = `${p.voteCount} rating${p.voteCount === 1 ? '' : 's'} so far`;
  $('rcPrev').disabled = reviewIdx === 0;
  $('rcNext').disabled = reviewIdx >= list.length - 1;
  const dots = $('rcDots');
  dots.innerHTML = '';
  list.forEach((x, i) => {
    const d = document.createElement('button');
    d.className = 'dot' + (x.mine ? ' mine' : x.myVote ? ' done' : '') + (i === reviewIdx ? ' cur' : '');
    d.addEventListener('click', () => { reviewIdx = i; drawReviewCard(); });
    dots.appendChild(d);
  });
}
function paintStars(n) {
  for (const b of $('stars').children) b.classList.toggle('on', +b.dataset.n <= n);
}
let advanceTimer;
function vote(n) {
  const p = room.review?.[reviewIdx];
  if (!p || p.mine) return;
  p.myVote = n;
  paintStars(n);
  audio.play('chime');
  socket.emit('player:vote', { paragraphId: p.id, stars: n }, res => { if (res?.error) toast(res.error); });
  renderReview(false);
  clearTimeout(advanceTimer);
  advanceTimer = setTimeout(() => {
    const list = room.review || [];
    const next = list.findIndex((x, i) => i > reviewIdx && !x.mine && !x.myVote);
    const any = next >= 0 ? next : list.findIndex(x => !x.mine && !x.myVote);
    if (any >= 0) { reviewIdx = any; drawReviewCard(); }
    else toast('🌟 All rated! Waiting for everyone else…');
  }, 650);
}
$('rcPrev').addEventListener('click', () => { reviewIdx = Math.max(0, reviewIdx - 1); drawReviewCard(); });
$('rcNext').addEventListener('click', () => { reviewIdx = Math.min((room.review?.length || 1) - 1, reviewIdx + 1); drawReviewCard(); });
$('revNext').addEventListener('click', () => socket.emit('host:next'));
$('revPause').addEventListener('click', () => socket.emit('host:pause'));

// ---------------- results
function renderResults() {
  const res = room.results;
  if (!res) return;
  const rank = res.ranking;
  const pod = $('podium');
  pod.innerHTML = '';
  const order = [1, 0, 2]; // silver, gold, bronze layout
  for (const i of order) {
    const r = rank[i];
    if (!r) continue;
    const a = animal(r.animal);
    const d = document.createElement('div');
    d.className = `pod p${i + 1}`;
    d.innerHTML = `<div class="em">${a.emoji}</div><div class="nm"><span class="reveal-name">${escapeHtml(r.name)}</span></div>
      <div class="an">the ${a.name}</div><div class="sc">⭐ ${r.total}</div><div class="block">${['🥇', '🥈', '🥉'][i]}</div>`;
    pod.appendChild(d);
  }
  const list = $('ranking');
  list.innerHTML = '';
  rank.forEach(r => {
    const a = animal(r.animal);
    const li = document.createElement('li');
    if (r.you) li.classList.add('you');
    li.innerHTML = `<span class="rk">${r.rank}</span><span class="em">${a.emoji}</span>
      <span class="who"><b class="nm">${a.name}</b><span>${r.words} words · ${r.paragraphs} paragraph${r.paragraphs === 1 ? '' : 's'}</span></span>
      <span class="pts">⭐ ${r.total}<small>avg ${r.avg.toFixed(1)}</small></span>`;
    li.dataset.name = r.name;
    li.dataset.animal = a.name;
    list.appendChild(li);
  });
  // reveal from last place upward, then names flip in, podium last
  const items = [...list.children].reverse();
  items.forEach((li, k) => setTimeout(() => {
    li.classList.add('show');
    setTimeout(() => {
      const nm = li.querySelector('.nm');
      nm.innerHTML = `<span class="reveal-name">${escapeHtml(li.dataset.name)}</span> <span class="muted" style="font-weight:600;font-size:13px">the ${li.dataset.animal}</span>`;
      audio.play('skip', { i: k % 6 });
    }, 500);
  }, 600 + k * 700));
  const after = 600 + items.length * 700 + 400;
  [...pod.children].forEach((d, k) => setTimeout(() => d.classList.add('show'), after + [1, 0, 2][k] * 500));
  setTimeout(() => { confetti(); audio.play('chime'); }, after + 900);
  const best = $('best');
  best.innerHTML = '';
  for (const b of res.sceneBest) {
    const a = animal(b.animal);
    const div = document.createElement('div');
    div.className = 'best-item';
    div.innerHTML = `<div class="bh">${SCENES[b.sceneIndex].title} — ${a.emoji} ${escapeHtml(b.name)} · ⭐ ${b.avg.toFixed(1)}</div><p></p>`;
    div.querySelector('p').textContent = b.text;
    best.appendChild(div);
  }
  $('bestWrap').style.display = res.sceneBest.length ? '' : 'none';
  setTimeout(() => $('bestWrap').classList.add('show'), after + 1800);
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function confetti() {
  const c = $('confetti');
  const g = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#f5b301', '#e8716a', '#4f7d3a', '#6aa8f0', '#f7a1c4', '#ffffff'];
  const bits = Array.from({ length: 160 }, () => ({
    x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
    r: Math.random() * 6, s: 5 + Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)], petal: Math.random() < 0.4,
  }));
  let frames = 0;
  const step = () => {
    g.clearRect(0, 0, c.width, c.height);
    for (const b of bits) {
      b.x += b.vx + Math.sin((frames + b.r * 20) * 0.03); b.y += b.vy; b.r += 0.05;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r);
      g.fillStyle = b.col;
      if (b.petal) { g.beginPath(); g.ellipse(0, 0, b.s * 0.5, b.s, 0, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
      g.restore();
    }
    if (++frames < 420) requestAnimationFrame(step);
    else g.clearRect(0, 0, c.width, c.height);
  };
  step();
}
$('exportBtn').addEventListener('click', () => {
  socket.emit('host:export', null, res => {
    if (!res?.players) return;
    const lines = [`Willow Park — descriptive writing (room ${room.code})`, new Date().toLocaleString(), ''];
    for (const p of res.players) {
      lines.push('='.repeat(60), `${p.name} (the ${p.animal})`, '='.repeat(60));
      p.texts.forEach((t, i) => {
        const r = p.ratings.find(x => x.sceneIndex === i);
        lines.push('', `${i + 1}. ${SCENES[i].title}${r ? `  — ⭐ ${r.avg.toFixed(1)} from ${r.votes} rating${r.votes === 1 ? '' : 's'}` : ''}`, (t || '').trim() || '(nothing written)');
      });
      lines.push('', '');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `willow-park-${room.code}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
});
$('againBtn').addEventListener('click', () => {
  if (confirm('Start a new round with the same players? (Writing will be cleared — download it first if you want to keep it.)')) socket.emit('host:restart');
});

// ------------------------------------------------------------ camera controls
const canvas = $('world');
let drag = null;
canvas.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  audio.start();
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  world.addLook(e.clientX - drag.x, e.clientY - drag.y);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
window.addEventListener('keydown', e => {
  if (typing()) return;
  if (e.code === 'KeyR') world.resetView();
  world.setKey(e.code, true);
  if (e.code === 'Space' && (room?.phase === 'scene' || room?.phase === 'review')) e.preventDefault();
});
window.addEventListener('keyup', e => world.setKey(e.code, false));
window.addEventListener('blur', () => world.keys.clear());
setTimeout(() => $('controlsHint').classList.add('fade'), 25000);

// ------------------------------------------------------------ corner tools
const soundPref = store.get('park-sound');
if (soundPref === 'off') { audio.setEnabled(false); $('soundBtn').textContent = '🔇'; }
$('soundBtn').addEventListener('click', () => {
  audio.start();
  const on = !audio.enabled;
  audio.setEnabled(on);
  $('soundBtn').textContent = on ? '🔊' : '🔇';
  store.set('park-sound', on ? 'on' : 'off');
});
$('fsBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
});
document.addEventListener('pointerdown', () => audio.start(), { once: true });
