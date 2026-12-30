# Rom for rom på egen server

Appen er én Node-server pluss en PostgreSQL-database. Den trenger ingen Lovable-tjenester i drift.

## Dette trengs

- Node.js 22 og Bun (eller npm) for å bygge
- PostgreSQL 14 eller nyere (valgfritt, se under)
- En nettadresse med HTTPS foran serveren (for eksempel Caddy eller nginx). «Legg til på hjemskjerm» og varsler krever HTTPS.

## Bygg og start

```bash
git clone <repoet> rom-for-rom && cd rom-for-rom
bun install
NITRO_PRESET=node-server bun run build
DATABASE_URL=postgres://bruker:passord@localhost:5432/romforrom PORT=3000 node .output/server/index.mjs
```

Tabellene opprettes automatisk ved første oppstart. Oppdatering: `git pull`, bygg på nytt og start serveren på nytt.

## Innstillinger (miljøvariabler)

| Navn | Påkrevd | Forklaring |
| --- | --- | --- |
| `DATABASE_URL` | Nei | Adresse til PostgreSQL. Uten denne lagres alt i en innebygd database i mappen `DATA_DIR`. |
| `DATA_DIR` | Nei | Mappe for den innebygde databasen. Sett denne til en mappe som tas vare på, f.eks. `/var/lib/rom-for-rom`. Standard er `/tmp/rom-for-rom-data`, som forsvinner ved omstart av maskinen. |
| `PORT`, `HOST` | Nei | Port og adresse serveren lytter på (standard 3000). |
| `AI_API_KEY` | Nei | Nøkkel for automatisk lesing av plantegning. Uten nøkkel tegnes rommene inn for hånd. |
| `AI_BASE_URL` | Nei | OpenAI-kompatibel adresse. Standard er Google Gemini: `https://generativelanguage.googleapis.com/v1beta/openai`. |
| `AI_MODEL` | Nei | Modell med bildestøtte. Standard `gemini-3.5-flash-lite`. |
| `AI_SCAN_DEBUG` | Nei | Sett til `1` midlertidig for å logge råsvaret fra plantegningslesing på serveren. Kan inneholde romnavn og koordinater; slå av etter feilsøking. |
| `ADMIN_PASSWORD` | Nei | Passord (minst 12 tegn) til administratorsiden på `/admin`. Uten dette er siden stengt. Der lages AI-koder, og du ser statistikk og boliger. |
| `MASTER_CODE` | Nei | Valgfri fast kode (minst 12 tegn) som gir en bolig ubegrenset AI-lesing. Hver bolig får én AI-lesing uten kode; ellers brukes AI-koder laget på `/admin`. |
| `VAPID_SUBJECT` | Anbefalt | Kontaktadresse for varsler, f.eks. `mailto:deg@eksempel.no`. |

Nøklene for varsler lages automatisk første gang og lagres i databasen.

Plantegningslesing ber modellen om `[x,y]`-koordinater fra 0 til 1000 over hele bildet og omregner dem til prosent for visning. Romforslag må kontrolleres før lagring; AI kan fremdeles plassere hjørner feil. Etter oppdatering må plantegningen skannes på nytt for å få nye koordinater; eksisterende lagrede rom endres ikke automatisk.

## Administrasjon og personvern

`/admin` viser bare tall: antall boliger, medlemmer, gjøremål, filer og AI-lesinger, og per bolig navn, opprettelsesdato og antall. Den viser aldri medlemsnavn, innhold eller filer, og appen sporer ikke besøkende. IP-adresser brukes bare til å begrense feil kodeforsøk og slettes etter ett døgn. «Slett bolig» fjerner boligen med alle medlemmer, filer og data.

## Proxy

Send all trafikk til Node-serveren (ikke bruk statisk `try_files`), og tillat opplastinger på 15 MB. Eksempel med Caddy:

```
oppuss.eksempel.no {
  reverse_proxy localhost:3000
}
```

## Sikkerhetskopi

Bilder og filer ligger i databasen sammen med alt annet, så én sikkerhetskopi av databasen (`pg_dump`) dekker alt.

## Varsler

1. Åpne appen på telefonen via HTTPS-adressen.
2. Legg den til på hjemskjermen (iPhone: Del → «Legg til på Hjem-skjerm», iOS 16.4 eller nyere).
3. Åpne appen fra hjemskjermen og svar «Ja» på spørsmålet om varsler.
