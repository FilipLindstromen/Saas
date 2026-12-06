// Tiny local dev server: node SpellMaster/server.cjs  (serves the app and its /api endpoints)
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = __dirname;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

// PEXELS_API_KEY / ELEVENLABS_API_KEY / OPENAI_API_KEY can live in the repo's root .env for local testing.
try {
  for (const line of fs.readFileSync(path.join(root, '..', '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* no .env */ }

const api = {
  '/api/glosor': import('./api/glosor.mjs'),
  '/api/pexels': import('./api/pexels.mjs'),
  '/api/speech': import('./api/speech.mjs'),
  '/api/study': import('./api/study.mjs'),
  '/api/webpage': import('./api/webpage.mjs'),
};

http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (api[pathname]) return (await api[pathname]).default(req, res);
  const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(root + path.sep) || file.startsWith(path.join(root, 'api'))) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
}).listen(Number(process.env.PORT) || 4181, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${Number(process.env.PORT) || 4181}`));
