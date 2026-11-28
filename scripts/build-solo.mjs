/*
 * Builds the single-player story walk as a folder that runs straight from disk
 * (double-click index.html — no server or internet needed).
 *   npm run build:solo   →   dist/willow-park-story/
 * Browsers refuse ES-module imports from file://, so everything (three.js included)
 * is bundled into one classic script.
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist', 'willow-park-story');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'css'), { recursive: true });

await build({
  entryPoints: [path.join(root, 'public/js/solo.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2020'],
  outfile: path.join(out, 'game.js'),
  logLevel: 'info',
});

let html = await readFile(path.join(root, 'public/solo.html'), 'utf8');
html = html.replace(/<!--IMPORTMAP-->[\s\S]*?<!--\/IMPORTMAP-->/, '');
html = html.replace(/<!--SCRIPT-->[\s\S]*?<!--\/SCRIPT-->/, '<script src="game.js"></script>');
await writeFile(path.join(out, 'index.html'), html);
await cp(path.join(root, 'public/css/style.css'), path.join(out, 'css/style.css'));
await cp(path.join(root, 'public/css/solo.css'), path.join(out, 'css/solo.css'));
await cp(path.join(root, 'public/audio'), path.join(out, 'audio'), { recursive: true });
await cp(path.join(root, 'STORY_SCRIPT.md'), path.join(out, 'STORY_SCRIPT.md'));
await writeFile(path.join(out, 'README.txt'), `WILLOW PARK — STORY WALK (single player)
=========================================

HOW TO PLAY
  Double-click  index.html  (Chrome or Edge recommended).
  No internet or installation is needed.

  1. Choose a voice, the reading speed and subtitles (English / 中文 / both / off).
  2. Press "Start the story". The narrator reads the story while you float through
     five places in the park. Drag with the mouse to look around.
     Space = pause.  🔁 = hear the sentence again.  🎵 = music on/off.
  3. After each place, answer 4 questions:
       👂 Listening questions — the answer is in the story.
       👀 Look-closely questions — the answer is only on screen!
     Press "Watch again" to fly through that place one more time.
  4. At the end you see your stars. You can print your results.

TEACHERS
  STORY_SCRIPT.md has the full narration script, the Chinese subtitles and the answer key.
  The read-aloud voice comes from the computer. Windows, macOS and ChromeOS include
  English voices; if none is installed the story still works with captions only.
`);
console.log('Built', out);
