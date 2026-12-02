// Schreibt den nächsten Artikel aus dem Themenplan als Entwurf.
// Aufruf: node scripts/schreiben.mjs [--sofort]   (--sofort: ohne 24-Stunden-Wartezeit, z. B. für den Testartikel)
import Anthropic from '@anthropic-ai/sdk';
import {
  config, leseJson, schreibeJson, alleArtikel, speichereArtikel, slugify, sauberesHtml,
  ohneGedankenstriche, duFormen, aehnlichsterTitel, esc, datumDe, github,
} from './lib.mjs';

const SOFORT = process.argv.includes('--sofort');
const cfg = config();
const client = new Anthropic(); // liest ANTHROPIC_API_KEY

const SYSTEM = `Sie schreiben Fachartikel für den Blog von Mirco Schindewolf, Gründer von 5 LEAD und Coach mit 28 Jahren Führungspraxis.
Zielgruppe: Geschäftsführer, Inhaber, Bereichs- und Betriebsleiter sowie Teamleiter im deutschen Mittelstand und im öffentlichen Bereich, die Veränderungen wie Nachfolge, Fusion, neue Strukturen oder KI-Einführung führen.

Das 5 LEAD System hat fünf Wirkungsbereiche:
- Leadership: Richtung geben und Entscheidungen vertreten.
- Emotion: Wirkung und Reaktionen verstehen, in emotionalen Gesprächen handlungsfähig bleiben.
- Action: Verantwortung und Umsetzung sichern, aus Beschlüssen verbindliche Vereinbarungen machen.
- Direction: Orientierung in Veränderungsphasen geben.
- Identity: Menschen passend entwickeln und mitnehmen, ohne alle gleich zu behandeln.

Schreibregeln, ohne Ausnahme:
- Deutsch, Ansprache immer "Sie". Niemals duzen, auch nicht in Beispielsätzen; in wörtlicher Rede zwischen Kollegen ebenfalls "Sie" verwenden oder indirekt formulieren.
- Keine Gedankenstriche (weder – noch —), auch nicht als Bindestrich mit Leerzeichen. Verwenden Sie Punkt, Komma oder Doppelpunkt.
- Ruhig, klar, praxisnah, ohne Marketing-Superlative, ohne Floskeln wie "In der heutigen schnelllebigen Zeit".
- Konkrete Situationen aus dem Führungsalltag, konkrete Formulierungen und Schritte, die eine Führungskraft morgen anwenden kann.
- Erfinden Sie keine Studien, Statistiken, Zitate oder Quellen. Keine Zahlen, die Sie nicht belegen könnten.
- Das Keyword kommt natürlich im Titel, im ersten Absatz und in mindestens einer Zwischenüberschrift vor.
- Das 5 LEAD System wird höchstens zweimal erwähnt, als Einordnung und nicht als Werbung.
- Länge des Haupttexts: etwa 1.200 bis 1.600 Wörter.
- Links nur auf die unten genannten Seiten von mirco-schindewolf.de, ein bis drei Mal, wo es inhaltlich passt.

HTML in den Feldern "einleitung" und "html": nur <p>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <a href="...">, <blockquote>, <table>, <thead>, <tbody>, <tr>, <th>, <td>. Keine Klassen, keine Stile, keine <h1> oder <h2>.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['titel', 'meta_beschreibung', 'teaser', 'einleitung', 'kernaussagen', 'abschnitte', 'faq', 'bild_suchbegriff', 'bild_alt'],
  properties: {
    titel: { type: 'string', description: 'Höchstens 65 Zeichen, mit Keyword, als konkrete Frage oder Nutzenversprechen.' },
    meta_beschreibung: { type: 'string', description: 'Höchstens 155 Zeichen.' },
    teaser: { type: 'string', description: 'Ein bis zwei Sätze für Übersichtsseiten und RSS, höchstens 220 Zeichen.' },
    einleitung: { type: 'string', description: 'HTML, ein bis zwei Absätze. Der erste Satz beantwortet die Kernfrage direkt.' },
    kernaussagen: { type: 'array', items: { type: 'string' }, description: 'Drei bis fünf kurze Sätze: das Wichtigste in Kürze.' },
    abschnitte: {
      type: 'array',
      description: 'Vier bis sechs Abschnitte.',
      items: {
        type: 'object', additionalProperties: false, required: ['ueberschrift', 'html'],
        properties: {
          ueberschrift: { type: 'string', description: 'Zwischenüberschrift, gern als Frage.' },
          html: { type: 'string' },
        },
      },
    },
    faq: {
      type: 'array',
      description: 'Drei häufige Fragen mit kurzen Antworten (zwei bis vier Sätze, reiner Text).',
      items: {
        type: 'object', additionalProperties: false, required: ['frage', 'antwort'],
        properties: { frage: { type: 'string' }, antwort: { type: 'string' } },
      },
    },
    bild_suchbegriff: { type: 'string', description: 'Englischer Suchbegriff für ein ruhiges, seriöses Stockfoto (2 bis 4 Wörter), z. B. "team meeting office". Keine Personen in Nahaufnahme verlangen.' },
    bild_alt: { type: 'string', description: 'Deutscher Alternativtext für das Bild, beschreibt eine typische Szene zum Thema.' },
  },
};

async function frageClaude(nachricht, schema, maxTokens = cfg.claude.max_tokens) {
  const stream = client.beta.messages.stream({
    model: cfg.claude.modell,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: cfg.claude.effort, format: { type: 'json_schema', schema } },
    system: SYSTEM,
    messages: [{ role: 'user', content: nachricht }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Claude hat die Anfrage abgelehnt: ' + JSON.stringify(msg.stop_details));
  if (msg.stop_reason === 'max_tokens') throw new Error('Antwort wurde abgeschnitten (max_tokens).');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const u = msg.usage;
  // Kosten Claude Sonnet 5.5: 2 $ je Mio. Eingabe-Token, 10 $ je Mio. Ausgabe-Token
  const kosten = (u.input_tokens * 2 + u.output_tokens * 10) / 1e6;
  console.log(`Claude (${msg.model}): ${u.input_tokens} Eingabe-, ${u.output_tokens} Ausgabe-Token, ca. ${kosten.toFixed(3)} $`);
  return { daten: JSON.parse(text), kosten, model: msg.model };
}

async function themenNachfuellen(themen, titel) {
  console.log('Weniger als 5 offene Themen, Claude schlägt neue vor …');
  const schema = {
    type: 'object', additionalProperties: false, required: ['themen'],
    properties: {
      themen: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['keyword', 'winkel', 'bereich'],
          properties: {
            keyword: { type: 'string' }, winkel: { type: 'string' },
            bereich: { type: 'string', enum: ['Leadership', 'Emotion', 'Action', 'Direction', 'Identity'] },
          },
        },
      },
    },
  };
  const bisher = [...titel, ...themen.offen.map((t) => t.keyword), ...themen.erledigt.map((t) => t.keyword)];
  const { daten } = await frageClaude(
    `Schlagen Sie 30 neue Blogthemen vor. Jedes Thema: ein deutsches Suchkeyword (2 bis 5 Wörter, wie Führungskräfte es bei Google eingeben), ein konkreter Blickwinkel und der passende 5 LEAD Bereich. Mischen Sie die Bereiche gleichmäßig. Keine Überschneidung mit diesen bisherigen Themen und Titeln:\n- ${bisher.join('\n- ')}`,
    schema, 16000);
  themen.offen.push(...daten.themen);
}

async function unsplashFoto(suchbegriff, schonGenutzt) {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) { console.log('Kein UNSPLASH_ACCESS_KEY gesetzt, Artikel ohne Foto.'); return null; }
  const utm = 'utm_source=5lead_blog&utm_medium=referral';
  const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(suchbegriff)}&orientation=landscape&per_page=20&content_filter=high`,
    { headers: { authorization: `Client-ID ${key}`, 'accept-version': 'v1' } });
  if (!r.ok) { console.log('Unsplash-Fehler', r.status, await r.text()); return null; }
  const foto = (await r.json()).results.find((p) => !schonGenutzt.has(p.id));
  if (!foto) return null;
  // Unsplash-Richtlinie: Download melden, Bild direkt von Unsplash einbinden, Fotograf nennen.
  await fetch(foto.links.download_location, { headers: { authorization: `Client-ID ${key}` } }).catch(() => {});
  return {
    id: foto.id,
    src: `${foto.urls.raw}&w=1200&h=675&fit=crop&crop=entropy&q=80&fm=jpg`,
    breite: 1200, hoehe: 675,
    fotograf: foto.user.name,
    fotograf_url: `${foto.user.links.html}?${utm}`,
    unsplash_url: `https://unsplash.com/?${utm}`,
  };
}

