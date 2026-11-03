import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Standalone Spell Master deployment: the static app plus the Glosor.eu proxy.
// Copies an explicit file list so tests, the dev server and local files stay out.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'SpellMaster');
const out = path.join(root, '.deploy', 'spellmaster');
mkdirSync(path.join(out, 'api'), { recursive: true });
for (const file of ['index.html', 'style.css', 'app.js', 'game.js', 'words.js', 'vocab.js', 'blanks.js', 'glosor.js', 'icon.svg']) {
  copyFileSync(path.join(src, file), path.join(out, file));
}
copyFileSync(path.join(src, 'api', 'glosor.mjs'), path.join(out, 'api', 'glosor.mjs'));
writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: 'spellmaster-deployment', private: true }, null, 2));
writeFileSync(path.join(out, 'vercel.json'), JSON.stringify({
  framework: null,
  buildCommand: '',
  outputDirectory: '.',
  trailingSlash: false,
  functions: { 'api/glosor.mjs': { maxDuration: 30 } },
}, null, 2));
console.log(`Standalone Spell Master deployment prepared at ${out}`);
