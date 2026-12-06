import { mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Standalone SkrollSkola deployment: the static app plus its Glosor.eu, Pexels, speech and text-study endpoints.
// Copies an explicit file list so tests, the dev server and local files stay out.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'SpellMaster');
const out = path.join(root, '.deploy', 'spellmaster');
mkdirSync(path.join(out, 'api'), { recursive: true });
// Every local script and stylesheet index.html loads, so new files are never left behind.
const html = readFileSync(path.join(src, 'index.html'), 'utf8');
const linked = [...html.matchAll(/(?:src|href)="([^":#?]+.(?:js|css|svg))"/g)].map((m) => m[1]);
const files = [...new Set(['index.html', 'icon.svg', ...linked])];
for (const file of files) {
  copyFileSync(path.join(src, file), path.join(out, file));
}
for (const file of ['glosor.mjs', 'pexels.mjs', 'speech.mjs', 'image-query.mjs', 'study.mjs', 'webpage.mjs']) {
  copyFileSync(path.join(src, 'api', file), path.join(out, 'api', file));
}
writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: 'spellmaster-deployment', private: true }, null, 2));
writeFileSync(path.join(out, 'vercel.json'), JSON.stringify({
  framework: null,
  buildCommand: '',
  outputDirectory: '.',
  trailingSlash: false,
  functions: { 'api/glosor.mjs': { maxDuration: 30 }, 'api/pexels.mjs': { maxDuration: 30 }, 'api/speech.mjs': { maxDuration: 30 }, 'api/study.mjs': { maxDuration: 60 }, 'api/webpage.mjs': { maxDuration: 30 } },
}, null, 2));
console.log(`Standalone SkrollSkola deployment prepared at ${out} (${files.length} files)`);

// --deploy: ship to production. Vercel runs from inside the deploy folder; with --cwd the
// CLI picks up the repo root's vercel.json (DatorConfig functions) and the build fails.
if (process.argv.includes('--deploy')) {
  const run = spawnSync('npx', ['--yes', 'vercel@latest', 'deploy', '--prod', '--yes', '--scope', 'filiplindstromens-projects'], { cwd: out, stdio: 'inherit', shell: true });
  process.exit(run.status ?? 1);
}
