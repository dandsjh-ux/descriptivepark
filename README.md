# 🌳 Willow Park — a golden-hour descriptive-writing game

A multiplayer **three.js** game for the classroom. The host (teacher) shares a link,
students pick a cute animal nickname, then everyone floats through a spring park at
golden hour — five places, each with its own little story — and writes a description of
each one. At the end the scenes replay while everyone rates each paragraph out of five
stars, and the final ranking is revealed by animal.

## The five places

| # | Place | What happens |
|---|-------|--------------|
| 1 | **The Fountain Gate** | Float in through the gates under cherry blossom. Sparrows, a robin and a blue tit drink from the fountain rim (dip… tip head back… swallow), one bathes. An elderly couple sit on a bench — he tosses crumbs to the pigeons from a paper bag, she knits with red wool; their terrier dozes at their feet, a red balloon is tied to the bench. Petals and coins in the water. |
| 2 | **The Great Oak** | Spiral up through a huge oak: a carved heart (“E + J 1962”), a bird box, a squirrel nibbling an acorn who dashes up the trunk, a nest of hungry chicks as their parent robin arrives with a worm, light shafts, and a kite tangled high in the branches. Then drift out through a gap in the leaves to overlook the park. |
| 3 | **The Babbling Stream** | Glide just above the water: fish holding station in the current, dragonflies, water striders, a mayfly swarm, a kingfisher on a stick, and a boy in yellow wellies swiping at the water with his net (and coming up empty). |
| 4 | **The Wildflower Glade** | Poppies, daisies, buttercups and bluebells ripple in gusts of wind with drifting dandelion seeds. A fox stalks and pounces at a rabbit that zig-zags away, while a couple on a picnic blanket watch and point. |
| 5 | **The Duck Pond** | A mother duck leads her ducklings, a drake dabbles, a frog sits on a lily pad. The boy skims a stone (seven skips!), cheers, picks up his net and walks out of the east gate — turning to wave goodbye before heading home past the lit windows. |

The park itself is generated procedurally in code (no image or model files). Sound comes from
looped recordings in `public/audio/` that crossfade as you move between places:

| File | Plays in |
|------|----------|
| `park-ambience.mp3` | everywhere (lobby, every place, voting, results) |
| `fountain.mp3` | The Fountain Gate |
| `river.mp3` | The Babbling Stream |
| `wildflower-wind.mp3` | The Wildflower Glade |
| `pond.mp3` + `ducks.mp3` | The Duck Pond |

## How a game runs

1. **Host** opens the site → *Create a room* (choose writing time per place and voting time).
2. Share the link shown (e.g. `https://your-app.onrender.com/r/ABCDE`) — it brings students straight into the room.
3. **Students** just pick one of 12 animals (🐰🦊🐼🐨🐧🦉🦔🦦🐱🐶🐥🐹) — that animal is their nickname; no names are entered.
4. Host presses **Open the gates**. Each place starts with an 8-second float, then the writing timer runs.
   Students can drag to look around and use **W A S D** (after clicking the scene) to drift a little.
   The writing box has sense prompts (see / hear / smell / touch / feelings / simile…) and a word bank.
   The host can pause, add 30 s, or skip ahead, and sees live word counts.
5. **Voting**: each place replays in the background while paragraphs are shown one at a time,
   anonymously. Students rate each one 1–5 ⭐ (they can't rate their own).
6. **Results**: the ranking of animals is revealed from last to first, and the best-rated
   paragraph for each place is shown. The host can download all the writing as a text file.

Drafts are saved continuously (server + browser), so refreshing the page or a dropped connection loses nothing.
Rooms hold up to 12 players (one per animal) and live in server memory.

## Run locally

```bash
npm install
npm start          # http://localhost:3000
```

## Deploy on Render

The repo includes a `render.yaml` blueprint.

1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, pick the repo (or **New → Web Service** with
   build command `npm install` and start command `npm start`).
3. Health check path: `/healthz`. WebSockets work out of the box on Render.

Notes: game state is in memory, so run a single instance. On Render's free plan the service
sleeps when idle — open the site a minute before class so it has woken up.

## Tech

- `server.js` — Express + Socket.io. Rooms, phases (`lobby → scene ×5 → review → results`), server-authoritative timers, voting and scoring. three.js is served straight from `node_modules`.
- `public/js/app.js` — UI, networking, writing box, voting carousel, results reveal.
- `public/js/world/` — the park: `env.js` (sky, golden-hour light, bloom/grade), `terrain.js`, `water.js`, `trees.js` (incl. the Great Oak), `props.js`, `people.js`, `animals.js`, `paths.js` (camera choreography), `scenes.js` (the five scenes' actors and timelines), `world.js` (camera, transitions, adaptive quality).
- `public/js/audio.js` — procedural Web Audio ambience.

Scene choreography is a pure function of the shared scene clock, so every screen sees the
same moment. Quality adapts automatically (bloom, resolution, shadows, grass density) when
the frame rate drops.

Debug view of any moment: `/?debug=1&scene=2&t=0.6` (scene index 0–4, `t` from 0 to 1).

## Single-player story walk (read-aloud, ESL)

A narrated version for one student (written for Year 3/4 English learners):

- The browser's **text-to-speech** voice reads a simple story timed to the flythrough
  (choose the voice and speed; default 0.85×). Words light up as they're read.
- **Subtitles:** English, Simplified Chinese (简体中文), both, or off — toggle any time.
- After each place: 2 **👂 listening** questions (answer is in the story) and
  2 **👀 look-closely** questions (answer is only on screen). Hints in both languages,
  *Watch again* to re-fly a place, stars and a printable results page at the end.
- Story text, translations and questions live in `public/js/story.js`;
  `STORY_SCRIPT.md` is the teacher's copy (script, subtitles, answer key).

## Single-player Explorer (free roam + treasure hunt)

Walk anywhere in the park in first person (`/explore.html`):

- **The Park Keeper's Treasure:** clue 1 is handed over at the gate; each clue's riddle leads to the
  next hidden scroll (fountain → great oak → stream bridge → lost football → weeping willow), and the
  last one leads to a treasure chest by the east gate. 💡 Hint shows an arrow and marks the minimap.
- **Sealed clues:** every scroll after the first is sealed with wax. Its riddle is only revealed once
  you win the mini-game linked to it (play it straight from the scroll, or at its signpost).
- **Mini-games**, each with a goal shown before it starts and on screen while playing, and a badge:
  - 🐦 *Feed the Birds* (fountain) — feed all 10 birds in 35 s with only 14 handfuls; greedy pigeons steal crumbs.
  - 🌳 *Climb the Great Oak* — reach the kite (20 m) in 35 s; alternate left/right, hold on when acorns fall.
  - 🎣 *Go Fishing* (bridge) — catch 5 fish in 75 s; ignore fake nibbles, strike fast, stop the arrow in the green.
  - ⚽ *Keepy-Uppy* (poppy meadow) — 10 kicks in a row in 60 s; the ball speeds up and the window shrinks.
  - 🪨 *Skip Stones* (pond) — make one stone skip 7 times with 5 stones; fast power and angle bars.
- **Controls:** keyboard & mouse (WASD/arrows, Shift run, mouse look, E use, H hint, Esc pause) or
  tablet (thumb-stick, drag to look, ✋ and 💡 buttons). Clue text can be read aloud.

## Offline single-player package

Play the story walk at `/solo.html` and the Explorer at `/explore.html`, or build the **offline** version that runs by double-clicking
`index.html` (no server or internet needed):

```bash
npm install
npm run build:solo     # → dist/willow-park-single-player/ (menu, story walk, explorer)
```
