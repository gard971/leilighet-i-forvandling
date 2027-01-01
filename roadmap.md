# Rom for rom – roadmap

Ferdig: grunnmur og innlogging, rom og gjøremål, handleliste, drøfting, plantegning med trykkbare rom, varsler (pop-up, innstillinger, sending), oppskrift for egen drift (DEPLOY.md).

Ferdig: enkel 3D-visning, redigerbare døråpninger, rotasjon, zoom og romvalg; kontrollert i nettleser på mobilstørrelse.

Ferdig: nærliggende vegger og gulv møtes på midten i 3D uten å endre lagrede rompunkter; kontrollert med tester og i nettleser med et bevisst mellomrom.

Ferdig: flere boliger med egen kode, én AI-lesing per bolig (masterkode `MASTER_CODE` for flere), og hjørner som retter seg mot nabohjørnene i redigering.

Ferdig: navneliste ved innlogging (vises først når koden eller invitasjonen er godkjent) og endring, sammenslåing og fjerning av medlemmer under «Mer».

Ferdig: målestokk fra én målt vegg og takhøyde, «stå i rommet», veggfarger per rom (utvalg Jotun-farger + egen farge), enkle møbler og kjøkkeninnredning som kan dras og festes til vegg; kontrollert med tester og i nettleser.

Ferdig: gjøremål kan prioriteres med opp/ned eller langt trykk og dra-og-slipp, kobles i nummererte rekker som flyttes samlet, og må fullføres i rekkefølge; kontrollert med tester og i nettleser.

Ferdig: redigering av temaer, forslag og kommentarer i drøfting; lagring, bevaring av stemmer/valg og mobilvisning kontrollert.

Åpent, venter på eieren:

- [ ] Målestokk, romvisning og møbeldraing med finger må prøves på en ekte telefon og mot den ekte plantegningen.

- [ ] `ADMIN_PASSWORD` (minst 12 tegn) må legges inn i `.env` på serveren for å åpne `/admin` (AI-koder, statistikk, boliger).

- [ ] Ny AI-lesing av døråpninger må prøves mot eierens ekte plantegning på egen server.
- [ ] 3D-ytelse og tofingerstyring må prøves på en ekte telefon.

- [x] Eieren bekrefter at den nye koordinatskalaen treffer den ekte plantegningen.
- [ ] Levering av varsler til en ekte telefon er ikke prøvd (trenger appen på egen HTTPS-adresse).
- [ ] Forhåndsvisningen i Lovable lagrer data midlertidig til `DATABASE_URL` er lagt inn som hemmelighet.
