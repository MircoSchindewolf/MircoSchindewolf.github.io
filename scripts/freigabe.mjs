// Veröffentlicht fällige Entwürfe, sofern das Freigabe-Issue nicht geschlossen wurde.
// Aufruf: node scripts/freigabe.mjs [--jetzt <issue-nummer>]
//   ohne Argument: alle Entwürfe, deren Termin erreicht ist (mit 2 Stunden Spielraum für verspätete Läufe)
//   --jetzt N: den Entwurf zu Issue N sofort veröffentlichen (Kommentar "freigeben")
import { alleArtikel, speichereArtikel, github, datumDe } from './lib.mjs';

const i = process.argv.indexOf('--jetzt');
const sofortIssue = i > -1 ? Number(process.argv[i + 1]) : null;
const grenze = Date.now() + 2 * 3600e3;

for (const a of alleArtikel().filter((x) => x.status === 'entwurf')) {
  const faellig = sofortIssue ? a.issue === sofortIssue : new Date(a.erscheint).getTime() <= grenze;
  if (!faellig) continue;

  let issue = null;
  if (a.issue) issue = await github('GET', `/issues/${a.issue}`).catch((e) => { console.log(e.message); return null; });

  if (issue && issue.state === 'closed') {
    a.status = 'verworfen';
    console.log(`Verworfen (Issue #${a.issue} wurde geschlossen): ${a.titel}`);
    speichereArtikel(a);
    continue;
  }
  if (a.issue && !issue && process.env.GITHUB_TOKEN) {
    console.log(`Issue #${a.issue} nicht lesbar, Veröffentlichung von "${a.titel}" wird auf den nächsten Lauf verschoben.`);
    continue;
  }

  const jetzt = new Date().toISOString();
  a.status = 'live';
  a.veroeffentlicht = jetzt;
  speichereArtikel(a);
  console.log(`Veröffentlicht: ${a.titel}`);
  if (issue) {
    await github('POST', `/issues/${a.issue}/comments`, {
      body: `Veröffentlicht am ${datumDe(jetzt)}: https://mirco-schindewolf.de/blog/?artikel=${a.slug}`,
    }).catch(() => {});
    await github('PATCH', `/issues/${a.issue}`, {
      title: `Veröffentlicht: ${a.titel}`, state: 'closed', state_reason: 'completed',
    }).catch(() => {});
  }
}
