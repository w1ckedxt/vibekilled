# VibeKilled.rip — Dev Down Detector

> Misery-loves-company hub voor developers die de rate-limit-muur raken.
> Even samenkomen achter de muur, en weer door. 💀🔥

---

## STATUS — 10 jul 2026
🟠 **Custom domain tijdelijk down** — vibekilled.rip is 10 jul gesuspendeerd door registrar-backend **Key-Systems** (Hostnet resellt .rip) wegens verlopen **ICANN e-mailverificatie**; registry zette de NS op `emailverification.info`. Verificatiemail ging naar registrant-adres `hello@lifthill.studio` (niet Gmail) en was daarom gemist. **Validatie is voltooid (code 200)**; wachten op de NS-flip terug naar Hostnet (kan enkele uren duren). Check: `dig +short NS vibekilled.rip`. App zelf draait gewoon door op https://vibekilled.vercel.app. Hostnet/Vercel-config was en is correct — niets aanpassen. Zie `/plan/session-2026-07-10.md`.
🟢 App **LIVE** op vibekilled.vercel.app (en weer op vibekilled.rip zodra de flip door is)
Volledige feature-set draait in productie. Git gesynced & gepusht.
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
- [ ] **NS-flip checken** (`dig +short NS vibekilled.rip` → moet `ns01/ns02.hostnet.nl` zijn); zo niet volgende ochtend → Hostnet bellen (validatie voltooid, reinstatement pushen). Daarna: registrant-e-mail fixen zodat dit niet nóg eens gebeurt (zie `/plan/session-2026-07-10.md`)
- [x] **Sessie 5 (5 jul): systeem-pass** — feed v2 (ritme + eerlijke tijden + full-height rail), resurrection-race + atomic pin-lock + ambient-admin-lek server-side, mobiele overlaps, Now Playing (CynicalSally-bron), KillModal kloktijd-picker, ProviderDot/durLabel-dedupe, dead code weg (zie `/plan/session-2026-07-05.md`)
- [ ] Op echt device: kloktijd-drop-flow + mobiele card-flow voelen; LandingNotify-banner evt. onder de filter
- [x] **Instant optimistic drop** — card verschijnt op de klik-frame (geen netwerk-wait): `dropPin`/`buildOptimisticPin`/`openMyCard` + server-reconcile/rollback op de achtergrond; `MapView` `snap`-focus; coarse loc voor iedereen bij load (geen reconcile-sprong)
- [x] **Premium eigen card** — `PinPopup` gesplitst in `MyStoneCard` (glow-halo, ★ You-chip, gloeiende naam, klok-hero-countdown, `vk-mine-reveal`) vs compacte `VisitorCard`; `KillModal` = pure form (`DropForm`); `DropFlash` afgeslankt tot snelle boom
- [ ] Live testen: voelt de drop→card écht instant op device? DropFlash-boom niet te veel/te weinig? Card-vibe genoeg "wow"?
- [ ] Edge: netwerk >3s → tijdelijke pin 404't bij `useMyPin`-refetch vóór reconcile (self-healt bij reconcile) — checken of dit ooit zichtbaar knippert
- [x] **Durable anonieme identiteit** — `proxy.ts` zet `vk_uid` als server-cookie (~400d, sliding); `identity.ts` localStorage-first + cookie-mirror, naam deterministisch uit id. Profiel bouwt nu op over bezoeken, ITP-proof
- [x] Campfire **host-welkom** (lokaal per bezoeker, scrollt weg, weg na 30s) — geen flood bij anderen
- [x] Feed-vlaggen **groter & duidelijker** (22px + gouden van-land→naar-land pijl)
- [x] Stats: publiek houdt ambient-pomp, **admin = alleen echte cijfers** (`realActive()`)
- [x] **Map vliegt live** naar nieuwe échte down (`vk:lastkill`-signaal, ambient nooit; bot-illusie blijft intact)
- [x] **Notificatie-permission meteen bij landen** (`LandingNotify`, gesture-safe Enable, 1× per device)
- [x] Map-herhaling bij uitzoomen opgelost (minZoom 3 + noWrap + maxBounds) — bevestigd "tight"
- [x] Ambient down-devs (wereldwijde floor + lokale seeding op 1e bezoek) + arrival landt op dichtstbijzijnde kaartje — live & geverifieerd
- [x] Resurrectie-notificaties (browser-permissie ná pin-drop) — live
- [x] Schaal-fixes: caps, viewport-culling, fresh-only animaties, geen auto-follow chase — live
- [ ] Op telefoon checken: arrival-landing + feel (geen jank), ronde "I've been hit" CTA vs bottom-sheet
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
- **Grote ronde "I've been hit" CTA** (💀+⚔️, "rate-limited? BAM"); nieuwe kills → zachte auto-pan (uit terwijl je zelf down bent)
- Kill-flow + privacy-jitter + last words (gemodereerd: geen links/haat, scheldwoorden ok)
- **Anoniem profiel dat opbouwt**: identiteit verankerd in een server-set first-party cookie (`vk_uid`, Next 16 `proxy.ts`, ~400d sliding) + localStorage-mirror; `identity.ts` reconciliëert localStorage-first (bestaande profielen blijven) en valt terug op de cookie als localStorage gewist is (Safari/iOS ITP, private mode). Naam deterministisch uit het id, dus een wipe geeft dezelfde alias terug. Geen accounts, geen PII
- Anti-abuse: 1 actieve pin/user + 3u cooldown; rate limits (kills/reacties/tetris)
- Reacties: Sympathy (down) / Good4U (resurrected) / 🤝 handshake; spectaculaire links-FX + **browser-notificatie in de achtergrond-tab** (`fireReaction` + `ReactionNotify`, `useMyPin` pollt door in background)
- **Je eigen card = je universum achter de muur** (de map-popup van je eigen pin, `PinPopup isMine`): **opent zichzelf INSTANT** (marker `openPopup()` op mount → geen ref/timing-race) bij drop én reload. Bovenaan de arcade: **Campfire of Hope**-presence ("X around the fire") + 🎮 **Tetris** + 📚 **LOLReads**. Géén chat — niks te doen dan wachten, dus speel/lees je de tijd weg. Popup scrollt (max-h 70vh) zodat niks wordt afgekapt
- 🎮 **Campfire Tetris** (`components/Tetris.tsx`): klassiek 10×20, 7-bag randomizer, matrix-rotatie + wall-kicks, ghost-piece, soft/hard-drop, line-clears + score/level/game-over. Game-state in één ref (rAF-loop, geen per-frame React-state; snapshot→state alleen bij zichtbare verandering). Toetsenbord (← → ↑ ↓ space/p) **en** on-screen touch-knoppen. Meldt elke game (best-effort) aan `/api/tetris` → admin + **persoonlijke high-score op de leaderboard**
- 👤 **"X also behind the wall"** — op elke card een persoon-SVG (geen emoji) met pulse + live count van iedereen die nu down is (`stats.active`), zodat je je niet alleen voelt
- **Medals** (30+, klik=bubbel, Share position), **Vibe Kings** leaderboard (met **🎮 Tetris-high per dev**), **Globe of Pain** feed (max 50)
- **Admin** (`/admin`): online/around-the-fire, totals, providers, landen, grafiek, journey-feed met **geven-land → ontvangst-land** (`🇳🇱 → 🇧🇷`), **🎮 Tetris-plays + 🏆 high score**-tiles + Tetris-high op de leaderboard (gated op actieve pin = anti-abuse)
- Responsive (inklapbare mobiele sheet), 💀 favicon, "powered by CynicalSally"
- **Lore-laag**: deterministische absurde 🩺 diagnose + 🪦 eulogie per pin (`lib/lore.ts`), satirische live **Wall Status**-ticker, 🌱 **Touch-grass quest** per wachttijd, DROPPED-flash toont je "Cause", share-tekst draagt je diagnose
- 🧾 **Dev Down Receipt** — deelbare kassabon-PNG per pin (`next/og`, `/api/receipt/[id]`)
- 📚 **LOLReads** — 12 satirische "survive the outside" artikelen (entry → library-overlay → reader)
- 🌦️ **Wall Weather** — toggle-bare storm-overlay (CircleMarker-bins) · 📟 satirische **Patch Notes** als feed-kaarten
- 🌍 **Ambient down-devs** — wereldwijde floor (45) faked pins zodat de kaart bij binnenkomst altijd leeft (`lib/ambient.ts` + `ensureAmbientPins` in store, throttled via Redis NX-lock, gepipelined). Renderen exact als echte pins, gevarieerde recovery-tijden (20–200m, backdated) zodat het organisch voelt, maar tellen NIET in echte analytics (geen owner/leaderboard/kills/admin) — interne `ambient`-vlag lekt nooit naar de client
- 📍 **Lokale seeding + arrival** — een **echt nieuwe bezoeker** (1×/device via `takeFirstVisit`, niet bij refresh) krijgt 2–4 faked devs binnen ~50km van zichzelf (`ensureLocalAmbientPins`, eigen index, per-regio throttle 10m + **harde global cap 35**) + de kaart **landt op het dichtstbijzijnde kaartje** zodat je meteen sympathy/Good4U kunt tikken (`/api/whereami?seed=1` coarse IP-geo → `nearestPin` → focus). Prod-only (lokaal geen IP-headers)
- ⚡ **Schaal-proof map** — viewport-culling + `RENDER_CAP` (alleen on-screen markers in DOM, eigen/gefocuste pin altijd behouden); pin-animaties alléén op **verse** kills/resurrecties (statische halo default, korte self-stopping puls), backdated ambient devs komen rustig binnen (geen opening-explosie); Fireworks gecapt per update + alleen on-screen; **AutoFollowController verwijderd** (joeg de kaart weg). Houdt duizenden pins tegelijk aan.
- 🔔 **Resurrectie-notificaties** — browser-notificatie ("You're resurrected, visit VibeKilled.rip to celebrate") op het exacte recover-moment; toestemming gevraagd ná een succesvolle pin-drop (`lib/notify.ts` + `ResurrectionNotify` in SessionPanel). Precieze timer (werkt in background-tab); closed-tab vereist later Web Push

