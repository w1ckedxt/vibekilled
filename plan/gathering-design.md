# VibeKilled.rip · The gate

## Concept

De poort is de status van de kamer. Een bezoeker kan op de eerste regel de stand zien, ook met geluid uit. 's Nachts wacht er een klein spook met een laptop en een radio. Het hangslot verdwijnt zodra de kamer opengaat. Elke storing verandert precies die ene plek. De live status van de diensten en de opkomst zijn echte gegevens.

| Rol | Kleur |
| --- | --- |
| Nacht | `#100f20` |
| Schaduw | `#1a192e` |
| Maanlicht | `#f6f3ff` |
| Lavendel | `#bca2ff` |
| Bereikbaar | `#66e2ac` |
| Uitval | `#ff9576` |

Jersey 10 geeft het woordmerk en de belangrijkste koppen dezelfde blokvormen als de poort. DM Sans houdt de live informatie en chat leesbaar. Links uitlijnen op dezelfde verticale lijn van de kop tot de eerste dienst.

```
spook VibeKilled.rip                     Status   Gatherings   How it works
+-------------------------------------------------------------------------+
| stand                                              maan     poort       |
| wat gebeurt er bij uitval?                  laptop    radio   slot      |
| kamer                                                                   |
+-------------------------------------------------------------------------+
| Radio Flamingo     afspelen   nummer en artiest         102.6     volume |
+-------------------------------------------------------------------------+
Live status       laatste meting           Gathering log      totaal
dienst en eigen logo        stand          meest recente bijeenkomst
uitklappen voor componenten                bezoekers en landen
                                           Recente meldingen
```

Op een telefoon komt de tekst vrij van de illustratie boven de namen van de diensten. De compacte stand gaat voor. De open kamer heeft op mobiel een eigen scherm met terugknop en een vaste tekstinvoer. Het eerste idee met een rij losse statistiektegels viel af. Een logboek houdt het tijdstip, de oorzaak en de aanwezigen bij elkaar. De pagina heeft geen verzonnen bezoekers, vulling of voorgeschiedenis.

## Radio Flamingo

De speler blijft onder de poort staan als de status verandert. De roze strook bevat het [originele zenderlogo](../site/static/art/flamingo.webp), een afspeelknop, de titel en het volume. Het logo uit Web Is Wild en de wijzerplaat op 102.6 maken de zender herkenbaar. Op een telefoon maakt de wijzerplaat plaats voor de titel. Tijdens het luisteren verschijnt de volumeregelaar onder de titel als het apparaat dit ondersteunt. De kleine niveaubalkjes bewegen alleen bij actieve weergave en respecteren de voorkeur voor minder beweging.

## Zoekresultaat en uitnodiging

Iemand die zoekt op “What to do when Codex goes down” wil eerst weten of er iets mis is met Codex. Elke dienst heeft daarom een eigen voordeur met dezelfde poort, zender en gathering. Links boven in de illustratie staat de concrete vraag in Jersey 10. De meting en de getroffen onderdelen staan in DM Sans. Nacht, schaduw, maanlicht, lavendel, groen en koraal volgen het palet hierboven.

```
VibeKilled.rip                        All services     Gatherings    Help
• Partial outage   3m 19s                                    open poort
Is Codex down?                                          spook en laptop
CLI affected     [Enter chat room]
Radio Flamingo                   titel                         volume
Codex status        laatste controle   What to do when Codex goes down
onderdelen en bron                    check je werk, doe de was, praat mee
                                      Gathering log
```

Een algemene kop als “Some issues” zou ook bij een storing van een andere dienst verschijnen. Daarom staat het antwoord voor de gekozen dienst altijd voorop. Bij een open kamer die bij een andere dienst hoort, benoemt de pagina expliciet wie er uitvalt. Links uitlijnen op de statuslijst. Op mobiel vallen de kolommen onder elkaar en houdt de poort zijn plek boven de radio. Geen extra pop-up bij aankomst.

Bij gesloten poort staat de uitnodiging direct onder de radio. Een korte zin legt de keuze tussen de huidige dienst en alle diensten uit. Alleen wie op de bevestigingspagina op de knop drukt krijgt volgende uitnodigingen van `Dead@VibeKilled.rip`. Het formulier verdwijnt als de kamer opengaat. Het opent nooit zelf een kamer.

