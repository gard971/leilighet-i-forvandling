# Rom for rom – oppussingsplanlegger for leiligheten

En nettapp laget for mobil, som legges til på hjemskjermen på iPhone og Android og oppfører seg som en vanlig app: eget ikon, fullskjerm og varsler. Én bolig, delt av alle i husstanden. All tekst på norsk.

Appen heter "Rom for rom", og det er navnet som vises under ikonet på hjemskjermen.

Appen får et eget, spesiallaget ikon som passer til navnet (en enkel plantegning-figur), brukt både som ikon på hjemskjermen og i nettleserfanen. Standardikonet fra Lovable brukes ikke.

## Innlogging – så enkelt som mulig

- Ingen e-post og ingen passord å huske. Husstanden har én felles kode; første gang på en ny telefon skriver du koden (eller åpner invitasjonslenken) og velger navnet ditt.
- Dere forblir innlogget på telefonen, så det gjøres i praksis én gang.
- Den første som åpner appen oppretter boligen og får koden. De andre blir med via en invitasjonslenke som deles fra appen.
- Hver person har navn og en farge/initialer, slik at man ser hvem som har lagt inn hva.

## Navigasjon

Fane-linje nederst, som i en vanlig mobilapp:

```text
[ Gjøremål ]  [ Drøfting ]  [ Plantegning ]  [ Handleliste ]  [ Mer ]
```

"Mer" inneholder rom, medlemmer, invitasjon og varselinnstillinger.

## Gjøremål

- Legg til gjøremål med tekst, tilknyttet rom og valgfritt bilde (ta bilde direkte med kamera eller velg fra bildebiblioteket).
- Huk av som ferdig. Ferdige samles nederst.
- Filtrer på rom, eller vis alt gruppert per rom.
- Trykk på et gjøremål for å se bildet stort, redigere eller slette.

## Drøfting

Bygget rundt temaer, slik at hver avgjørelse får sin egen tråd:

- Et tema har tittel ("Sofa til stua", "Farge på kjøkkenvegg"), kategori (møbler, farger, løsninger, annet) og valgfritt rom.
- Inne i temaet legger man inn forslag: bilde eller fil, lenke til nettbutikk, pris og en kort kommentar.
- Alle kan gi tommel opp på forslag og skrive kommentarer i tråden under.
- Bilder og filer (PDF, tegninger, tilbud) kan lastes opp både på forslag og i kommentarer.
- Et forslag kan markeres som "Valgt". Temaet blir da merket som avgjort, og forslaget kan sendes rett til handlelisten med ett trykk.
- Oversikten viser åpne temaer først og avgjorte under.

## Plantegning

1. Last opp et bilde eller en PDF av plantegningen.
2. Tegningen leses automatisk, og appen foreslår rommene den finner, med navn og omtrentlig plassering.
3. Dere får en gjennomgang der dere kan rette navn, fjerne feil, legge til rom som mangler og justere området for hvert rom, før rommene opprettes.
4. Etterpå er plantegningen trykkbar: hvert rom er et markert felt med navn og antall åpne gjøremål. Trykk på et rom for å se gjøremål, drøftinger og handlelistevarer for rommet, og legge til nye derfra.
5. Tegningen kan zoomes og flyttes med fingrene.

Rom kan også opprettes og redigeres for hånd under "Mer", slik at appen kan brukes før plantegningen er lastet opp.

Forbehold: automatisk lesing av plantegninger treffer godt på tydelige tegninger med romnavn, men plasseringen av feltene blir omtrentlig og må ofte justeres litt i gjennomgangen.

## Handleliste

- Vare med navn, antall, valgfritt rom, butikk, anslått pris, lenke og notat.
- Huk av når varen er kjøpt. Kjøpte varer flyttes til en egen del nederst.
- Vis gruppert etter butikk (praktisk i butikken) eller etter rom.
- Sum av anslått pris for det som gjenstår og det som er kjøpt, slik at dere får en enkel budsjettoversikt.
- Varer som kommer fra et valgt forslag i Drøfting får med seg bilde, pris og lenke.
- Listen oppdateres direkte hos alle, slik at to personer kan handle samtidig uten å kjøpe det samme.

## Varsler

Varsler sendes til de andre i husstanden, aldri til den som utførte handlingen:

- Nytt gjøremål lagt til, og gjøremål fullført
- Nytt drøftingstema, nytt forslag og ny kommentar i et tema
- Et forslag er valgt (tema avgjort)
- Nye varer på handlelisten (samlet i ett varsel når flere legges til på rad)

Trykk på et varsel åpner riktig sted i appen. Hver person kan skru av og på varseltyper under "Mer".

Viktig om varsler på iPhone: de fungerer bare når appen er lagt til på hjemskjermen (iOS 16.4 eller nyere) og åpnet derfra. Appen viser en kort veiledning for dette første gang.

## Dette trenger jeg fra dere underveis