## ENV (Vercel + .env.local)
- `KV_REST_API_URL` / `KV_REST_API_TOKEN` (Upstash, auto via Marketplace)
- `ADMIN_TOKEN` (admin login) — in Vercel (prod/dev) + .env.local
- `VIBEKILLED_DEV=1` / `NEXT_PUBLIC_VK_DEV=1` — **alleen lokaal** (.env.local), bypass lock + reset-knop

## ARCHITECTUUR (kort)
- `src/lib/store.ts` — alle Redis-ops (pins=hash+TTL, zset-index self-prune, feed/events lists, counters, leaderboard, campfire-presence, tetris-stats)
- `src/lib/moderation.ts` — links strippen + haatspeech weigeren
- `src/lib/achievements.ts` — medals over meerdere metrics
- API: `/api/pins`(+`/[id]`,`/react`), `/feed`, `/stats`, `/leaderboard`, `/me`, `/chat/join` (presence), `/presence`, `/tetris`, `/admin/stats`
- `src/components/Tetris.tsx` — zelfstandige game-engine (pure helpers + 1 component), portal-overlay; `recordTetris()` in store (plays + globale + per-user high) + `/api/tetris`-route + `reportTetris()` client-fn
- `src/components/ReactionNotify.tsx` — altijd-gemounte watcher die `fireReaction` afvuurt op inkomende sympathy/Good4U/🤝 (achtergrond-tab)

