# Rom for rom – oppussingsplanlegger for leiligheten

En nettapp laget for mobil, som legges til på hjemskjermen på iPhone og Android og oppfører seg som en vanlig app: eget ikon, fullskjerm og varsler. Én bolig, delt av alle i husstanden. All tekst på norsk.

Appen heter "Rom for rom", og det er navnet som vises under ikonet på hjemskjermen.

## Innlogging – så enkelt som mulig

- Ingen passord. Logg inn med Google-knapp, eller få en lenke på e-post og trykk på den.
- Dere forblir innlogget på telefonen, så det gjøres i praksis én gang.
- Den første som logger inn oppretter boligen. De andre blir med via en invitasjonslenke som deles fra appen.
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
- Appen må publiseres før varsler kan testes, og hver person må legge den til på hjemskjermen og trykke "Skru på varsler" én gang. Varsler fungerer ikke i forhåndsvisningen.

## Byggerekkefølge

1. Grunnmur: app, innlogging, bolig og invitasjon, fane-navigasjon, hjemskjerm-ikon
2. Rom og gjøremål med bilder
3. Handleliste
4. Drøfting med forslag, kommentarer og filer
5. Plantegning: opplasting, automatisk lesing, gjennomgang og trykkbare rom
6. Varsler og varselinnstillinger

## Tekniske detaljer

- TanStack Start-nettapp med Lovable Cloud (database, fillagring, innlogging, sanntid).
- Innlogging: Google og e-postlenke (magic link) via Cloud. Tabeller: `profiles`, `homes`, `home_members`, `home_invites`. Tilgangsregler: medlemmer av boligen kan lese og skrive alt i boligen.
- Data: `rooms` (navn, farge, polygon i prosentkoordinater, plantegning), `floorplans`, `tasks`, `discussion_topics`, `discussion_proposals`, `proposal_votes`, `discussion_comments`, `attachments`, `shopping_items`, `notification_prefs`.
- Filer: privat lagringsbøtte, vist med signerte lenker. Bilder skaleres ned på telefonen før opplasting.
- Plantegning: serverfunksjon sender bildet til en bildemodell via Lovable AI Gateway med strukturert svar (romnavn + polygon). PDF gjøres om til bilde først. Rom tegnes som SVG-lag over bildet, med knipe-zoom og panorering.
- Hjemskjerm: manifest og ikoner, `display: standalone`, uten offline-buffer.
- Varsler: standard Web Push (VAPID) uten tredjepartstjeneste. Nøkkelpar genereres og lagres som hemmelighet; den offentlige nøkkelen brukes i nettleseren. En egen, liten varsel-service-worker (kun `push` og `notificationclick`, ingen mellomlagring av appen) registreres bare i den publiserte appen. Abonnementer lagres i `push_subscriptions` per bruker og enhet. Serverfunksjoner sender til øvrige medlemmer, filtrert på `notification_prefs`, og sletter utløpte abonnementer (404/410). Handlelistevarsler samles med kort forsinkelse. Første byggesteg for varsler er å bekrefte at sendingen kjører i appens servermiljø.
- Sanntid på handleliste, gjøremål og kommentarer.
- Tester for reglene: varsler går ikke til den som handlet, avskrudde varseltyper sendes ikke, og summene i handlelisten.

## Valgfrie ideer (ikke med nå)

- Ansvarlig person og frist på gjøremål, med påminnelsesvarsel
- Budsjett per rom
- Fremdrift per rom vist som farge på plantegningen
- Flere boliger
