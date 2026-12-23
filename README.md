# VibeKilled.rip

Live AI service status, an outage chat, optional email invitations and Radio Flamingo. The current app runs on Cloudflare Workers. See [the project history](VIBEKILLED.md), [design and artwork](plan/gathering-design.md), [moderation and GIF search](plan/gathering-community.md) and [the release notes](plan/session-2026-12-18.md).

## Local development

Use Node 22.19+ and npm. The dev script binds to localhost and uses the disposable keys in `.dev.vars.example`. Telegram is disabled there. Leave the two Telegram variables and `OWNER_EMAIL` empty locally.

```sh
npm ci
npm run dev
```

Open [the site](http://127.0.0.1:5198/) or [the dashboard](http://127.0.0.1:5198/admin). Use `local-preview-only` for the local dashboard. The first page visit starts the backup monitor. A local scheduled event can be exercised at `/__scheduled`. Run `npm run site` after changing client source or static files.

## Verification

- `npm run build` checks Worker and browser types, compiles the browser assets and dry-runs Wrangler.
- After building, `npm test` exercises feeds, transitions, timers, chat, rate limits, privacy, the public HTML, MCP, GIF selection and email consent, expiry, batches and deduplication. The test Worker uses local Cloudflare bindings. Delivery to real email and Telegram recipients is disabled.
- `npm run test:browser` runs the built site in isolated headless Chrome with real radio playback. Set `CHROME_PATH` outside macOS. Optional `SHOTS=.local/release/<new-directory>` and `RADIO_SHOTS=.local/release/<new-radio-directory>` save QA evidence. `MAKE_SHARE=1` renders the social preview. Rebuild the static files afterwards.
- `node tests/live.mjs` verifies HTTPS, both web hosts, the public board, a private dashboard session, Telegram connectivity, the social preview, silence on arrival, real homepage radio playback, audience stats and disabled rehearsal after the final deployment. It needs the local admin key. It intercepts analytics in the isolated browser and sends no messages.
- `npm run types` refreshes generated bindings after a Wrangler configuration change.
- `node tests/discovery.mjs` checks eight responsive guides, the full email journey and dashboard counters. `node tests/gifs.mjs` uses mock media. Run `VK_REAL_GIFS=1 node tests/gifs.mjs` to exercise a real public search inside a local simulated outage. Use `DISCOVERY_SHOTS` or `GIF_SHOTS` to keep screenshots.

## Production

The production entry point is `worker/index.ts`. Static files come from `site/static` and the bundled client code in `dist`. Keep the old Next.js sources, their pre-existing worktree changes and the former Vercel release separate. The current Worker does not serve the old routes or access the old Redis database.

An authorized production deployment uses `npm run deploy` in the Cloudflare account with the existing Worker and its six encrypted secrets. `OWNER_EMAIL` receives a notice about each new subscriber, and a deployment stops without it. Keep `ADMIN_TOKEN`, `SESSION_KEY`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` out of source, logs, URLs and client bundles. `INDEXNOW_KEY` serves only the site ownership proof described below. The receiver is Thomas's private OutreachEngine chat. Never select its group ID. The dashboard at `/admin` exchanges the admin key for an eight-hour HttpOnly cookie. A guest cookie lasts one day.

The Worker polls the official feeds listed in `worker/sources.ts` every minute. The Monitor object reschedules a backup alarm on each reading. When a status feed returns HTTP 429, the Worker skips the fallback and news request for that host. Cron and the backup alarm respect any valid `Retry-After` deadline in the same Durable Object. A failed or skipped reading stays unconfirmed. The service details and dashboard show the previous full check as history. Only current readings can establish an outage or recovery.

A partial or major outage opens a room and queues one alert per affected product. Overlapping failures share a room. Two recovery readings at least 40 seconds apart close it. A room without confirmed outage evidence expires after ten minutes. Recent vendor reports are context only. Mistral's summary provides both component status and its current incidents in one request. Avoid manually editing the timeline.

`Gathering` stores at most 80 messages while the room is open. The Worker issues visitors a signed identity, the room assigns temporary aliases and moderates messages, and closure deletes messages and memberships. Aggregate counts remain. The daily `Visits` objects expire after eight days. They keep the country and nearest town that Cloudflare estimates for an action, and add up how long a browser used the page. The page reports every 45 seconds while it is visible or plays music, and once when it is hidden. Ninety seconds of silence ends a visit; a return within half an hour continues it. The admin interface exposes real-time moderation and traffic metrics. It has no way to change a service status or force a room open.

## Status pages and discovery

`shared/services.ts` defines the eight public slugs, descriptions and waiting tips. `worker/discovery.ts` renders metadata, structured data, `/developers`, `/llms.txt` and `/sitemap.xml`. `/?service=codex` redirects to `/is-codex-down` and keeps campaign parameters. `POST /mcp` serves read-only status, search and fetch through Streamable HTTP. See [the live integration guide](https://vibekilled.rip/developers). No tool accepts external URLs or reads private information.

For a release that changes the public pages, `node --import tsx scripts/indexnow.mjs --check` verifies the existing root proof and all live canonical URLs. `--submit` also sends the URL list to [IndexNow](https://www.indexnow.org/documentation). Use it once per relevant release. The original setup used `--init` to create the ignored `.local/indexnow.json` and `wrangler deploy --secrets-file .local/indexnow.json` to supply `INDEXNOW_KEY`. Routine deployments preserve that secret. Acknowledgement does not imply publication in search results.

## Invitations and chat

Cloudflare Email Sending on `vibekilled.rip` is bound as `EMAIL` with sender `Dead@VibeKilled.rip`. Check the setup using `node_modules/.bin/wrangler email sending settings vibekilled.rip`. There is no reply inbox. Preserve both SQLite migrations in `wrangler.jsonc`. Migration `v2` adds `Invitations`, named `opt-in-v1`. Its encrypted addresses and lookups depend on `SESSION_KEY`. Migrate those records before rotating that secret.

`POST /api/invites` requires a closed room, a guest session and the same origin. Requests have a 30-minute cooldown per address, a limit of four per minute per IP at the edge and a daily cap of 100 confirmation requests. A GET never confirms or removes an address. The POST requires the email token. Both messages support one-click removal. Only confirmed subscribers are eligible. The first matching outage triggers at most one invitation per gathering. Batches of six continue on the Durable Object alarm. Ambiguous sends are counted as failures and never blindly retried. A rate limit refusal (`E_RATE_LIMIT_EXCEEDED` in `error.code`) is certain, so that invitation goes out ten seconds later. The first confirmation of an address also sends one notice to `OWNER_EMAIL`, with the chosen service and the size of the list, never the address. A failed notice is tried again every 30 minutes for a day. The `tally` table keeps the number of invitations sent and people who left per chosen service, without an end date. Watch the dashboard and Cloudflare sending quota as the list grows.

Each visitor has a room-specific honorary title. `POST /api/gifs` accepts searches only for connected guests. The [GifSnap public endpoint](https://gifsnap.com/docs) requires no key at release time. Search terms and result metadata are filtered, community uploads are excluded, and only exact GifSnap CDN paths can pass. The WebSocket accepts a single-use choice bound to one guest for three minutes. Recipients explicitly reveal images. The provider has no reliable image rating in this response. Text and GIF messages share deletion, muting, throttling and cleanup.

## Radio Flamingo

The homepage and room share a single player in `site/radio/player.ts`. Status checks and automatic gate changes never request audio. A click on the homepage player starts the programme regardless of room status. That music continues through joining and leaving. Music started inside the room stops at exit. An explicit pause or mute takes precedence on entry. The homepage artwork is the original Radio Flamingo mark from Web Is Wild.

After playback starts, a daily pseudonymous browser key and a separate per-tab key keep listener counts distinct. The browser reports playback changes and refreshes active sessions every 45 seconds. The dashboard shows an estimate of current listeners based on the last 90 seconds, plus unique browsers today in UTC. A browser can appear under both locations and counts only once in the total. The per-room counters still use the chat WebSocket.

## Release rehearsal

`tests/fixture.ts` belongs to local testing only. Never deploy that entrypoint. `tests/release-worker.ts` is a separate, temporary release test for an authorized rollout. It runs the normal public monitor and uses the same scheduled ticks to parse isolated sample data for two minutes of partial Claude failure followed by recovery. A private admin session and an explicit `REHEARSAL_AT` millisecond timestamp are required to view that timeline. No test alert is queued and test visits are excluded. `tests/deployed.mjs` targets the project’s own temporary workers.dev hostname or, with `--apex`, the verified project domain. It checks the private banner before joining. The read-only Telegram check uses `getChat` and returns only a boolean.

Always return to the production entrypoint without the test variable after a rehearsal. Confirm both hosts, HTTPS, public checks in two consecutive minutes, authenticated dashboard access, denial without authentication and zero public test pollution. The public timeline should never be seeded with demo visitors or incidents.