## ARCHIEF
- 5 jul 2026 (sessie 5): systeem-brede opschoon/upgrade-pass — Globe of Pain v2 (twee-lagen ritme + eerlijke backdated tijden + full-height rails), resurrection-race/atomic pin-lock/ambient-admin-lek server-side gefixt, mobiele overlaps weg, 🎵 Now Playing vanaf CynicalSally-backend, KillModal kloktijd-picker ("back at 20:25"), ProviderDot/durLabel-dedupe + dead code weg, `/api/chat/join`→`/api/campfire` (zie `/plan/session-2026-07-05.md`)
- 1 jul 2026 (sessie 3): eigen-card self-open (instant), reactie-notificaties, "X also behind the wall"-badge, admin geven→ontvangst-land + Tetris-high op leaderboard, StartupBar weg, **alle dode chat-code opgeruimd** (zie `/plan/session-2026-06-30.md`)
- 30 jun 2026 (sessie 2): Campfire → arcade (volledig speelbare **Tetris** + LOLReads, chat verwijderd uit UI), admin Tetris-stats, StartupBar-widget in `<head>` (zie `/plan/session-2026-06-30.md`)
- 30 jun 2026: durable anonieme identiteit — server-set `vk_uid`-cookie (`proxy.ts`) + localStorage-mirror, deterministische naam; profiel overleeft Safari/iOS-ITP-wissen (zie `/plan/session-2026-06-30.md`)
- 25 jun 2026: van 0 → volledige live hub gebouwd (zie `/plan/session-2026-06-25.md`)
- 26 jun 2026: stealth admin chat, ronde kill-CTA, map random-refresh/glitch fix + begrensde wereld (zie `/plan/session-2026-06-26.md`)
