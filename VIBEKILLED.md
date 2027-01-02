# VibeKilled.rip · When AI goes down, we gather

## Actueel · 18 december 2026

[VibeKilled.rip](https://vibekilled.rip/) is een Engelstalige statuspagina met een tijdelijke chatkamer en Radio Flamingo. Het [privédashboard](https://vibekilled.rip/admin) is Nederlandstalig. Het oudere projectplan en de deployinstructies voor Vercel zijn archief.

### Via een zoekopdracht binnenkomen

- Er zijn acht eigen pagina’s voor [Codex](https://vibekilled.rip/is-codex-down), [Claude](https://vibekilled.rip/is-claude-down), [ChatGPT](https://vibekilled.rip/is-chatgpt-down), [Claude Code](https://vibekilled.rip/is-claude-code-down), [Gemini](https://vibekilled.rip/is-gemini-down), [GitHub Copilot](https://vibekilled.rip/is-github-copilot-down), [OpenAI API](https://vibekilled.rip/is-openai-api-down) en [Mistral](https://vibekilled.rip/is-mistral-down). Ze geven direct de stand van die dienst, getroffen onderdelen, tijd en bron. Is de poort open voor een andere dienst, dan staat dat erbij. Elk advies combineert een bruikbare controle met een droge suggestie voor de wachttijd.
- De Worker levert de actuele meting en uitleg als HTML. De pagina’s delen de statusgegevens met [JSON](https://vibekilled.rip/api/status) en [MCP](https://vibekilled.rip/developers). Het openbare MCP-adres `https://vibekilled.rip/mcp` biedt `get_status`, `search` en `fetch`. Die kunnen alleen openbare dienstinformatie lezen. De [sitemap](https://vibekilled.rip/sitemap.xml) bevat tien pagina’s. IndexNow heeft de inzending ontvangen. Indexering, positie en vermelding door AI-diensten blijven afhankelijk van die diensten.

### Uitnodigingen

Bij een gesloten poort kan een bezoeker een dienst of alle diensten kiezen. Pas na bevestiging per mail telt het adres mee. Een nieuwe bevestigde keuze vervangt de vorige. Per gathering gaat er hoogstens één uitnodiging naar dat adres zodra een passende dienst uitvalt. Het bericht linkt naar de actuele status en de ingang. Beide mails bevatten een afmeldlink. Een onbevestigde aanvraag vervalt na 24 uur.

`Dead@VibeKilled.rip` is de uitgaande afzender via Cloudflare Email Sending. Er is geen inkomende mailbox ingericht. Het aparte object `Invitations` bewaart de adressen versleuteld. Het dashboard toont alleen de aantallen actieve adressen, aanvragen, verstuurde uitnodigingen en fouten, plus moment en dienst van de laatste aanmelding. Adressen zijn losgekoppeld van chatnamen en bezoekcijfers. De beheerder ziet ook hoeveel bezoeken via zoekmachines, AI-diensten en uitnodigingen binnenkwamen en welke dienstpagina’s zijn bekeken.

Live sinds 23 december 2026: Thomas krijgt een mail bij elke nieuwe bevestigde aanmelding, met de dienst en het aantal adressen. Het adres staat er niet in. De ontvanger staat in het geheim `OWNER_EMAIL`. Per gekozen dienst telt de Worker blijvend hoeveel adressen op de lijst staan, hoeveel uitnodigingen zijn verstuurd en hoeveel mensen zich weer afmeldden. Dat staat in `/admin` en in de details van de kaart in Lifthill Studio. Een nieuwe aanmelding verschijnt daar onder **Net gebeurd**, net als verstuurde uitnodigingen en afmeldingen. Weigert Cloudflare een uitnodiging vanwege de snelheid, dan volgt na tien seconden een nieuwe poging. Een test controleert voor alle acht diensten dat alleen wie die dienst of alles koos mail krijgt. Er is nog geen echte uitnodiging verstuurd, want er was geen storing sinds de eerste aanmelding.

### Wanneer gaat de poort open?

- De Worker meet elke minuut 63 onderdelen van ChatGPT, Claude, Gemini, Codex, GitHub Copilot, Mistral, Claude Code en de OpenAI API. De exacte bronnen en product-ID's staan in `worker/sources.ts`. Een reservecontrole springt in als een meting meer dan 100 seconden uitblijft.
- Bij ontbrekende data tonen de dienst en het dashboard de laatste volledige meting als achtergrondinformatie. De actuele status blijft onbevestigd bij een ontbrekende bron. Geeft een statusbron bij HTTP 429 een wachttijd door, dan respecteren beide controles die voor deze bron. De overige diensten worden verder gecontroleerd.
- Gedeeltelijke of grote uitval in de officiële statusdata opent automatisch één kamer. Een trage dienst, aangekondigd onderhoud of een kapotte statusbron opent de kamer niet. Het dashboard heeft geen bediening voor de poort. Elke getroffen dienst toont zijn eigen looptijd vanaf de eerste detectie. Een melding kan later komen dan het begin van de storing.
- Overlappende storingen delen één gathering. De kamer sluit als alle getroffen diensten hersteld zijn bij twee metingen die minstens 40 seconden uit elkaar liggen. Na tien minuten zonder bevestiging van uitval verloopt de toegang ook. Het logboek bewaart begin, einde, diensten, presentie, landen en aantallen. De oude rate-limitstatistieken en sfeerbezoekers tellen nergens mee.
- [Radio Flamingo](https://webiswild.com/radio) is altijd te beluisteren met de speler direct onder de poort. De statuspagina opent stil. Muziek die je op de homepage aanzet blijft spelen als je de kamer in en uit gaat. Wie de chat binnenkomt krijgt dezelfde uitzending, tenzij diegene de radio al heeft gepauzeerd of gedempt. Muziek die in de kamer begint, stopt bij vertrek of sluiting. De zender gebruikt de programmering en het logo van Web Is Wild, muziek van Thomas Geelens, AI-presentatoren en eigen reclames. De vijf eigen projectkaarten onder de meldingen komen uit het Lifthill Studio-project.

### Beheer en meldingen

- De Worker stuurt bij de eerste detectie per getroffen dienst één melding naar de privéchat van Thomas via de bestaande OutreachEngine-bot. De eerste regel is `<dienst> is down, post!`. Daarna volgen omvang, onderdelen, een directe link en de officiële bron. Andere sociale berichten plaatst Thomas zelf. De knop voor de Reddit-link kopieert alleen een URL.
- Het dashboard toont onder meer actieve browsers, herkomst, landen, weekcijfers, acties, weergaven en kliks per kaart, aanwezigen en luisteraars. Tijdens een gathering zijn gesprekken zichtbaar en kunnen beheerders berichten verwijderen of een gast voor die kamer dempen. De server controleert berichten, snelheidslimieten, herhalingen, links, spam en ongewenste taal.
- Het radioblok telt actieve en dagelijkse luisteraars op de homepage en in de kamer. In het totaal telt een browser één keer, ook bij meerdere tabbladen. Het gaat om afspelende browsers met geluid aan in de speler. We kunnen het volume van een apparaat niet zien. Bij de landen staat nu ook hoeveel browsers de afgelopen 90 seconden actief waren.
- Een ondertekende gastcookie leeft één dag. De tellers zijn schattingen per browser en land. Dagstatistieken vervallen binnen acht dagen. De kamer houdt maximaal 80 berichten vast en wist berichten en gastgegevens bij sluiting. Het beheertoken wordt alleen bij het inloggen naar de server gestuurd. De beheersessie is acht uur geldig.
- Bij de laatste acties staat de dichtstbijzijnde plaats die Cloudflare uit de verbinding schat, of anders de regio. Is iemand 90 seconden stil, dan staat onder de laatste actie van dat bezoek wanneer diegene wegging en hoe lang de pagina in gebruik was. Tijd in een verborgen tabblad telt niet mee, behalve als de radio speelt. Komt iemand binnen een half uur terug, dan loopt hetzelfde bezoek door. De privacytekst op de site noemt dit. Live sinds 23 december 2026.
- De muur van Thomas (Vonk, een Raspberry Pi) leest sinds 2 januari 2027 zelf mee, ook als zijn Mac uit staat. `GET /api/wall` met het eigen Worker-geheim `WALL_KEY` geeft alleen de standen die de muur toont: de diensten, het bezoek met herkomst, de week en de aantallen van de maillijst. Geen gesprek, gast, adres of meldingstekst, en de sleutel opent het dashboard niet (`worker/wall.ts`). Intrekken: `wrangler secret delete WALL_KEY`. De Mac bewaart hem in de Keychain (`vibekilled-wall-key`).
- Een browser die het dashboard heeft geopend, telt een jaar lang niet mee in bezoek, acties en luisteraars. De ondertekende cookie `vkg_own` geeft geen toegang en komt bij `/api/admin/stats`. `/api/visit` slaat die browser over. Log op elk eigen apparaat één keer in. De telling van gasten in een kamer blijft zoals die was. Live sinds 22 december 2026.
- **Programma’s tellen niet als mensen** (2 januari 2027, live als `989394e9-926f-456d-b0e2-4f7e7f9a47bb`, terug naar `47e8ae9a-3b8d-42da-8694-c66bd80d4edd`). Een bestuurde browser (`navigator.webdriver`) telt nooit. Een programmanaam of gehuurd netwerk (`worker/robots.ts`) telt pas na een echte aanraking. Een bezoek zonder herkomst telt bij de eerste aanraking of na tien seconden in beeld (`site/visit.ts`); tot dan staat het als onzeker apart. Het dashboard en `/api/wall` geven `unsure` en `programs` van vandaag (tabel `waiting` in `worker/visits.ts`, opent een bezoek dat later zeker wordt op dat moment). Op het apparaat wordt niets nieuws bewaard.
- Gasten krijgen een tijdelijke naam en een droge titel. Ze kunnen zelf GIF’s zoeken via GifSnap. Ontvangers kiezen of ze de afbeelding openen. De dienst levert geen betrouwbare classificatie per beeld. De server filtert zoektermen en metadata. In **Nu in de kamer** werken **Verwijder** en **Demp gast** voor tekst en GIF’s. Zie [moderatie en privacy](plan/gathering-community.md) voor de beperkingen en de plannen voor vrijwillige accounts en blijvende rangen.

Live sinds 28 december 2026, na akkoord van Thomas (versie `8fd19de6-9797-48a0-aa41-43d811e90582`, hiervoor `174f1a6e-199a-4ac1-b3a7-58ca1180a12e`): het beheer toont het aantal luisteraars van dit moment per land. `listeners()` in `worker/visits.ts` geeft alleen die aantallen door aan het radiologboek van Lifthill Studio, via een besloten koppeling tussen Workers. Er gaat geen bezoeker, browser of adres mee. 31 tests en de typecheck slaagden, en het logboek leest de aantallen. De privacytekst op elke pagina noemt sinds versie `82b3767a-5125-4707-9a74-516216c678c4` dat de radio luistertijd per zender, nummer, site en land langer bewaart.

### Infrastructuur

De registrar is Hostnet. DNS staat bij Cloudflare met `gene.ns.cloudflare.com` en `kobe.ns.cloudflare.com`. De geproxiede webrecords voor het hoofddomein en www gaan naar de Worker `vibekilled`. De oude recordwaarden zijn bewaard voor herstel. De wildcard, SPF en DMARC van het hoofddomein zijn ongewijzigd. Voor uitgaande mail zijn DKIM en de retourroute `cf-bounce` toegevoegd. De nieuwe app gebruikt Cloudflare Workers met statische bestanden, vier SQLite Durable Objects en WebSockets. De Redis-database van de oude site staat los van deze versie.

De huidige code staat in `worker/`, `shared/`, `site/` en `scripts/`. Lees [README.md](README.md) voor testen, lokale ontwikkeling en uitrol, [het ontwerp](plan/gathering-design.md) voor de beeldbronnen en [de overdracht](plan/session-2026-12-18.md) voor het releaseresultaat.

---

## Archief tot augustus 2026 · Dev Down Detector

> Misery-loves-company hub voor developers die de rate-limit-muur raken.
> Even samenkomen achter de muur, en weer door. 💀🔥

---

## STATUS — 1 aug 2026
🟢 **Custom domain hersteld** — `https://vibekilled.rip` antwoordt weer met HTTP 200 en `dig +short NS vibekilled.rip` geeft `ns01/ns02.hostnet.nl`. De ICANN/Key-Systems-suspensie van 10 jul is dus opgelost; de registrant-e-mail/forward blijft een operationele follow-up (zie `/plan/session-2026-07-10.md`).
🟢 App **LIVE** op vibekilled.rip en vibekilled.vercel.app.
🟢 **Systeem-pass live gedeployed** — deployment `dpl_8scx6qaz7oVqKFdfvqyivPDXEGJe` is Ready en op 1 aug om 16:21 CEST gealiast naar `vibekilled.rip`, `www.vibekilled.rip` en `vibekilled.vercel.app`. De Vercel-productiebuild (Next 16.2.9 + TypeScript) slaagde en live API-contracten zijn geverifieerd. 🟡 Git staat nog op `ce6ecaf`: de gedeployde werkboom is lokaal dirty en nog niet gecommit/gepusht. Zie `/plan/session-2026-08-01.md`.

Nieuw (1 aug, live): **mobiele hit-flow gerepareerd en kerncijfers eerlijk gemaakt**. Op telefoons landt de kaart voortaan in de regio zonder automatisch een popup over de CTA te openen; bij een handmatig geopende pin blijft een 44px compacte **“I've been hit”**-knop beschikbaar. De oude 460ms laadanimatie is weg: één touch opent direct de modal. De modal past/scrollt op korte viewports en de notificatievraag is compacter. Publieke **DOWN** telt nu alleen echte, nog niet herstelde pins via een eigen `recoverAt`-zset; ambient pins blijven alleen visuele sfeer. **REVIVED = KILLS − DOWN**, zodat gemiste lazy polls de algebra niet meer breken. Cooldowns worden bij de drop tot `recoverAt + 3u` gereserveerd, met migratiebackstop. Streaks gebruiken de lokale kalenderdag, verlopen na een gemiste dag en bewaren een permanente `bestStreak` voor medals. Reacties hebben server-side fasecontrole + per-user Redis-dedupe; mislukte optimistic acties herstellen lokaal. Persoonlijke/feed/stats/leaderboard-caches worden na writes direct ververst en tijdelijke optimistic pin-ids worden niet meer gepolld.
Nieuw (5 jul, sessie 5 — **systeem-brede opschoon/upgrade-pass**, live geverifieerd):
**Globe of Pain v2** — twee-lagen feed-ritme: kills = volle casualty-card, resurrections/reacties = dunne één-regel pulses; events gesorteerd op échte tijd. Root cause van de "5× identieke REVIVED · 13s ago"-bursts zat server-side: lazy resurrection stempelde alles op `now` én liep bij concurrent pollers N× — nu **per-pin NX-claim** (één celebrant) + **backdated timestamps** (`at=recoverAt`) + ambient-rez-cap 3/sweep. **Rechterrail full-height** (feed = heartbeat van de pagina, niet een 34vh-voetnoot); linkerrail idem. **Backend-hardening**: atomic pin-lock (SET NX, race→409), ambient-reacties niet meer in admin-journey, rateLimit heelt TTL-loze windows, land-event-dedupe (6h seen-marker), `/api/chat/join`→**`/api/campfire`**, types single-source in `types.ts`, `hashString`/`parseJson`/presence-helpers gedeeld, `bots.ts`+`providerForName`+`formatLeft` verwijderd. **Mobiel**: popup-autoPan padding (filter dekt card niet meer), CTA stapt opzij zolang een card open is (`PopupWatcher`), LandingNotify = top-banner. **🎵 Now Playing** in de linkerrail — Sally's listening-lijst vanaf de CynicalSally-backend via `/api/nowplaying`-proxy (1 bron, CORS-vrij, s-maxage=300), roteert per 15s. **KillModal: kloktijd i.p.v. uren** — "You're back at… (your local time)" met echte-tijd-chips ("20:25 · +1h"), native time-input en live "⏳ 1h 3m behind the wall"; tijd al voorbij = morgen; server praat nog steeds minutes. Consistentie: gedeelde `<ProviderDot>`, `durLabel()`, hairlines white/10, dead CSS/props weg. ⚠️ Les: **geen lokale `next build` naast een draaiende dev-server** (corrupt `.next` → site/admin "kapot"); verify via tsc/eslint, build gebeurt op Vercel.
**Deploy-fix (1 jul, na sessie 4):** de sessie-4 code (instant optimistic card + premium `MyStoneCard`) was wél gepushed maar nog **niet gedeployed** — laatste prod-deploy was nog sessie-3 (`e30ddbd`, 12:24). Deploy is hier **handmatig** (`vercel --prod`, geen GitHub auto-deploy), dus die stap ontbrak. Nu gedraaid → deploy `vibekilled-487mg4gao`, aliased naar vibekilled.rip. **Alles staat nu écht live.** Reminder: na committen altijd `vercel --prod`.
Nieuw (1 jul, sessie 4): **eigen card = de dopamine hit, verschijnt OP DE FRAME dat je op "Drop my pin" klikt** — geen netwerk meer ertussen. **Optimistic drop**: `dropPin` bouwt lokaal een volledige pin (`buildOptimisticPin`), seedt de cache, opent de card en **snapt** de map er direct heen (nieuwe `snap`-modus in `MapView` = `setView`, geen 1s-glide); de server bevestigt op de achtergrond → `reconcileDrop` wisselt naadloos het echte id/coords/vlag om, of `rollbackDrop` haalt 'm terug met een toast (rate-limit/cooldown). Coarse locatie wordt nu voor iedereen bij load opgehaald zodat de optimistic pin landt waar de server 'm plaatst (**geen sprong** bij reconcile, ook bij resurrected re-drop). `KillModal` is nu **pure form** (geen await/spinner) → emit `DropForm`. Card zelf **premium** (`PinPopup` → `MyStoneCard` vs `VisitorCard`): provider-glow-halo, pulserende **★ You**-chip, grote gloeiende naam, **klok-stijl hero-countdown**, grand-entrance-animatie (`vk-mine-reveal`). `DropFlash` afgeslankt tot een snelle boom die van bovenaf omhoog wegvliegt — de card is de ster, nooit achter een full-screen skull.
Eerder (1 jul, sessie 3): **eigen card = je universum achter de muur, opent INSTANT**. De arcade (Campfire of Hope-presence + **Tetris** + **LOLReads**) leeft nu **enkel in je eigen map-popup**, die **zichzelf opent op mount** (de marker `openPopup()`t van binnenuit → geen ref/timing-race meer) zodat 'ie meteen na een drop én bij elke reload verschijnt. Verder: **browser-notificaties bij inkomende sympathy/Good4U/🤝** (`fireReaction`, achtergrond-tab, `useMyPin` pollt door in background), **"X also behind the wall"-badge** (persoon-SVG + pulse) op elke card, admin toont **geven-land → ontvangst-land** (`🇳🇱 → 🇧🇷`) + **Tetris high-score per dev op de Vibe Kings-leaderboard**. Opgeruimd: **StartupBar-widget eruit** en **alle dode chat-code verwijderd** (routes/store/api/hooks/types/admin) — presence (`joinCampfire`/"around the fire") blijft.
Eerder (30 jun, sessie 2): Campfire → arcade (volledig speelbare Tetris + LOLReads i.p.v. chat), admin Tetris-stats.
Nieuw (30 jun): **durable anonieme identiteit** — server-set first-party cookie (`vk_uid`, via Next 16 `proxy.ts`) + localStorage-mirror zodat het anonieme profiel (kills/medals/score/streak) over bezoeken héén opbouwt en Safari/iOS-ITP-wissen overleeft; naam nu deterministisch uit het id.
Eerder (29 jun): **campfire host-welkom**, **grotere feed-vlaggen** (van-land→naar-land), **admin-stats echt-only** (publiek houdt de ambient-pomp), **map vliegt live naar nieuwe échte down**, en **notificatie-permission meteen bij landen**.
Eerder (28 jun): wereldwijde **ambient "down devs"**-floor (kaart altijd gevuld) + **resurrectie-notificaties** (browser-permissie ná de pin-drop).

## ACTIVE WORK / NEXT
- [x] **1-aug-systeem-pass handmatig naar productie gedeployed** — Vercel deployment `dpl_8scx6qaz7oVqKFdfvqyivPDXEGJe`, status Ready; custom domain en live API geverifieerd
- [ ] Op echt mobiel device de live CTA/popup/drop/cooldown-flow nog één keer voelen; geautomatiseerde touch-tests en productiebuild zijn groen
- [x] **NS-flip hersteld** — Hostnet-NS en HTTP 200 bevestigd op 1 aug. Nog doen buiten code: registrant-e-mail/forward verbeteren zodat ICANN-mail niet opnieuw gemist wordt.
- [x] **Sessie 5 (5 jul): systeem-pass** — feed v2 (ritme + eerlijke tijden + full-height rail), resurrection-race + atomic pin-lock + ambient-admin-lek server-side, mobiele overlaps, Now Playing (CynicalSally-bron), KillModal kloktijd-picker, ProviderDot/durLabel-dedupe, dead code weg (zie `/plan/session-2026-07-05.md`)
- [ ] Op echt device: kloktijd-drop-flow + mobiele card-flow voelen; geautomatiseerd op 320×568 en 390×844 gecheckt, inclusief popup→compacte CTA→modal
- [x] **Instant optimistic drop** — card verschijnt op de klik-frame (geen netwerk-wait): `dropPin`/`buildOptimisticPin`/`openMyCard` + server-reconcile/rollback op de achtergrond; `MapView` `snap`-focus; coarse loc voor iedereen bij load (geen reconcile-sprong)
- [x] **Premium eigen card** — `PinPopup` gesplitst in `MyStoneCard` (glow-halo, ★ You-chip, gloeiende naam, klok-hero-countdown, `vk-mine-reveal`) vs compacte `VisitorCard`; `KillModal` = pure form (`DropForm`); `DropFlash` afgeslankt tot snelle boom
- [ ] Live testen: voelt de drop→card écht instant op device? DropFlash-boom niet te veel/te weinig? Card-vibe genoeg "wow"?
- [x] Edge netwerk >3s: `useMyPin` pollt lokale `tmp_`-ids niet meer; server-reconcile neemt daarna over
- [x] **Durable anonieme identiteit** — `proxy.ts` zet `vk_uid` als server-cookie (~400d, sliding); `identity.ts` localStorage-first + cookie-mirror, naam deterministisch uit id. Profiel bouwt nu op over bezoeken, ITP-proof
- [x] Campfire **host-welkom** (lokaal per bezoeker, scrollt weg, weg na 30s) — geen flood bij anderen
- [x] Feed-vlaggen **groter & duidelijker** (22px + gouden van-land→naar-land pijl)
- [x] Stats (live): publiek én admin tonen echte cijfers; ambient pins zijn visueel en staan nooit in **DOWN**. Dedicated real-active zset + `REVIVED = KILLS − DOWN`
- [x] **Map vliegt live** naar nieuwe échte down (`vk:lastkill`-signaal, ambient nooit; bot-illusie blijft intact)
- [x] **Notificatie-permission meteen bij landen** (`LandingNotify`, gesture-safe Enable, 1× per device)
- [x] Map-herhaling bij uitzoomen opgelost (minZoom 3 + noWrap + maxBounds) — bevestigd "tight"
- [x] Ambient down-devs (wereldwijde floor + lokale seeding op 1e bezoek); desktop-arrival opent het dichtstbijzijnde kaartje, mobiel landt in de regio zodat de CTA vrij blijft — live & geverifieerd
- [x] Resurrectie-notificaties (browser-permissie ná pin-drop) — live
- [x] Schaal-fixes: caps, viewport-culling, fresh-only animaties, geen auto-follow chase — live
- [x] Headless telefooncheck: arrival opent geen popup, hero-CTA is direct aantikbaar; bij geopende popup blijft compacte 44px CTA aantikbaar. Nog één echt-device feel-check na deploy
- [ ] Notificatie-flow live testen op echt device (permissie-kaartje ná drop + ping op recover)
- [ ] Fase 2 optie: Web Push (service worker + VAPID) voor closed-tab resurrectie-notificaties
- [x] Campfire = arcade: chat eruit, **Tetris + LOLReads** erin (overlays geportald naar `<body>`). Zit nu **enkel in je eigen map-popup**, die **zichzelf instant opent** (marker self-open op mount)
- [x] **Reactie-notificaties** (sympathy/Good4U/🤝) via `fireReaction` + `ReactionNotify` (altijd gemount) + `useMyPin` background-polling
- [x] **"X also behind the wall"-badge** (persoon-SVG + pulse) op elke card
- [x] Admin: **geven-land → ontvangst-land** in de journey + **Tetris high-score per dev op de leaderboard**
- [x] **StartupBar-widget verwijderd** + **alle dode chat-code opgeruimd** (presence blijft)
- [ ] Campfire-arcade op mobiel checken: Tetris-touch-knoppen + board-grootte in de Leaflet-popup, LOLReads-overlay
- [ ] Reactie-/resurrectie-notificaties live testen op echt device (achtergrond-tab)
- [ ] Vercel WAF/BotID bij echte traffic-piek
- [ ] Aparte test-database (nu deelt lokaal de prod-Redis)
- [ ] Tunen na live-gevoel: ambient floor/caps/feed-kansen in `lib/ambient.ts`

## IDEAS / ICEBOX (toekomst, geen prioriteit)
- ✅ ~~Mini-game achter de muur: 🧱 Tetris i.p.v. de campfire-chat~~ → **gebouwd 30 jun** (`components/Tetris.tsx`). Mogelijke follow-ups: high-score per dev op de leaderboard, 🔥 **"Burn The Tokens"** idle/clicker als 2e arcade-tile, hold-piece.
- 🤝 **Anonymous Recovery Pacts** — tijdelijke 5-min squads van devs die nu down zijn (preset-emotes, TTL alles).
- 🟩 **Globe of Pain Bingo** — dagelijkse bingo-kaart van dev-pijn die auto-invult; voltooid = share.
- Volledige brainstorm (GPT-5.2) in `/plan/session-2026-06-26.md`. (Receipt, LOLReads, Wall Weather, Patch Notes, diagnose/eulogie → ✅ gebouwd.)

## STACK
| Laag | Keuze |
|------|-------|
| Framework | Next.js 16 (App Router) + TS |
| Styling | Tailwind v4 — "Deep Space" dark theme |
| Map | react-leaflet + CartoDB dark tiles (gratis, geen key) |
| Database | **Upstash Redis** (Vercel Marketplace) — géén Supabase |
| Data | TanStack Query (polling) |
| State | localStorage + durable `vk_uid`-cookie (server-set via `proxy.ts`); geen accounts |
| Deploy | Vercel, **manueel via `vercel --prod`** (geen GitHub auto-deploy) |

## FEATURES (af)
- Kaart met 💀/🎆 emoji-markers, death-burst + vuurwerk, zoom-to-area + Global View, **🔥 My campfire** (terug naar je pin), provider-filter
- **Begrensde wereld**: één wereld (maxBounds + noWrap, minZoom 3), geen oneindig herhalen; markers memoized + popup opent 1×/focus (geen random map-verspringen)
- **Grote ronde "I've been hit" CTA** (💀+⚔️, direct op eerste touch); mobiel geen automatische arrival-popup en bij een handmatig geopende card blijft een compacte 44px CTA onderaan beschikbaar
- Kill-flow + privacy-jitter + last words (gemodereerd: geen links/haat, scheldwoorden ok)
- **Anoniem profiel dat opbouwt**: identiteit verankerd in een server-set first-party cookie (`vk_uid`, Next 16 `proxy.ts`, ~400d sliding) + localStorage-mirror; `identity.ts` reconciliëert localStorage-first (bestaande profielen blijven) en valt terug op de cookie als localStorage gewist is (Safari/iOS ITP, private mode). Naam deterministisch uit het id, dus een wipe geeft dezelfde alias terug. Geen accounts, geen PII
- Anti-abuse: 1 actieve pin/user + 3u cooldown, absoluut geankerd op `recoverAt + 3u`; rate limits (kills/reacties/tetris)
- Reacties: Sympathy (down) / Good4U (resurrected) / 🤝 handshake; server-side fasecontrole + anonieme per-user Redis-dedupe, optimistic rollback bij netwerkfouten, spectaculaire links-FX + **browser-notificatie in de achtergrond-tab** (`fireReaction` + `ReactionNotify`, `useMyPin` pollt door in background)
- **Je eigen card = je universum achter de muur** (de map-popup van je eigen pin, `PinPopup isMine`): **opent zichzelf INSTANT** (marker `openPopup()` op mount → geen ref/timing-race) bij drop én reload. Bovenaan de arcade: **Campfire of Hope**-presence ("X around the fire") + 🎮 **Tetris** + 📚 **LOLReads**. Géén chat — niks te doen dan wachten, dus speel/lees je de tijd weg. Popup scrollt (max-h 70vh) zodat niks wordt afgekapt
- 🎮 **Campfire Tetris** (`components/Tetris.tsx`): klassiek 10×20, 7-bag randomizer, matrix-rotatie + wall-kicks, ghost-piece, soft/hard-drop, line-clears + score/level/game-over. Game-state in één ref (rAF-loop, geen per-frame React-state; snapshot→state alleen bij zichtbare verandering). Toetsenbord (← → ↑ ↓ space/p) **en** on-screen touch-knoppen. Meldt elke game (best-effort) aan `/api/tetris` → admin + **persoonlijke high-score op de leaderboard**
- 👤 **"X also behind the wall"** — op elke card een persoon-SVG (geen emoji) met pulse + live count van iedereen die nu down is (`stats.active`), zodat je je niet alleen voelt
- **Medals** (30+, klik=bubbel, Share position), **Vibe Kings** leaderboard (met **🎮 Tetris-high per dev**), **Globe of Pain** feed (max 50)
- **Eerlijke persoonlijke streaks** — lokale kalenderdagen i.p.v. UTC; current streak vervalt na een gemiste dag, `bestStreak` bewaart verdiende streak-medals permanent
- **Admin** (`/admin`): online/around-the-fire, totals, providers, landen, grafiek, journey-feed met **geven-land → ontvangst-land** (`🇳🇱 → 🇧🇷`), **🎮 Tetris-plays + 🏆 high score**-tiles + Tetris-high op de leaderboard (gated op actieve pin = anti-abuse)
- Responsive (inklapbare mobiele sheet), 💀 favicon, "powered by CynicalSally"
- **Lore-laag**: deterministische absurde 🩺 diagnose + 🪦 eulogie per pin (`lib/lore.ts`), satirische live **Wall Status**-ticker, 🌱 **Touch-grass quest** per wachttijd, DROPPED-flash toont je "Cause", share-tekst draagt je diagnose
- 🧾 **Dev Down Receipt** — deelbare kassabon-PNG per pin (`next/og`, `/api/receipt/[id]`)
- 📚 **LOLReads** — 12 satirische "survive the outside" artikelen (entry → library-overlay → reader)
- 🌦️ **Wall Weather** — toggle-bare storm-overlay (CircleMarker-bins) · 📟 satirische **Patch Notes** als feed-kaarten
- 🌍 **Ambient down-devs** — wereldwijde floor (45) faked pins zodat de kaart bij binnenkomst altijd leeft (`lib/ambient.ts` + `ensureAmbientPins` in store, throttled via Redis NX-lock, gepipelined). Renderen exact als echte pins en hebben gevarieerde recovery-tijden (20–200m, backdated), maar tellen nooit mee in `KILLS`, `DOWN`, `REVIVED`, owner/leaderboard of admin — interne `ambient`-vlag lekt nooit naar de client
- 📍 **Lokale seeding + arrival** — een **echt nieuwe bezoeker** (1×/device via `takeFirstVisit`, niet bij refresh) krijgt 2–4 faked devs binnen ~50km (`ensureLocalAmbientPins`, eigen index, per-regio throttle 10m + **harde global cap 35**). Desktop focust het dichtstbijzijnde kaartje; mobiel landt alleen in de regio zodat de hoofd-CTA vrij blijft. `/api/whereami?seed=1` gebruikt coarse IP-geo; prod-only zonder gesimuleerde headers
- ⚡ **Schaal-proof map** — viewport-culling + `RENDER_CAP` (alleen on-screen markers in DOM, eigen/gefocuste pin altijd behouden); pin-animaties alléén op **verse** kills/resurrecties (statische halo default, korte self-stopping puls), backdated ambient devs komen rustig binnen (geen opening-explosie); Fireworks gecapt per update + alleen on-screen; **AutoFollowController verwijderd** (joeg de kaart weg). Houdt duizenden pins tegelijk aan.
- 🔔 **Resurrectie-notificaties** — browser-notificatie ("You're resurrected, visit VibeKilled.rip to celebrate") op het exacte recover-moment; toestemming gevraagd ná een succesvolle pin-drop (`lib/notify.ts` + `ResurrectionNotify` in SessionPanel). Precieze timer (werkt in background-tab); closed-tab vereist later Web Push

## ENV (Vercel + .env.local)
- `KV_REST_API_URL` / `KV_REST_API_TOKEN` (Upstash, auto via Marketplace)
- `ADMIN_TOKEN` (admin login) — in Vercel (prod/dev) + .env.local
- `VIBEKILLED_DEV=1` / `NEXT_PUBLIC_VK_DEV=1` — **alleen lokaal** (.env.local), bypass lock + reset-knop

## ARCHITECTUUR (kort)
- `src/lib/store.ts` — alle Redis-ops (pins=hash+TTL, map-zset tot grace-expiry, aparte echte-active-zset tot `recoverAt`, feed/events, counters, lokale current/best streaks, cooldowns, reactie-dedupe, leaderboard, campfire-presence, tetris-stats)
- `src/lib/moderation.ts` — links strippen + haatspeech weigeren
- `src/lib/achievements.ts` — medals over meerdere metrics
- API: `/api/pins`(+`/[id]`,`/react`), `/feed`, `/stats`, `/leaderboard`, `/me`, `/campfire`, `/presence`, `/tetris`, `/admin/stats`
- `src/components/Tetris.tsx` — zelfstandige game-engine (pure helpers + 1 component), portal-overlay; `recordTetris()` in store (plays + globale + per-user high) + `/api/tetris`-route + `reportTetris()` client-fn
- `src/components/ReactionNotify.tsx` — altijd-gemounte watcher die `fireReaction` afvuurt op inkomende sympathy/Good4U/🤝 (achtergrond-tab)

## ARCHIEF
- 1 aug 2026 (live): systeemaudit — mobiele CTA direct en blijvend bereikbaar, korte-view modal/notificatie strakker, echte down/revived-cijfers, local-day current/best streaks, cooldown geankerd aan recoverAt, server-dedupe/fasecontrole en query/optimistic reparaties (zie `/plan/session-2026-08-01.md`)
- 5 jul 2026 (sessie 5): systeem-brede opschoon/upgrade-pass — Globe of Pain v2 (twee-lagen ritme + eerlijke backdated tijden + full-height rails), resurrection-race/atomic pin-lock/ambient-admin-lek server-side gefixt, mobiele overlaps weg, 🎵 Now Playing vanaf CynicalSally-backend, KillModal kloktijd-picker ("back at 20:25"), ProviderDot/durLabel-dedupe + dead code weg, `/api/chat/join`→`/api/campfire` (zie `/plan/session-2026-07-05.md`)
- 1 jul 2026 (sessie 3): eigen-card self-open (instant), reactie-notificaties, "X also behind the wall"-badge, admin geven→ontvangst-land + Tetris-high op leaderboard, StartupBar weg, **alle dode chat-code opgeruimd** (zie `/plan/session-2026-06-30.md`)
- 30 jun 2026 (sessie 2): Campfire → arcade (volledig speelbare **Tetris** + LOLReads, chat verwijderd uit UI), admin Tetris-stats, StartupBar-widget in `<head>` (zie `/plan/session-2026-06-30.md`)
- 30 jun 2026: durable anonieme identiteit — server-set `vk_uid`-cookie (`proxy.ts`) + localStorage-mirror, deterministische naam; profiel overleeft Safari/iOS-ITP-wissen (zie `/plan/session-2026-06-30.md`)
- 25 jun 2026: van 0 → volledige live hub gebouwd (zie `/plan/session-2026-06-25.md`)
- 26 jun 2026: stealth admin chat, ronde kill-CTA, map random-refresh/glitch fix + begrensde wereld (zie `/plan/session-2026-06-26.md`)
