# VibeKilled.rip · In de kamer

## Nu modereren

Open [het dashboard](https://vibekilled.rip/admin) en kijk bij **Nu in de kamer**. Tijdens een gathering verschijnen daar de recentste 80 berichten met alias, land en tijd. De lijst ververst in een actief tabblad om de vijf seconden. Rechtsboven kun je direct vernieuwen. Buiten een gathering verdwijnt dit onderdeel. [Voorbeeld met testgegevens](../.local/release/elapsed/moderation.jpg).

| Knop naast een bericht | Wat er na bevestiging gebeurt |
| --- | --- |
| **Verwijder** | Het bericht verdwijnt bij alle verbonden gasten. De auteur kan verder praten. |
| **Demp gast** | Alle nog aanwezige berichten van deze gast verdwijnen. De server verbreekt de verbindingen met dezelfde gastcode en weigert terugkeer voor deze gathering. |

Wil je de gast dempen, gebruik dan meteen **Demp gast**. De actie heeft een nog bestaand bericht nodig om de gast te vinden. De gastcode hoort bij een tijdelijke browsercookie. Een nieuw profiel kan terugkeren. Na sluiting verdwijnen berichten en lidmaatschappen. Alleen de totalen van de bijeenkomst blijven achter.

De Worker controleert tekst vóór opslag en verspreiding. De grens is 200 tekens, met minimaal 2,5 seconden tussen pogingen. De controle zoekt naar links, contactgegevens, verschillende schrijfwijzen van scheldwoorden, persoonlijke aanvallen, spam en herhalingen. De interface toont platte tekst. Het filter kan woorden missen of een gewone zin afwijzen.

## Zelf een GIF zoeken

De knop **GIF** naast het tekstveld opent [de zoekfunctie](../.local/release/gifs/picker.jpg). Een bezoeker kan bijvoorbeeld “cat typing”, “server on fire” of “laundry” typen. Er gaat pas iets naar de kamer na de voorvertoning en **Send GIF**. Een halfgeschreven bericht blijft staan. [De ontvanger](../.local/release/gifs/received.jpg) klikt op **Show GIF**. In beheer heet die knop **Toon GIF**. De knop, de titel en de bron zijn direct zichtbaar. De afbeelding wordt pas geladen bij aanklikken. Verwijderen en dempen werken net als bij tekst.

- De [publieke REST-API van GifSnap](https://gifsnap.com/docs) accepteert op 18 december 2026 zoekacties zonder sleutel. Er is geen abonnement afgesloten en geen beschikbaarheidsgarantie. De chat blijft werken als zoeken mislukt.
- Alleen een gast met een actieve WebSocket kan zoeken. Maximaal 18 zoekopdrachten per minuut per IP op de Cloudflare-locatie. De Worker stuurt alleen de zoekwoorden, paginakeuze en resultaatlimiet door. [GifSnap kan zoektermen bewaren](https://gifsnap.com/privacy). De browser laadt media bij de zoekopdracht en bij bewust openen, zonder verwijzing naar de chatpagina. De aanbieder kan daarbij het IP-adres zien. Zoektermen staan niet in het dashboard.
- `worker/gifs.ts` controleert invoer, resultaatnaam, ID, bron en het exacte bereik van `https://media.gifsnap.com/`. De aparte verzameling met gebruikersuploads is uitgesloten. GifSnap geeft geen betrouwbare leeftijdsclassificatie per resultaat. Tekstfilters kunnen ongewenste beelden en tekst in een afbeelding missen. Bij verminderde beweging toont het raster een miniatuur of tekst tot de bezoeker zelf de voorvertoning opent.
- Alleen een serverkeuze uit de laatste zoekopdracht van die gast in die kamer is bruikbaar. De keuze vervalt na drie minuten en na versturen. De server negeert zelf opgegeven media-adressen. In de kamer blijven metadata en een verwijzing naar de aanbieder achter. Er worden geen mediabestanden opgeslagen. Alle berichten, keuzes en gastgegevens verdwijnen bij sluiting. De GIF telt mee als één bericht.
- `tests/gifs.test.ts` controleert afscherming, misbruik, lezen bij herintrede, verwijderen en dempen. `tests/gifs.mjs` test de hele route in Chrome. De schermbeelden hierboven komen uit een lokale storing met echte zoekresultaten. De afbeeldingen en bronnamen zijn van de respectieve rechthebbenden. Hergebruik de testbeelden niet als promotiemateriaal.

### Leveranciers gecontroleerd op 18 december 2026

[GIPHY](https://developers.giphy.com/docs/api/) begint met een testsleutel voor 100 aanroepen per uur. Productietoegang gaat via een aanvraag en prijsafspraak. [KLIPY](https://klipy.com/developers) biedt vrije zoekopdrachten, [inhoudsfilters](https://docs.klipy.com/additional-resources/content-filtering) en aparte test- en productiesleutels. De [API-voorwaarden](https://klipy.com/support/api-terms) vereisen zichtbare bronvermelding en beperken opslag. Controleer de voorwaarden voor productie bij de aanvraag. [Tenor](https://support.google.com/tenor/answer/10455265?hl=en-419) is gestopt als API voor ontwikkelaars.

## Anonieme titels en latere rangen

De chat kiest vandaag al zelf een tijdelijke alias zoals **Sleepy Otter** en toont een landvlag als dat land bekend is. Niemand hoeft een e-mailadres te geven om binnen te komen.

Elke gast krijgt bij binnenkomst een begroeting met een van de zeventien titels, bijvoorbeeld “Acting Head of Laundry” of “Minister of Unfinished Builds”. `shared/honours.ts` gebruikt het kamernummer en de tijdelijke naam. De titel blijft gelijk in alle tabbladen. Alleen de gast ziet de eigen begroeting. Met een muis is de titel ook boven een chatnaam te lezen. Er horen geen rechten bij.

Accounts en blijvende rangen zijn voor later. Gasttoegang moet mogelijk blijven. Laat een aangemeld account één keer meetellen per echte gathering, ook bij meerdere getroffen diensten, herladen, terugkeer of meerdere tabbladen. Deelname mag stil zijn. De hoeveelheid chatberichten of GIF's levert geen voordeel op. Voorbeelden voor oplopende rangen zijn “First Responder”, “Regular at the Gate” en “Keeper of the Uptime”. Bepaal de drempels na de eerste echte bijeenkomsten. Geen koppeling met de adressen voor uitnodigingen en geen reconstructie uit oude bezoekstatistieken.