[Codex op desktop](../.local/release/discovery/codex-overview.jpg) en [een storing op mobiel](../.local/release/discovery/codex-outage-phone.jpg) tonen de twee standen met lokale voorbeeldgegevens. Bij binnenkomst krijgt de gast een tijdelijke titel. De knop **GIF** staat naast het tekstveld. Op een telefoon verschijnen twee kolommen resultaten, op bredere schermen drie. Na een voorbeeld bevestigt de afzender de keuze. De ontvanger kan zelf bepalen of een afbeelding beweegt. Zie [de kamer](gathering-community.md) voor moderatie, privacy en de latere rangen.

## Illustraties

Gebouwd met de ingebouwde imagegen, vervolgens naar WebP gecomprimeerd met cwebp. Originele ontwerpen voor deze site. De bronbestanden die Thomas in de chat ziet, blijven staan.

- [Gesloten poort](../site/static/art/closed.webp)
- [Open poort](../site/static/art/open.webp)

### Prompt 1

Use case: illustration-story. An original production panoramic pixel-art landscape for the masthead of VibeKilled.rip, an outage chat for developers. Landscape, ultra wide 3:1 aspect ratio. JUST the artwork, edge to edge, absolutely no type, no UI, no letters or numbers anywhere.
Scene at midnight: the closed entrance to an enchanted little woodland gathering place in a video game cemetery. A large charming rounded stone arch with a stylized pixel skull keystone and trailing ivy, sturdy CLOSED double wooden doors with arched tops, black wrought iron hinges and a bright chunky golden padlock at the seam. A pair of warm amber lanterns on either side of the door light up the threshold and a few short steps. In front sits a lovely small plump white sheet ghost with two black dot eyes, wearing large purple headphones, working on a little open gray laptop, and a tiny red-orange portable radio with an antenna beside it. A few old mossy rounded gravestones, leaning crooked iron cemetery railings, tufts of bluegrass, little violet flowers and orange fireflies. Quiet, cozy, mischievous, not horror.
Composition is essential. Side scrolling game camera, straight on. Put the arch centered at 72% of the width and 50% height, occupies about 64% of total image HEIGHT, keep the entire arch and both lanterns comfortably in frame. The ghost and laptop are clearly silhouetted immediately to the lower LEFT of the arch, at 59% width. The entire action fits between x=51% and x=89%, y=14% and y=87%. Pale buttery yellow crescent moon in the sky just upper left of the arch. Layers of beautiful receding jagged pine forest silhouettes, purple cloud wisps over rolling purple mountains with a violet horizon. Far right framed with a big dark twisting tree. Left HALF of the frame MUST be quiet empty deep midnight indigo sky (#131329) with a handful of little pixel stars, low distant shadowy hills and tree silhouettes along the very bottom, dark enough to put white writing on later. Sky and hill layers continue naturally from left to right with no seam. Full width bottom edge in deep navy shadow.
Style: highly polished, meticulously hand placed chunky 16-bit pixel art game background, consistent conspicuous square pixel grid, stepped diagonals, details clustered in legible silhouettes, flat bands of color and selective dithering, at a virtual resolution of about 512 by 176. High contrast warm orange light against vivid periwinkle, blue violet and very dark navy. Not vector, no painterly textures, no blurring, no smooth gradients, no photorealism, no film grain, no signage, no watermarks.

### Prompt 2 · bewerking van de eerste afbeelding

Use case: precise-object-edit. Make the OPEN state of this same panoramic 3:1 pixel-art scene. Keep composition, cropping, size, colors, pixel art style, the left half, landscape, moon, tree, skull arch, lanterns and the headphone ghost with its laptop and radio exactly as in the original. Only change the doors inside the arch and what is behind those two doors. Have BOTH wooden doors now swung open inward, the padlock completely gone, to reveal a warm, inviting, glowing amber-lit, cozy little medieval tavern interior. Through the arch we see a few very cute little white sheet ghosts with black dot eyes chatting around a common wooden table with laptops and mugs. Tiny strings of golden lights in there. A few orange light pixels shining out of the doorway onto the steps. No lettering, no typography or UI anywhere. Keep image ultra-wide 3:1.
