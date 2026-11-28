/*
 * Builds the single-player modes as a folder that runs straight from disk
 * (double-click index.html — no server or internet needed).
 *   npm run build:solo   →   dist/willow-park-single-player/
 *      index.html    menu
 *      story.html    read-aloud story walk + comprehension quiz
 *      explore.html  first-person treasure hunt + mini-games
 * Browsers refuse ES-module imports from file://, so each mode (three.js included)
 * is bundled into one classic script.
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist', 'willow-park-single-player');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'css'), { recursive: true });

const modes = [
  { entry: 'public/js/solo.js', html: 'public/solo.html', js: 'story.js', page: 'story.html' },
  { entry: 'public/js/explore.js', html: 'public/explore.html', js: 'explore.js', page: 'explore.html' },
];
for (const m of modes) {
  await build({
    entryPoints: [path.join(root, m.entry)],
    bundle: true,
    format: 'iife',
    minify: true,
    target: ['es2020'],
    outfile: path.join(out, m.js),
    logLevel: 'warning',
  });
  let html = await readFile(path.join(root, m.html), 'utf8');
  html = html.replace(/<!--IMPORTMAP-->[\s\S]*?<!--\/IMPORTMAP-->/, '');
  html = html.replace(/<!--SCRIPT-->[\s\S]*?<!--\/SCRIPT-->/, `<script src="${m.js}"></script>`);
  await writeFile(path.join(out, m.page), html);
}
for (const css of ['style.css', 'solo.css', 'explore.css']) await cp(path.join(root, 'public/css', css), path.join(out, 'css', css));
await cp(path.join(root, 'public/audio'), path.join(out, 'audio'), { recursive: true });
await cp(path.join(root, 'STORY_SCRIPT.md'), path.join(out, 'STORY_SCRIPT.md'));

await writeFile(path.join(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Willow Park</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🌳</text></svg>" />
<link rel="stylesheet" href="css/style.css" />
<style>
  body { overflow: auto; background: linear-gradient(160deg, #ffd9a0, #f4a86a 55%, #c9774a); }
  .wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; }
  .menu { text-align: center; width: min(760px, 100%); }
  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 12px; }
  @media (max-width: 640px) { .modes { grid-template-columns: 1fr; } }
  a.mode { display: block; text-decoration: none; color: inherit; background: #fff; border-radius: 20px; padding: 20px; box-shadow: 0 4px 0 rgba(120,80,30,.15); transition: transform .15s; }
  a.mode:hover { transform: translateY(-4px); }
  a.mode .em { font-size: 56px; }
  a.mode h2 { margin: 6px 0; }
  a.mode p { margin: 0; color: var(--ink-soft); font-weight: 600; }
</style></head>
<body><div class="wrap"><div class="card menu">
  <div class="logo">🌳</div><h1>Willow Park</h1>
  <p class="lede">Choose how you want to visit the park.</p>
  <div class="modes">
    <a class="mode" href="story.html"><div class="em">📖</div><h2>Story Walk</h2><p>Listen to the story as you float through the park, then answer questions. English &amp; 中文 subtitles.</p></a>
    <a class="mode" href="explore.html"><div class="em">🧭</div><h2>Explorer</h2><p>Walk anywhere! Follow the clues to the hidden treasure and play 4 mini-games.</p></a>
  </div>
</div></div></body></html>
`);

await writeFile(path.join(out, 'README.txt'), `WILLOW PARK — SINGLE PLAYER
===========================

Double-click  index.html  (Chrome or Edge recommended). No internet or installation needed.

📖 STORY WALK (story.html)
  A narrator reads a simple story while you float through five places in the park.
  Choose the voice, speed and subtitles (English / 中文 / both / off).
  After each place answer 4 questions: 👂 listening and 👀 look-closely.
  Space = pause · 🔁 = hear the sentence again · 🎵 = music on/off.

🧭 EXPLORER (explore.html)
  Walk around the park in first person and follow 6 clues to the Park Keeper's treasure.
  Play the mini-games at the signposts to earn 4 badges:
    🐦 Feed the Birds (fountain)   🌳 Climb the Great Oak
    🎣 Go Fishing (stream)          🪨 Skip Stones (duck pond)
  Keyboard & mouse: WASD / arrows walk, Shift run, mouse look (click the park first),
                    E pick up / play, H hint, Esc pause.
  Tablet: left thumb-stick to walk, drag to look, ✋ to pick up / play, 💡 for a hint.

TEACHERS
  STORY_SCRIPT.md has the story narration, Chinese subtitles and the answer key.
  The read-aloud voice comes from the computer (Windows, macOS and ChromeOS include
  English voices). Without one, the story still works with captions.
`);
console.log('Built', out);
