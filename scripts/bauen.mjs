// Baut die statische Blog-Seite nach _site/: Artikelseiten, Übersicht, rss.xml, sitemap.xml.
// Format und HTML-Struktur entsprechen dem bisherigen Nino-Blog, damit die Leseansicht auf
// mirco-schindewolf.de/blog/?artikel=<slug> unverändert funktioniert.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config, alleArtikel, esc, slugify, datumDe } from './lib.mjs';

const cfg = config();
const S = cfg.seite;
const OUT = path.join(ROOT, '_site');
const BASE = (process.env.SITE_URL || S.url).replace(/\/$/, '');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'statisch'), OUT, { recursive: true });

const live = alleArtikel()
  .filter((a) => a.status === 'live')
  .sort((a, b) => new Date(b.veroeffentlicht) - new Date(a.veroeffentlicht));

const bildUrl = (src) => (/^https?:/.test(src) ? src : BASE + src);

function kopf({ titel, beschreibung, url, bild, typ = 'website', extra = '' }) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titel)}</title>
<meta name="description" content="${esc(beschreibung)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${typ}">
<meta property="og:title" content="${esc(titel)}">
<meta property="og:description" content="${esc(beschreibung)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="${esc(S.autor)}">
${bild ? `<meta property="og:image" content="${esc(bild)}">\n` : ''}<link rel="alternate" type="application/rss+xml" title="${esc(S.autor)}" href="/rss.xml">
<link rel="stylesheet" href="/style.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${extra}</head>
<body>
<header class="nb-top"><div class="nb-wrap nb-bar"><a class="nb-brand" href="/"><span>${esc(S.autor)}</span><small>Blog</small></a><a class="nb-site" href="${S.hauptseite}">mirco-schindewolf.de</a></div></header>
`;
}

const fuss = `<footer class="nb-foot"><div class="nb-wrap"><span>© ${new Date().getFullYear()} ${esc(S.autor)} · 5 LEAD</span><a href="${S.impressum}">Impressum</a><a href="${S.datenschutz}">Datenschutz</a><a href="/rss.xml">RSS</a></div></footer>
</body>
</html>
`;

function artikelKoerper(a) {
  if (a.roh_html) return a.roh_html; // importierte Artikel (z. B. von Nino)
  const ids = a.abschnitte.map((s) => 'a-' + slugify(s.ueberschrift));
  return a.einleitung +
    `\n<div class="nino-takeaways"><p>Das Wichtigste in Kürze</p><ul>${a.kernaussagen.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>` +
    `\n<nav class="nino-toc"><p>Inhalt</p><ol>${a.abschnitte.map((s, i) => `<li><a href="#${ids[i]}">${esc(s.ueberschrift)}</a></li>`).join('')}</ol></nav>` +
    a.abschnitte.map((s, i) => `\n<h2 id="${ids[i]}">${esc(s.ueberschrift)}</h2>\n${s.html}`).join('') +
    (a.faq?.length ? `\n<section class="nino-faq"><h2 id="a-haeufige-fragen">Häufige Fragen</h2>${a.faq.map((f) => `<details><summary>${esc(f.frage)}</summary><div><p>${esc(f.antwort)}</p></div></details>`).join('')}</section>` : '');
}

function artikelSeite(a) {
  const url = `${BASE}/${a.slug}`;
  const bild = a.bild ? bildUrl(a.bild.src) : null;
  const ld = [{
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.titel, description: a.meta_beschreibung,
    datePublished: a.veroeffentlicht, dateModified: a.veroeffentlicht, mainEntityOfPage: url,
    ...(bild ? { image: bild } : {}),
    author: { '@type': 'Person', name: S.autor, url: S.hauptseite },
    publisher: { '@type': 'Organization', name: '5 LEAD', url: S.hauptseite },
  }];
  if (a.faq?.length) ld.push({
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: a.faq.map((f) => ({ '@type': 'Question', name: f.frage, acceptedAnswer: { '@type': 'Answer', text: f.antwort } })),
  });
  const credit = a.bild?.fotograf
    ? `<figcaption>Foto: <a href="${esc(a.bild.fotograf_url)}">${esc(a.bild.fotograf)}</a> auf <a href="${esc(a.bild.unsplash_url)}">Unsplash</a></figcaption>` : '';
  return kopf({
    titel: `${a.titel} | ${S.autor}`, beschreibung: a.meta_beschreibung, url, bild, typ: 'article',
    extra: `<meta property="article:published_time" content="${a.veroeffentlicht}">\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n`,
  }) + `<main class="nb-wrap">
<article class="nb-article">
<p class="nb-meta"><time datetime="${a.veroeffentlicht}">${datumDe(a.veroeffentlicht)}</time></p>
<h1>${esc(a.titel)}</h1>
${bild ? `<figure class="nb-hero"><img src="${esc(bild)}" alt="${esc(a.bild.alt)}" width="${a.bild.breite || 1200}" height="${a.bild.hoehe || 675}">${credit}</figure>\n` : ''}<div class="nb-body">
${artikelKoerper(a)}
</div>
</article>
<aside class="nb-cta"><p class="nb-eyebrow">Ihr nächster Schritt</p><p class="nb-cta-title">Wo verliert Ihre Führung gerade an Wirkung?</p><p>Der kostenlose 5 LEAD Quickcheck zeigt es Ihnen in etwa acht Minuten.</p><a class="nb-btn" href="https://mirco-schindewolf.de/quickcheck/">Quickcheck starten</a></aside>
<p><a class="nb-back" href="/">← Alle Artikel</a></p>
</main>
` + fuss;
}

for (const a of live) fs.writeFileSync(path.join(OUT, a.slug + '.html'), artikelSeite(a), 'utf8');

// Übersicht
fs.writeFileSync(path.join(OUT, 'index.html'), kopf({
  titel: `Blog | ${S.autor}`, beschreibung: 'Artikel und Ratgeber von Mirco Schindewolf zu Führung im Mittelstand.', url: BASE + '/',
}) + `<main class="nb-wrap">
<h1 class="nb-list-title">Führung im Mittelstand</h1>
<p class="nb-lead">Jeden Tag ein neuer Beitrag zu einer konkreten Führungsfrage.</p>
<ul class="nb-list">
${live.map((a) => `<li><a href="/${a.slug}"><time datetime="${a.veroeffentlicht}">${datumDe(a.veroeffentlicht)}</time><span class="nb-list-h">${esc(a.titel)}</span><span class="nb-list-t">${esc(a.teaser)}</span></a></li>`).join('\n')}
</ul>
</main>
` + fuss, 'utf8');

// RSS (gleiches Format wie bisher bei Nino: title, link, guid, pubDate, description)
const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${esc(S.titel)}</title><link>${BASE}/</link><description>${esc(S.beschreibung)}</description><language>de</language><atom:link href="${BASE}/rss.xml" rel="self" type="application/rss+xml"/>
${live.slice(0, 30).map((a) => `<item><title>${esc(a.titel)}</title><link>${BASE}/${a.slug}</link><guid isPermaLink="true">${BASE}/${a.slug}</guid><pubDate>${new Date(a.veroeffentlicht).toUTCString()}</pubDate><description>${esc(a.teaser)}</description></item>`).join('\n')}
</channel></rss>
`;
fs.writeFileSync(path.join(OUT, 'rss.xml'), rss, 'utf8');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${BASE}/</loc>${live[0] ? `<lastmod>${live[0].veroeffentlicht}</lastmod>` : ''}</url>
${live.map((a) => `<url><loc>${BASE}/${a.slug}</loc><lastmod>${a.veroeffentlicht}</lastmod></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap, 'utf8');
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`, 'utf8');
if (!process.env.SITE_URL) fs.writeFileSync(path.join(OUT, 'CNAME'), new URL(S.url).host + '\n', 'utf8');
fs.writeFileSync(path.join(OUT, '404.html'), kopf({ titel: 'Seite nicht gefunden', beschreibung: 'Diese Seite gibt es nicht.', url: BASE + '/' }) +
  `<main class="nb-wrap"><h1 class="nb-list-title">Diese Seite gibt es nicht.</h1><p><a class="nb-back" href="/">← Zu allen Artikeln</a></p></main>\n` + fuss, 'utf8');

console.log(`Gebaut: ${live.length} Artikel nach _site/ (${BASE})`);