function issueText(a) {
  const stunden = cfg.freigabe.stunden_bis_veroeffentlichung;
  const kopf = SOFORT
    ? '> Testlauf: Dieser Artikel wurde sofort veröffentlicht.'
    : `> **Dieser Entwurf erscheint automatisch am ${datumDe(a.erscheint)} (in etwa ${stunden} Stunden).**\n>\n` +
      '> • Nichts tun: Der Artikel geht automatisch online.\n' +
      '> • Sofort veröffentlichen: Schreiben Sie unten den Kommentar **freigeben**.\n' +
      '> • Nicht veröffentlichen: Klicken Sie unten auf **Close issue** (Issue schließen).\n' +
      `> • Ändern: Datei \`artikel/${a.slug}.json\` im Repository bearbeiten.`;
  const warn = a.pruefung.length ? `\n\n**Bitte prüfen:** ${a.pruefung.join(' · ')}` : '';
  const bild = a.bild ? `\n\n<img src="${a.bild.src}" width="600" alt="${esc(a.bild.alt)}">` : '';
  return `${kopf}${warn}${bild}\n\n# ${a.titel}\n\n*${esc(a.teaser)}*\n\n` +
    `**Das Wichtigste in Kürze**\n${a.kernaussagen.map((k) => '- ' + k).join('\n')}\n\n${a.einleitung}\n\n` +
    a.abschnitte.map((s) => `## ${s.ueberschrift}\n\n${s.html}`).join('\n\n') +
    `\n\n## Häufige Fragen\n\n${a.faq.map((f) => `**${f.frage}**\n${f.antwort}`).join('\n\n')}` +
    `\n\n---\nKosten dieses Artikels: ca. ${a.kosten_usd.toFixed(2)} $ · Keyword: ${a.keyword}`;
}

