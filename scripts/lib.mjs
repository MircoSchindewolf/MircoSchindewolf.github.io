// Gemeinsame Hilfsfunktionen für schreiben, freigabe und bauen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ARTIKEL_DIR = path.join(ROOT, 'artikel');

export const leseJson = (datei) => JSON.parse(fs.readFileSync(path.join(ROOT, datei), 'utf8'));
export const schreibeJson = (datei, daten) =>
  fs.writeFileSync(path.join(ROOT, datei), JSON.stringify(daten, null, 2) + '\n', 'utf8');

export const config = () => leseJson('config.json');

export function alleArtikel() {
  if (!fs.existsSync(ARTIKEL_DIR)) return [];
  return fs.readdirSync(ARTIKEL_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(ARTIKEL_DIR, f), 'utf8')));
}

export function speichereArtikel(a) {
  fs.mkdirSync(ARTIKEL_DIR, { recursive: true });
  fs.writeFileSync(path.join(ARTIKEL_DIR, a.slug + '.json'), JSON.stringify(a, null, 2) + '\n', 'utf8');
}

export const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function slugify(s) {
  return String(s).toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
}

// Hausregel: keine Gedankenstriche. Zahlenbereiche werden zu "bis", alles andere zu einem Komma.
export function ohneGedankenstriche(s) {
  return String(s ?? '')
    .replace(/(\d)\s*[–—]\s*(\d)/g, '$1 bis $2')
    .replace(/\s+[–—-]\s+/g, ', ')
    .replace(/[–—]/g, ', ')
    .replace(/,\s*,/g, ',')
    .replace(/,\s*([.!?:;])/g, '$1');
}

// Wörter, die auf die Du-Form hinweisen (Hausregel: Ansprache "Sie").
export function duFormen(text) {
  const t = String(text).replace(/<[^>]+>/g, ' ');
  const treffer = t.match(/(?<![\p{L}])(du|dich|dir|dein|deine|deinen|deinem|deiner|deines)(?![\p{L}])/giu) || [];
  return [...new Set(treffer.map((w) => w.toLowerCase()))];
}

// Erlaubtes HTML im Artikeltext. Alles andere wird entfernt, Attribute nur href an Links.
const ERLAUBT = new Set(['p', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'a', 'blockquote',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'span']);
const LINK_OK = /^https:\/\/(www\.)?mirco-schindewolf\.de(\/|$)/;

export function sauberesHtml(html) {
  const stapel = [];
  let out = String(html ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|form)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (m, tag, attrs) => {
      tag = tag.toLowerCase();
      const zu = m.startsWith('</');
      if (tag === 'a') {
        if (zu) return '</' + (stapel.pop() || 'a') + '>';
        const href = (attrs.match(/href\s*=\s*"([^"]*)"/i) || attrs.match(/href\s*=\s*'([^']*)'/i) || [])[1];
        if (href && LINK_OK.test(href)) { stapel.push('a'); return `<a href="${esc(href)}">`; }
        stapel.push('span'); return '<span>';
      }
      if (!ERLAUBT.has(tag)) return '';
      if (tag === 'br') return '<br>';
      return zu ? `</${tag}>` : `<${tag}>`;
    });
  // Text außerhalb von Tags von Gedankenstrichen befreien
  out = out.replace(/>([^<]+)</g, (m, t) => '>' + ohneGedankenstriche(t) + '<');
  return out.trim();
}

// Dublettenprüfung: Ähnlichkeit zweier Titel über Wortstämme (Jaccard).
const STOPP = new Set(['der', 'die', 'das', 'und', 'oder', 'wie', 'sie', 'ihr', 'ihre', 'ihren', 'im', 'in', 'mit',
  'fuer', 'für', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'zu', 'zum', 'zur', 'von', 'auf', 'was', 'warum',
  'so', 'ohne', 'als', 'bei', 'nicht', 'ist', 'sind', 'es', 'wenn', 'dass', 'aus', 'an', 'am', 'leitfaden',
  'praxis', 'tipps', 'fuehrungskraefte', 'führungskräfte', 'fuehrungskraft', 'führungskraft']);
const stamm = (w) => slugify(w).slice(0, 6);
export function woerter(titel) {
  return new Set(String(titel).toLowerCase().split(/[^a-zäöüß0-9]+/)
    .filter((w) => w.length > 2 && !STOPP.has(w)).map(stamm));
}
export function aehnlichkeit(a, b) {
  const A = woerter(a), B = woerter(b);
  if (!A.size || !B.size) return 0;
  let gemeinsam = 0;
  for (const w of A) if (B.has(w)) gemeinsam++;
  return gemeinsam / (A.size + B.size - gemeinsam);
}
export function aehnlichsterTitel(titel, liste) {
  let best = { titel: null, wert: 0 };
  for (const t of liste) {
    const w = aehnlichkeit(titel, t);
    if (w > best.wert) best = { titel: t, wert: w };
  }
  return best;
}

export const datumDe = (iso) => new Date(iso).toLocaleDateString('de-DE',
  { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });

// GitHub REST (nur in GitHub Actions verfügbar: GITHUB_TOKEN und GITHUB_REPOSITORY)
export async function github(methode, pfad, body) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) return null;
  const r = await fetch(`https://api.github.com/repos/${repo}${pfad}`, {
    method: methode,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`GitHub ${methode} ${pfad}: ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}
