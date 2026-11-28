'use strict';
/*
 * Descriptive Park — multiplayer server
 * Express serves the static client (and three.js straight from node_modules),
 * Socket.io keeps every room in sync. All state lives in memory.
 */
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000 });

// ---------------------------------------------------------------- constants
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
const ANIMAL_IDS = new Set(ANIMALS.map(a => a.id));
const SCENE_COUNT = 5;
const INTRO_MS = parseInt(process.env.INTRO_MS, 10) || 8000; // floating transition before each scene's writing time
// test hook: force a short writing time per place (e.g. SCENE_SECONDS_OVERRIDE=10)
const SCENE_OVERRIDE = parseInt(process.env.SCENE_SECONDS_OVERRIDE, 10) || 0;
const sceneMs = room => (SCENE_OVERRIDE || room.settings.sceneSeconds) * 1000;
const MAX_TEXT = 2500;
const ROOM_TTL_MS = 8 * 60 * 60 * 1000;

// ---------------------------------------------------------------- helpers
const rooms = new Map();
const id = (n = 12) => crypto.randomBytes(n).toString('base64url');
function roomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do {
    c = '';
    for (let i = 0; i < 5; i++) c += letters[crypto.randomInt(letters.length)];
  } while (rooms.has(c));
  return c;
}
const clampInt = (v, lo, hi, d) => {
  v = parseInt(v, 10);
  if (!Number.isFinite(v)) return d;
  return Math.max(lo, Math.min(hi, v));
};
const cleanText = s => String(s ?? '').replace(/\r/g, '').slice(0, MAX_TEXT);
const shuffle = arr => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};
const wordCount = s => (s.trim().match(/\S+/g) || []).length;

function createRoom(settings) {
  const room = {
    code: roomCode(),
    hostToken: id(18),
    hostSockets: new Set(),
    settings: sanitizeSettings(settings || {}),
    phase: 'lobby',               // lobby | scene | review | results
    sceneIndex: 0,
    phaseStart: 0,                // ms timestamp the phase clock started
    phaseDuration: 0,             // ms (0 = untimed / manual)
    paused: false,
    pausedElapsed: 0,
    timer: null,
    players: new Map(),           // playerId -> player
    paragraphs: [],               // built at review time
    results: null,
    lastActivity: Date.now(),
  };
  rooms.set(room.code, room);
  return room;
}

function sanitizeSettings(s) {
  return {
    sceneSeconds: clampInt(s.sceneSeconds, 30, 900, 150),
    voteSeconds: clampInt(s.voteSeconds, 0, 900, 0), // 0 = host moves on manually
  };
}

function elapsed(room) {
  if (room.paused) return room.pausedElapsed;
  return Date.now() - room.phaseStart;
}

function setPhase(room, phase, sceneIndex, durationMs) {
  clearTimeout(room.timer);
  room.phase = phase;
  room.sceneIndex = sceneIndex;
  room.phaseStart = Date.now();
  room.phaseDuration = durationMs;
  room.paused = false;
  room.pausedElapsed = 0;
  schedule(room);
  broadcast(room);
}

function schedule(room) {
  clearTimeout(room.timer);
  if (room.paused || !room.phaseDuration) return;
  const left = room.phaseDuration - elapsed(room);
  room.timer = setTimeout(() => advance(room), Math.max(0, left) + 250);
}

function advance(room) {
  room.lastActivity = Date.now();
  if (room.phase === 'lobby') {
    setPhase(room, 'scene', 0, INTRO_MS + sceneMs(room));
  } else if (room.phase === 'scene') {
    if (room.sceneIndex < SCENE_COUNT - 1) {
      setPhase(room, 'scene', room.sceneIndex + 1, INTRO_MS + sceneMs(room));
    } else {
      // small grace period so final keystrokes arrive, then build review
      clearTimeout(room.timer);
      room.phase = 'collecting';
      broadcast(room);
      setTimeout(() => startReview(room), 1500);
    }
  } else if (room.phase === 'review') {
    const next = nextReviewScene(room, room.sceneIndex + 1);
    if (next >= 0) setPhase(room, 'review', next, room.settings.voteSeconds * 1000);
    else finish(room);
  }
}

function startReview(room) {
  room.paragraphs = [];
  for (let s = 0; s < SCENE_COUNT; s++) {
    const list = [];
    for (const p of room.players.values()) {
      const text = (p.texts[s] || '').trim();
      if (!text) continue;
      list.push({ id: id(8), sceneIndex: s, authorId: p.id, text, votes: new Map() });
    }
    room.paragraphs.push(...shuffle(list));
  }
  const first = nextReviewScene(room, 0);
  if (first < 0) return finish(room);
  setPhase(room, 'review', first, room.settings.voteSeconds * 1000);
}

