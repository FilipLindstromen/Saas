import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Standalone Spell Master deployment: the static app plus its Glosor.eu, Pexels and speech endpoints.
// Copies an explicit file list so tests, the dev server and local files stay out.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'SpellMaster');
const out = path.join(root, '.deploy', 'spellmaster');
mkdirSync(path.join(out, 'api'), { recursive: true });
for (const file of ['index.html', 'style.css', 'app.js', 'game.js', 'words.js', 'vocab.js', 'blanks.js', 'glosor.js', 'pairs.js', 'media.js', 'quiz.js', 'flash.js', 'bento.js', 'icon.svg']) {
  copyFileSync(path.join(src, file), path.join(out, file));
}
for (const file of ['glosor.mjs', 'pexels.mjs', 'speech.mjs', 'image-query.mjs']) {
  copyFileSync(path.join(src, 'api', file), path.join(out, 'api', file));
}
writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: 'spellmaster-deployment', private: true }, null, 2));
writeFileSync(path.join(out, 'vercel.json'), JSON.stringify({
  framework: null,
  buildCommand: '',
  outputDirectory: '.',
  trailingSlash: false,
  functions: { 'api/glosor.mjs': { maxDuration: 30 }, 'api/pexels.mjs': { maxDuration: 30 }, 'api/speech.mjs': { maxDuration: 30 } },
}, null, 2));
console.log(`Standalone Spell Master deployment prepared at ${out}`);