- Ingen ekstra konto eller tjeneste. Varslene er vanlige push-varsler som sendes rett fra appen, og appen skal ikke i App Store, TestFlight eller Google Play.
- Appen må ligge på deres egen server før varsler kan testes; de fungerer ikke i forhåndsvisningen. Første gang appen åpnes fra hjemskjermen dukker det opp en pop-up som spør om dere vil ha varsler. Ett trykk på "Ja" der åpner telefonens eget tillatelsesspørsmål (telefonen krever dette ene trykket). Sier dere nei, kan det skrus på senere under "Mer".
- En server dere drifter selv (for eksempel Oracle) med en nettadresse som har HTTPS. Både "legg til på hjemskjerm" og varsler krever HTTPS.
- En PostgreSQL-database. For at forhåndsvisningen her skal virke mens jeg bygger, trenger jeg en databaseadresse som kan nås fra internett; den legges inn som en hemmelighet, ikke i chatten.
- En nøkkel fra en AI-leverandør (for eksempel Google Gemini eller OpenAI) for automatisk lesing av plantegningen. Den betales direkte til leverandøren og brukes bare når en plantegning leses.

## Byggerekkefølge

1. Grunnmur: app, bekrefte at databasekoblingen virker i forhåndsvisningen, innlogging med kode, bolig og invitasjon, fane-navigasjon, hjemskjerm-ikon
2. Rom og gjøremål med bilder
3. Handleliste
4. Drøfting med forslag, kommentarer og filer
5. Plantegning: opplasting, automatisk lesing, gjennomgang og trykkbare rom
6. Varsler og varselinnstillinger
7. Egen drift: oppskrift for å bygge, starte og oppdatere appen på deres server, med databaseoppsett

## Tekniske detaljer

- TanStack Start-nettapp uten Lovable Cloud og uten andre Lovable-tjenester i drift. Den bygges som én frittstående Node-server (Node 22, `NITRO_PRESET=node-server`, startes med `node .output/server/index.mjs`) som dere kjører selv, for eksempel på en gratis Oracle-maskin bak en HTTPS-proxy. Database er vanlig PostgreSQL via én tilkoblingsadresse (`DATABASE_URL`).
- Innlogging bygges i appen: felles husstandskode på minst 12 tegn (genereres, lagres hashet), kontrollert på serveren med grense for antall forsøk, og kryptert økt i informasjonskapsel med lang varighet. Navnet er bare en merkelapp for hvem som gjorde hva. Bytte av kode logger ut alle. Tabeller: `homes`, `members`, `sessions`. All tilgang til data går gjennom serverfunksjoner som krever gyldig økt.
- Data: `rooms` (navn, farge, polygon i prosentkoordinater, plantegning), `floorplans`, `tasks`, `discussion_topics`, `discussion_proposals`, `proposal_votes`, `discussion_comments`, `attachments`, `shopping_items`, `notification_prefs`.
- Filer: lagres i en mappe på serveren (`UPLOAD_DIR`) og hentes gjennom serveren for innloggede. Bilder skaleres ned på telefonen før opplasting.
- Plantegning: serverfunksjon sender bildet til en bildemodell hos en AI-leverandør med deres egen nøkkel (ikke via Lovable, siden det ikke kan forutsettes å virke utenfor Lovable), med strukturert svar (romnavn + polygon). PDF gjøres om til bilde først. Rom tegnes som SVG-lag over bildet, med knipe-zoom og panorering. Uten nøkkel fungerer alt annet, og rom tegnes inn for hånd.
- Hjemskjerm: manifest og ikoner, `display: standalone`, uten offline-buffer. Ikonet genereres og legges inn som favicon, `apple-touch-icon` og manifest-ikoner (192, 512 og maskerbar); standard favicon fjernes.
- Varsler: standard Web Push (VAPID) uten tredjepartstjeneste. Nøkkelpar genereres og lagres som hemmelighet; den offentlige nøkkelen brukes i nettleseren. En egen, liten varsel-service-worker (kun `push` og `notificationclick`, ingen mellomlagring av appen) registreres bare i den publiserte appen. Abonnementer lagres i `push_subscriptions` per bruker og enhet. Serverfunksjoner sender til øvrige medlemmer, filtrert på `notification_prefs`, og sletter utløpte abonnementer (404/410). Handlelistevarsler samles med kort forsinkelse. Første byggesteg for varsler er å bekrefte at sendingen kjører i appens servermiljø. Pop-up-en vises når appen kjører som hjemskjerm-app (`display-mode: standalone`), tillatelse ikke er avklart og den ikke er vist før på enheten.
- Direkte oppdatering av handleliste, gjøremål og kommentarer via en åpen strøm fra serveren (SSE), med jevnlig henting som reserve.
- Tester for reglene: varsler går ikke til den som handlet, avskrudde varseltyper sendes ikke, og summene i handlelisten.

## Valgfrie ideer (ikke med nå)

- Ansvarlig person og frist på gjøremål, med påminnelsesvarsel
- Budsjett per rom
- Fremdrift per rom vist som farge på plantegningen
- Flere boliger
