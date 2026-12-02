// Lokale Vorschau von _site/ wie bei GitHub Pages: /slug liefert slug.html, CORS für alle Dateien.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const OUT = path.resolve(process.env.VERZEICHNIS || path.join(ROOT, '_site'));
const PORT = Number(process.env.PORT || 4321);
const TYPEN = { '.html': 'text/html; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain' };

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  let datei = path.join(OUT, path.normalize(p).replace(/^([/\\])+/, ''));
  if (!datei.startsWith(OUT)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(datei) && fs.existsSync(datei + '.html')) datei += '.html';
  const da = fs.existsSync(datei) && fs.statSync(datei).isFile();
  const ziel = da ? datei : path.join(OUT, '404.html');
  res.writeHead(da ? 200 : 404, { 'content-type': TYPEN[path.extname(ziel)] || 'application/octet-stream', 'access-control-allow-origin': '*' });
  fs.createReadStream(ziel).pipe(res);
}).listen(PORT, () => console.log(`Vorschau: http://localhost:${PORT}/`));