async function main() {
  const artikel = alleArtikel();
  const jetzt = new Date();
  if (!SOFORT && artikel.some((a) => a.status === 'entwurf' && new Date(a.erscheint) > jetzt)) {
    console.log('Es wartet bereits ein Entwurf auf Veröffentlichung. Heute wird kein neuer geschrieben.');
    return;
  }
  const themen = leseJson('themen.json');
  const titel = artikel.filter((a) => a.status !== 'verworfen').map((a) => a.titel);
  if (themen.offen.length < 5) await themenNachfuellen(themen, titel);

  const thema = themen.offen[0];
  if (!thema) throw new Error('Keine Themen im Themenplan.');
  console.log('Thema:', thema.keyword);

  let ergebnis, hinweis = '';
  for (let versuch = 1; versuch <= 3; versuch++) {
    ergebnis = await frageClaude(
      `Schreiben Sie einen Blogartikel.\nKeyword: ${thema.keyword}\nBlickwinkel: ${thema.winkel}\nSchwerpunkt im 5 LEAD System: ${thema.bereich}\n\n` +
      `Diese Titel gibt es schon. Ihr Artikel muss ein klar anderes Thema oder einen klar anderen Blickwinkel haben, und der Titel darf keinem davon ähneln:\n- ${titel.join('\n- ') || '(noch keine)'}\n\n` +
      `Erlaubte interne Links:\n${cfg.interne_links.map((l) => `- ${l.url} (${l.thema})`).join('\n')}${hinweis}`,
      SCHEMA);
    const d = ergebnis.daten;
    const slug = slugify(d.titel);
    const nah = aehnlichsterTitel(d.titel, titel);
    if (nah.wert >= 0.5) { hinweis = `\n\nIhr letzter Titelvorschlag "${d.titel}" war zu ähnlich zu "${nah.titel}". Wählen Sie einen anderen Schwerpunkt.`; console.log('Dublette:', hinweis); continue; }
    if (artikel.some((a) => a.slug === slug)) { hinweis = `\n\nDer Titel "${d.titel}" existiert bereits.`; continue; }
    hinweis = null;
    break;
  }
  if (hinweis !== null) throw new Error('Nach drei Versuchen kein eindeutiger Titel. Bitte Themenplan prüfen.');

  const d = ergebnis.daten;
  const a = {
    slug: slugify(d.titel),
    titel: ohneGedankenstriche(d.titel),
    meta_beschreibung: ohneGedankenstriche(d.meta_beschreibung),
    teaser: ohneGedankenstriche(d.teaser),
    keyword: thema.keyword,
    bereich: thema.bereich,
    einleitung: sauberesHtml(d.einleitung),
    kernaussagen: d.kernaussagen.map(ohneGedankenstriche),
    abschnitte: d.abschnitte.map((s) => ({ ueberschrift: ohneGedankenstriche(s.ueberschrift), html: sauberesHtml(s.html) })),
    faq: d.faq.map((f) => ({ frage: ohneGedankenstriche(f.frage), antwort: ohneGedankenstriche(f.antwort) })),
    bild: null,
    status: SOFORT ? 'live' : 'entwurf',
    erstellt: jetzt.toISOString(),
    erscheint: SOFORT ? jetzt.toISOString() : new Date(jetzt.getTime() + cfg.freigabe.stunden_bis_veroeffentlichung * 3600e3).toISOString(),
    veroeffentlicht: SOFORT ? jetzt.toISOString() : null,
    issue: null,
    modell: ergebnis.model,
    kosten_usd: ergebnis.kosten,
    pruefung: [],
  };
  const genutzt = new Set(artikel.map((x) => x.bild && x.bild.id).filter(Boolean));
  const foto = await unsplashFoto(d.bild_suchbegriff, genutzt);
  if (foto) a.bild = { ...foto, alt: ohneGedankenstriche(d.bild_alt) };

  // Hausregeln prüfen
  const gesamt = [a.titel, a.teaser, a.einleitung, ...a.kernaussagen, ...a.abschnitte.map((s) => s.ueberschrift + ' ' + s.html), ...a.faq.map((f) => f.frage + ' ' + f.antwort)].join(' ');
  const du = duFormen(gesamt);
  if (du.length) a.pruefung.push(`Mögliche Du-Form gefunden (${du.join(', ')})`);
  if (/[–—]/.test(gesamt)) a.pruefung.push('Gedankenstrich gefunden');
  if (a.titel.length > 70) a.pruefung.push(`Titel ist lang (${a.titel.length} Zeichen)`);
  const woerter = gesamt.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  if (woerter < 900) a.pruefung.push(`Artikel ist kurz (${woerter} Wörter)`);
  console.log(`Fertig: "${a.titel}" (${woerter} Wörter)${a.pruefung.length ? ' · Prüfen: ' + a.pruefung.join('; ') : ''}`);

  // Freigabe-Issue anlegen (nur in GitHub Actions)
  const zuweisen = cfg.freigabe.github_benutzer_fuer_benachrichtigung;
  const issue = await github('POST', '/issues', {
    title: `${SOFORT ? 'Veröffentlicht' : 'Entwurf'}: ${a.titel}`,
    body: issueText(a),
    ...(zuweisen ? { assignees: [zuweisen] } : {}),
  }).catch((e) => { console.log('Issue konnte nicht angelegt werden:', e.message); return null; });
  if (issue) {
    a.issue = issue.number;
    if (SOFORT) await github('PATCH', `/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' }).catch(() => {});
  }

  speichereArtikel(a);
  themen.offen.shift();
  themen.erledigt.push({ ...thema, slug: a.slug, datum: jetzt.toISOString().slice(0, 10) });
  schreibeJson('themen.json', themen);
}

main().catch((e) => { console.error(e); process.exit(1); });