function nextReviewScene(room, from) {
  for (let s = from; s < SCENE_COUNT; s++) {
    if (room.paragraphs.some(p => p.sceneIndex === s)) return s;
  }
  return -1;
}

function finish(room) {
  clearTimeout(room.timer);
  const stats = new Map();
  for (const p of room.players.values()) {
    stats.set(p.id, { playerId: p.id, total: 0, votes: 0, paragraphs: 0, words: 0 });
  }
  const sceneBest = [];
  for (let s = 0; s < SCENE_COUNT; s++) {
    let best = null;
    for (const para of room.paragraphs.filter(x => x.sceneIndex === s)) {
      const st = stats.get(para.authorId);
      if (!st) continue;
      let sum = 0;
      for (const v of para.votes.values()) sum += v;
      st.total += sum;
      st.votes += para.votes.size;
      st.paragraphs += 1;
      st.words += wordCount(para.text);
      const avg = para.votes.size ? sum / para.votes.size : 0;
      if (para.votes.size && (!best || avg > best.avg || (avg === best.avg && para.votes.size > best.votes))) {
        best = { sceneIndex: s, playerId: para.authorId, text: para.text, avg, votes: para.votes.size };
      }
    }
    if (best) sceneBest.push(best);
  }
  const ranking = [...stats.values()]
    .map(st => ({ ...st, avg: st.votes ? st.total / st.votes : 0 }))
    .sort((a, b) => b.total - a.total || b.avg - a.avg || b.words - a.words);
  let rank = 0, prev = null;
  ranking.forEach((r, i) => {
    if (!prev || r.total !== prev.total || r.avg !== prev.avg) rank = i + 1;
    r.rank = rank;
    prev = r;
  });
  room.results = { ranking, sceneBest };
  room.phase = 'results';
  room.phaseStart = Date.now();
  room.phaseDuration = 0;
  broadcast(room);
}

// ---------------------------------------------------------------- views
function publicPlayer(p, reveal) {
  return {
    id: p.id,
    animal: p.animal,
    connected: p.connected,
    words: p.texts.map(t => wordCount(t || '')),
    name: reveal ? p.name : undefined,
  };
}

function viewFor(room, who) {
  const reveal = room.phase === 'results';
  const isHost = who.type === 'host';
  const me = !isHost ? room.players.get(who.playerId) : null;
  const v = {
    code: room.code,
    phase: room.phase,
    sceneIndex: room.sceneIndex,
    elapsed: elapsed(room),
    duration: room.phaseDuration,
    introMs: INTRO_MS,
    paused: room.paused,
    settings: room.settings,
    players: [...room.players.values()].map(p => publicPlayer(p, reveal)),
    takenAnimals: [...room.players.values()].map(p => p.animal),
    isHost,
  };
  if (me) {
    v.you = { id: me.id, animal: me.animal, name: me.name, texts: me.texts };
  }
  if (room.phase === 'review') {
    v.review = room.paragraphs
      .filter(p => p.sceneIndex === room.sceneIndex)
      .map(p => ({
        id: p.id,
        text: p.text,
        mine: me ? p.authorId === me.id : false,
        myVote: me ? (p.votes.get(me.id) || 0) : 0,
        voteCount: p.votes.size,
      }));
    v.reviewScenes = [...new Set(room.paragraphs.map(p => p.sceneIndex))];
    // how many raters have finished the current scene
    const scenePars = room.paragraphs.filter(p => p.sceneIndex === room.sceneIndex);
    let done = 0;
    for (const pl of room.players.values()) {
      const needed = scenePars.filter(p => p.authorId !== pl.id);
      if (needed.length && needed.every(p => p.votes.has(pl.id))) done++;
    }
    v.votersDone = done;
  }
  if (room.phase === 'results' && room.results) {
    const byId = id => room.players.get(id);
    v.results = {
      ranking: room.results.ranking.map(r => {
        const p = byId(r.playerId);
        return { ...r, animal: p?.animal, name: p?.name || '???', you: me ? me.id === r.playerId : false };
      }),
      sceneBest: room.results.sceneBest.map(b => {
        const p = byId(b.playerId);
        return { ...b, animal: p?.animal, name: p?.name || '???' };
      }),
    };
  }
  return v;
}

