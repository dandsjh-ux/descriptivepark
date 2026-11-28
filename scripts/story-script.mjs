// Writes STORY_SCRIPT.md (narration script, Chinese subtitles, questions, answer key) from public/js/story.js
import { writeFile } from 'node:fs/promises';
import { STORY, zh } from '../public/js/story.js';

const L = [];
L.push('# Willow Park — Story Walk: read-aloud (TTS) script', '');
L.push('**Level:** Year 3/4 English learners (ESL, about CEFR A1–A2) · **Mode:** single player · **Voice:** browser text-to-speech, default speed 0.85×', '');
L.push('The narrator reads each sentence when the flythrough reaches that moment. The *cue* is how far through the place the sentence starts (0% = arrival, 100% = the end of the float). Subtitles can be English, Simplified Chinese, both, or off.', '');
L.push('After each place there are four questions: **👂 Listening** (the answer is in the story) and **👀 Look closely** (the answer is only on screen, never said aloud). Students get a star for a first-try correct answer, can hear a hint and try again, and can press *Watch again*.', '');
let n = 0;
STORY.forEach((s, i) => {
  L.push('---', '', `## ${i + 1}. ${s.title} · ${zh(s.title)}`, '');
  L.push(`*Flythrough length: about ${s.seconds} seconds (plus a short float to the next place).*`, '');
  L.push(`**Key words:** ${s.words.join(', ')}`, '');
  L.push('| Cue | Narration (English, read aloud) | 中文字幕 |', '|---|---|---|');
  for (const l of s.lines) L.push(`| ${Math.round(l.at * 100)}% | ${l.text} | ${zh(l.text)} |`);
  L.push('', '### Questions', '');
  s.questions.forEach((q, k) => {
    n++;
    const tag = q.type === 'look' ? '👀 Look closely' : '👂 Listening';
    L.push(`**Q${n}. ${q.q}** — ${tag}  `, `${zh(q.q)}  `);
    L.push(q.options.map(([e, t], j) => `${String.fromCharCode(97 + j)}) ${e} ${t} (${zh(t)})`).join(' · ') + '  ');
    L.push(`*Hint:* ${q.hint} (${zh(q.hint)})  `);
    L.push(`**Answer:** ${String.fromCharCode(97 + q.answer)}) ${q.options[q.answer][1]}`, '');
  });
});
L.push('---', '', '## Answer key', '');
n = 0;
L.push('| Place | Q | Type | Answer |', '|---|---|---|---|');
STORY.forEach(s => s.questions.forEach(q => { n++; L.push(`| ${s.title} | ${n} | ${q.type === 'look' ? '👀 look' : '👂 listen'} | ${q.options[q.answer][0]} ${q.options[q.answer][1]} |`); }));
L.push('');
await writeFile(new URL('../STORY_SCRIPT.md', import.meta.url), L.join('\n'));
console.log('wrote STORY_SCRIPT.md');
