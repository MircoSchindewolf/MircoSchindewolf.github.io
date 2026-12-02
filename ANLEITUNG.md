# Eigener Tagesblog: Anleitung

Dieser Ordner ersetzt Nino SEO. Jeden Morgen schreibt Claude einen Fachartikel, GitHub veröffentlicht ihn auf
`blog.mirco-schindewolf.de`, und die Blog-Seite auf mirco-schindewolf.de zeigt ihn automatisch an (über `rss.xml`).

## So läuft ein Tag

1. **Morgens gegen 6:15 Uhr** veröffentlicht GitHub den Entwurf vom Vortag und schreibt einen neuen.
2. Sie bekommen eine **E-Mail von GitHub** mit dem neuen Entwurf (Betreff „Entwurf: …“).
3. Sie haben **24 Stunden** Zeit:
   - **Nichts tun:** Der Artikel erscheint am nächsten Morgen automatisch.
   - **Sofort veröffentlichen:** Im Issue den Kommentar `freigeben` schreiben.
   - **Nicht veröffentlichen:** Im Issue unten auf **Close issue** klicken.
   - **Text ändern:** Auf GitHub die Datei `artikel/<name>.json` öffnen, Stift-Symbol, ändern, „Commit changes“.

## Themen steuern

In `themen.json` steht der Themenplan. Das oberste Thema unter `"offen"` kommt als Nächstes dran. Sie können Themen
ergänzen, löschen oder umsortieren (auf GitHub: Datei öffnen, Stift-Symbol). Wenn weniger als 5 Themen offen sind,
schlägt Claude automatisch 30 neue vor. Titel, die bisherigen Artikeln zu ähnlich sind, werden automatisch abgelehnt.

## Kosten

- Claude Sonnet 5.5: etwa 0,10 bis 0,20 $ pro Artikel (wird im Issue angezeigt), also ca. 3 bis 6 € im Monat.
- GitHub und Unsplash: kostenlos.
- Guthaben aufladen unter https://console.anthropic.com → Billing. Tipp: dort ein Monatslimit setzen.

## Einmalige Einrichtung

### 1. GitHub-Konto
Unter https://github.com/signup ein kostenloses Konto anlegen. Merken Sie sich Ihren Benutzernamen.

### 2. Repository anlegen
Auf GitHub oben rechts **+** → **New repository**.
- Repository name: `<IhrBenutzername>.github.io` (genau so, mit Ihrem Benutzernamen)
- **Public** auswählen
- Nichts weiter ankreuzen, **Create repository**.

### 3. Dateien hochladen
Macht Claude für Sie (`git push`). Beim ersten Mal öffnet sich ein Browserfenster zur GitHub-Anmeldung.

### 4. Schlüssel hinterlegen
Im Repository: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.

| Name | Wert | Woher |
|---|---|---|
| `ANTHROPIC_API_KEY` | beginnt mit `sk-ant-` | https://console.anthropic.com → API Keys → Create Key (vorher unter Billing Guthaben aufladen, z. B. 10 $) |
| `UNSPLASH_ACCESS_KEY` | „Access Key“ | https://unsplash.com/developers → Your apps → New Application → Access Key |

Geben Sie diese Schlüssel nur dort bei GitHub ein, nirgendwo sonst.

### 5. GitHub Pages einschalten
**Settings** → **Pages** → bei „Source“ **GitHub Actions** wählen.

### 6. Testartikel
**Actions** → links **Täglicher Blogartikel** → rechts **Run workflow** → Modus `sofort-veroeffentlichen` → **Run workflow**.
Nach etwa 3 Minuten ist der Artikel unter `https://<IhrBenutzername>.github.io/` sichtbar.

### 7. Umzug der Adresse (erst nach erfolgreichem Test)
1. Bei STRATO: Domainverwaltung → `mirco-schindewolf.de` → Subdomain `blog` → DNS → **CNAME** ändern von
   `hosted.trynino.com` auf `<IhrBenutzername>.github.io`.
2. Bei GitHub: **Settings** → **Pages** → **Custom domain**: `blog.mirco-schindewolf.de` → Save.
   Sobald der Haken grün ist: **Enforce HTTPS** ankreuzen (kann bis zu einer Stunde dauern).
3. Prüfen: https://mirco-schindewolf.de/blog/ zeigt die Artikel.
4. **Nino erst kündigen, wenn das mehrere Tage zuverlässig läuft.**

## Wenn etwas nicht klappt

- GitHub schickt bei einem Fehler eine E-Mail („Run failed“). Unter **Actions** sehen Sie, welcher Schritt fehlschlug.
- Häufigste Ursache: Guthaben bei Anthropic aufgebraucht. Aufladen, dann **Run workflow** mit Modus `normal`.
- Ohne Unsplash-Schlüssel erscheinen Artikel einfach ohne Foto.
- Ein öffentliches Repository ist nötig für kostenloses Hosting. Entwürfe sind dort vor der Veröffentlichung einsehbar,
  aber nirgends verlinkt.

## Technik (für Entwickler)

- `scripts/schreiben.mjs`: Thema wählen, Claude (Structured Output), Dublettenprüfung, Unsplash, Freigabe-Issue
- `scripts/freigabe.mjs`: fällige Entwürfe veröffentlichen, geschlossene Issues verwerfen
- `scripts/bauen.mjs`: `_site/` mit Artikelseiten (`article > h1, figure.nb-hero, div.nb-body`), `rss.xml`, `sitemap.xml`
- `scripts/import-nino.mjs`: einmalige Übernahme der Nino-Artikel (vor dem DNS-Umzug erneut ausführen)
- `.github/workflows/taeglich.yml`: täglicher Ablauf; Repository-Variable `SITE_URL` überschreibt die Adresse für Tests
- GitHub Pages sendet `Access-Control-Allow-Origin: *` für alle Dateien, das braucht die Leseansicht der Website.