function broadcast(room) {
  room.lastActivity = Date.now();
  for (const sid of room.hostSockets) {
    const s = io.sockets.sockets.get(sid);
    if (s) s.emit('state', viewFor(room, { type: 'host' }));
  }
  for (const p of room.players.values()) {
    if (!p.socketId) continue;
    const s = io.sockets.sockets.get(p.socketId);
    if (s) s.emit('state', viewFor(room, { type: 'player', playerId: p.id }));
  }
}

// light-weight "typing" progress updates without spamming full state
const pendingProgress = new Set();
setInterval(() => {
  for (const code of pendingProgress) {
    const room = rooms.get(code);
    if (room) broadcast(room);
  }
  pendingProgress.clear();
}, 1500);

// ---------------------------------------------------------------- sockets
io.on('connection', socket => {
  let ctx = null; // { room, type:'host'|'player', playerId }

  const ack = (cb, data) => typeof cb === 'function' && cb(data);
  const needHost = cb => {
    if (!ctx || ctx.type !== 'host') { ack(cb, { error: 'Only the host can do that.' }); return false; }
    return true;
  };

  socket.on('host:create', (settings, cb) => {
    const room = createRoom(settings);
    room.hostSockets.add(socket.id);
    ctx = { room, type: 'host' };
    ack(cb, { code: room.code, hostToken: room.hostToken });
    broadcast(room);
  });

  socket.on('host:resume', ({ code, hostToken } = {}, cb) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostToken !== hostToken) return ack(cb, { error: 'Room not found.' });
    room.hostSockets.add(socket.id);
    ctx = { room, type: 'host' };
    ack(cb, { ok: true, code: room.code });
    broadcast(room);
  });

  socket.on('host:settings', (settings, cb) => {
    if (!needHost(cb)) return;
    ctx.room.settings = sanitizeSettings({ ...ctx.room.settings, ...settings });
    ack(cb, { ok: true });
    broadcast(ctx.room);
  });

  socket.on('host:start', (_, cb) => {
    if (!needHost(cb)) return;
    const room = ctx.room;
    if (room.phase !== 'lobby') return ack(cb, { error: 'Already started.' });
    if (!room.players.size) return ack(cb, { error: 'Wait for at least one player to join.' });
    advance(room);
    ack(cb, { ok: true });
  });

  socket.on('host:next', (_, cb) => {
    if (!needHost(cb)) return;
    if (ctx.room.phase === 'collecting' || ctx.room.phase === 'results') return ack(cb, { ok: false });
    advance(ctx.room);
    ack(cb, { ok: true });
  });

  socket.on('host:pause', (_, cb) => {
    if (!needHost(cb)) return;
    const room = ctx.room;
    if (!['scene', 'review'].includes(room.phase)) return ack(cb, { ok: false });
    if (!room.paused) {
      room.pausedElapsed = elapsed(room);
      room.paused = true;
    } else {
      room.phaseStart = Date.now() - room.pausedElapsed;
      room.paused = false;
    }
    schedule(room);
    broadcast(room);
    ack(cb, { ok: true });
  });

  socket.on('host:extend', (secs, cb) => {
    if (!needHost(cb)) return;
    const room = ctx.room;
    if (!room.phaseDuration) return ack(cb, { ok: false });
    room.phaseDuration += clampInt(secs, 5, 600, 30) * 1000;
    schedule(room);
    broadcast(room);
    ack(cb, { ok: true });
  });

  socket.on('host:kick', (playerId, cb) => {
    if (!needHost(cb)) return;
    const room = ctx.room;
    const p = room.players.get(playerId);
    if (!p || room.phase !== 'lobby') return ack(cb, { ok: false });
    room.players.delete(playerId);
    const s = p.socketId && io.sockets.sockets.get(p.socketId);
    if (s) s.emit('kicked');
    broadcast(room);
    ack(cb, { ok: true });
  });

  socket.on('host:restart', (_, cb) => {
    if (!needHost(cb)) return;
    const room = ctx.room;
    for (const p of room.players.values()) p.texts = Array(SCENE_COUNT).fill('');
    room.paragraphs = [];
    room.results = null;
    setPhase(room, 'lobby', 0, 0);
    ack(cb, { ok: true });
  });

  socket.on('host:export', (_, cb) => {
    if (!needHost(cb)) return;
    const room = ctx.room;
    const players = [...room.players.values()].map(p => ({
      name: p.name,
      animal: ANIMALS.find(a => a.id === p.animal)?.name,
      texts: p.texts,
      ratings: room.paragraphs
        .filter(x => x.authorId === p.id)
        .map(x => {
          let sum = 0;
          for (const v of x.votes.values()) sum += v;
          return { sceneIndex: x.sceneIndex, votes: x.votes.size, avg: x.votes.size ? sum / x.votes.size : 0 };
        }),
    }));
    ack(cb, { players });
  });

  // ---- players
  socket.on('player:hello', ({ code, token } = {}, cb) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room) return ack(cb, { error: 'That room does not exist (or has closed). Check the link with your teacher.' });
    if (token) {
      const p = [...room.players.values()].find(x => x.token === token);
      if (p) {
        p.socketId = socket.id;
        p.connected = true;
        ctx = { room, type: 'player', playerId: p.id };
        ack(cb, { ok: true, rejoined: true });
        broadcast(room);
        return;
      }
    }
    ack(cb, {
      ok: true,
      phase: room.phase,
      takenAnimals: [...room.players.values()].map(p => p.animal),
    });
    socket.join('watch:' + room.code);
  });

  socket.on('player:join', ({ code, animal } = {}, cb) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room) return ack(cb, { error: 'Room not found.' });
    if (room.phase === 'results' || room.phase === 'collecting') return ack(cb, { error: 'This game has finished.' });
    if (!ANIMAL_IDS.has(animal)) return ack(cb, { error: 'Pick an animal.' });
    if ([...room.players.values()].some(p => p.animal === animal)) {
      return ack(cb, { error: 'Someone just took that animal — pick another!' });
    }
    if (room.players.size >= ANIMALS.length) return ack(cb, { error: 'This room is full.' });
    const p = {
      id: id(9),
      token: id(18),
      name: ANIMALS.find(a => a.id === animal).name, // players are known only by their animal
      animal,
      socketId: socket.id,
      connected: true,
      texts: Array(SCENE_COUNT).fill(''),
    };
    room.players.set(p.id, p);
    ctx = { room, type: 'player', playerId: p.id };
    socket.leave('watch:' + room.code);
    ack(cb, { ok: true, token: p.token });
    broadcast(room);
    io.to('watch:' + room.code).emit('taken', [...room.players.values()].map(x => x.animal));
  });

  socket.on('player:text', ({ sceneIndex, text } = {}) => {
    if (!ctx || ctx.type !== 'player') return;
    const room = ctx.room;
    const p = room.players.get(ctx.playerId);
    if (!p) return;
    const s = clampInt(sceneIndex, 0, SCENE_COUNT - 1, -1);
    if (s < 0) return;
    // accept writing for the current scene, or a just-finished scene before review is built
    const open = (room.phase === 'scene' && s <= room.sceneIndex) || room.phase === 'collecting';
    if (!open) return;
    p.texts[s] = cleanText(text);
    pendingProgress.add(room.code);
  });

  socket.on('player:vote', ({ paragraphId, stars } = {}, cb) => {
    if (!ctx || ctx.type !== 'player') return;
    const room = ctx.room;
    if (room.phase !== 'review') return ack(cb, { ok: false });
    const para = room.paragraphs.find(p => p.id === paragraphId);
    if (!para || para.sceneIndex !== room.sceneIndex) return ack(cb, { ok: false });
    if (para.authorId === ctx.playerId) return ack(cb, { error: "You can't rate your own writing!" });
    const n = clampInt(stars, 1, 5, 0);
    if (!n) return ack(cb, { ok: false });
    para.votes.set(ctx.playerId, n);
    ack(cb, { ok: true });
    pendingProgress.add(room.code);
  });

  socket.on('disconnect', () => {
    if (!ctx) return;
    const room = ctx.room;
    if (ctx.type === 'host') room.hostSockets.delete(socket.id);
    else {
      const p = room.players.get(ctx.playerId);
      if (p && p.socketId === socket.id) {
        p.connected = false;
        p.socketId = null;
      }
    }
    broadcast(room);
  });
});

// ---------------------------------------------------------------- http
app.disable('x-powered-by');
app.get('/healthz', (_, res) => res.send('ok'));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three'), { maxAge: '7d' }));
// game code always revalidates (so updates reach classrooms straight away); audio can be cached
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, file) {
    if (/\.(mp3)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=604800');
    else res.setHeader('Cache-Control', 'no-cache');
  },
}));
app.get('/api/animals', (_, res) => res.json(ANIMALS));
// direct room links: /r/ABCDE
app.get(['/r/:code', '/host/:code'], (_, res) => res.sendFile(path.join(__dirname, 'public/index.html')));

// stale room cleanup
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.lastActivity > ROOM_TTL_MS) {
      clearTimeout(room.timer);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000);

server.listen(PORT, () => console.log(`Descriptive Park listening on :${PORT}`));
