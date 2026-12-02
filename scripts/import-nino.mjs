// Einmalig: übernimmt die bisherigen Nino-Artikel (laut Sitemap) in artikel/, inklusive Bild.
// Muss laufen, solange blog.mirco-schindewolf.de noch auf Nino zeigt.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, alleArtikel, speichereArtikel } from './lib.mjs';

const HOST = process.argv[2] || 'https://blog.mirco-schindewolf.de';
const vorhanden = new Set(alleArtikel().map((a) => a.slug));
const sitemap = await (await fetch(HOST + '/sitemap.xml')).text();
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => !u.endsWith('/'));
const rss = await (await fetch(HOST + '/rss.xml')).text();

const attr = (html, re) => (html.match(re) || [])[1] || '';
const entities = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

for (const url of urls) {
  const slug = url.replace(/^https?:\/\/[^/]+\//, '');
  if (vorhanden.has(slug)) { console.log('Schon vorhanden:', slug); continue; }
  const html = await (await fetch(url)).text();
  const titel = entities(attr(html, /<h1>([\s\S]*?)<\/h1>/));
  const meta = entities(attr(html, /<meta name="description" content="([^"]*)"/));
  const zeit = attr(html, /<meta property="article:published_time" content="([^"]*)"/);
  const body = attr(html, /<div class="nb-body[^"]*">([\s\S]*)<\/div>\s*(?:<p class="nb-back">[\s\S]*?<\/p>\s*)?<\/article>/);
  const item = rss.split('<item>').find((i) => i.includes(`<link>${url}</link>`)) || '';
  const teaser = entities(attr(item, /<description>([\s\S]*?)<\/description>/)) || meta;

  let bild = null;
  const img = html.match(/<figure class="nb-hero">\s*<img src="([^"]+)" alt="([^"]*)" width="(\d+)" height="(\d+)"/);
  if (img) {
    const datei = path.basename(new URL(img[1]).pathname);
    fs.mkdirSync(path.join(ROOT, 'statisch', 'bilder'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'statisch', 'bilder', datei), Buffer.from(await (await fetch(img[1])).arrayBuffer()));
    bild = { src: `/bilder/${datei}`, alt: entities(img[2]), breite: +img[3], hoehe: +img[4] };
  }
  // Nino-Ankerpräfix beibehalten, damit Inhaltsverzeichnis-Links passen; CTA-Block von Nino entfernen
  const roh = body.replace(/<div class="nino-cta">[\s\S]*?<\/div>/g, '').trim();
  speichereArtikel({
    slug, titel, meta_beschreibung: meta, teaser, keyword: '', bereich: '',
    roh_html: roh, bild, status: 'live', erstellt: zeit, erscheint: zeit, veroeffentlicht: zeit,
    issue: null, modell: 'nino-import', kosten_usd: 0, pruefung: [],
  });
  console.log('Importiert:', slug, bild ? '(mit Bild)' : '');
}
