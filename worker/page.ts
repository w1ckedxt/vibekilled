import { services, titles, type Service, type Board } from '../shared/model';
import { projects } from '../shared/projects';
import { activity, brand, icon, serviceRows } from '../shared/view';
import { discoveryTags, guide } from './discovery';

const marks: Record<string, string> = {
  oooh: '<img src="/card/oooh.svg" width="151" height="52" alt="oooh!">',
  pushtheme: '<img src="/card/push-light.svg" width="227" height="45" alt="pushTheme">',
  webiswild: '<span class="chrome">WebIsWild<span>.com</span></span>',
  sleevekit: '<span class="sleeve"><img src="/card/sleevekit.svg" width="40" height="40" alt="">Sleevekit</span>',
  thokal: '<span class="sun">th<svg viewBox="0 0 24 24" fill="#ffc531" aria-label="o"><svg width="24" height="15.4" overflow="hidden"><circle cx="12" cy="13" r="9.4"/></svg><rect x="1" y="16.6" width="22" height="1.7" rx=".85"/><rect x="6" y="19.6" width="12" height="1.5" rx=".75" opacity=".7"/><rect x="9" y="22.2" width="6" height="1.3" rx=".65" opacity=".45"/></svg>kal</span>',
};

function tickets() {
  return projects.map(p => `<li class="ticket"><a href="${p.url}?utm_source=vibekilled&amp;utm_medium=card" target="_blank" rel="noopener" data-ticket="${p.id}" aria-label="${p.name}. ${p.line} ${p.action}">
    <span class="frame"><svg class="rim" aria-hidden="true" width="100%" height="100%">
      <rect x="0" y="0" width="100%" height="100%" rx="14"/><rect x="0" y="0" width="100%" height="100%" rx="14"/>
    </svg><span class="face"><span class="print"><img src="/card/${p.id}.webp" width="640" height="560" alt="" loading="lazy" draggable="false"></span>
    <span class="stub"><span class="name">${marks[p.id]}</span><span class="line">${p.line}</span></span>
    <span class="action">${p.action}${icon('out',18)}</span><span class="foil" aria-hidden="true"></span></span>
    <span class="glint" aria-hidden="true"></span></span></a></li>`).join('');
}
const close = '<button class="icon close" aria-label="Close dialog">'+icon('close')+'</button>';
function invitation(board:Board, focus?:Service) {
  return `<section id="invite" aria-labelledby="invite-title" ${board.active?'hidden':''}>
    <div><h2 id="invite-title">Invite me to the next outage</h2>
    <p>One email per gathering. Confirm by email and unsubscribe anytime.</p></div>
    <form method="post" id="invite-form" action="/api/invites">
      <label class="trap" aria-hidden="true">Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
      <select aria-label="Which service should trigger an invitation?" name="service">
        <option value="all">Any AI service</option>
        ${services.map(id=>'<option value="'+id+'"'+(id===focus?' selected':'')+'>'+titles[id]+'</option>').join('')}
      </select>
      <input id="email" type="email" name="email" autocomplete="email" aria-label="Email address" placeholder="you@example.com" maxlength="254" required>
      <button type="submit">Invite me</button>
    </form>
    <p id="invite-message" role="status"></p>
  </section>`;
}
const station = `<section class="receiver" id="flamingo" aria-label="Radio Flamingo">
  <button id="radio-power" type="button" aria-label="Play Radio Flamingo" aria-describedby="radio-track">
    <img alt="" src="/art/flamingo.webp" width="1100" height="733">
    <span class="dial-key" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
        <path class="play-mark" d="M6 4.8a1.5 1.5 0 0 1 2.3-1.3l12 7.2a1.5 1.5 0 0 1 0 2.6l-12 7.2A1.5 1.5 0 0 1 6 19.2Z"/>
        <path class="pause-mark" d="M5 4h5v16H5zm9 0h5v16h-5z"/>
      </svg>
    </span>
    <span class="dial-copy"><strong>Radio Flamingo <span class="levels" aria-hidden="true"><i></i><i></i><i></i><i></i></span></strong>
      <span id="radio-track" aria-live="polite">Listen live<span> · Music by Thomas Geelens</span></span>
    </span>
  </button>
  <div class="tuner" aria-hidden="true"><i></i><b>102.6</b><i></i></div>
  <div class="level">
    <button id="radio-mute" aria-label="Mute radio" type="button">
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11 4 5 9H2v6h3l6 5z"/><path class="sound-mark" d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/><path class="mute-mark" d="m16 9 6 6m0-6-6 6"/>
      </svg>
    </button>
    <input type="range" min="0" max="100" value="48" aria-label="Radio volume" id="radio-volume">
  </div>
</section>`;

export function landing(board: Board, test: boolean, focus?:Service) {
  const img = '/art/'+(board.active?'open':'closed')+'.webp';
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${discoveryTags(focus)}
<meta name="theme-color" content="#100f20">
<link rel="preload" href="/fonts/pixel.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${img}" as="image"><link rel="stylesheet" href="/app.css">
<script type="module" src="/app.js"></script></head>
<body${test?' data-test="true"':''}${focus?' data-service="'+focus+'"':''}>
${test?'<div class="rehearsal">Private test · Simulated status · No public counts or alerts</div>':''}
<header class="wrap">${brand}<nav aria-label="Main">${focus?'<a class="here" href="/">All services</a>':'<a class="here" href="#services">Live status</a>'}<button data-history>Gatherings</button><button aria-label="How it works" data-help>${icon('help',17)}How it works</button></nav></header>
<main class="wrap">
<section class="hero" aria-live="polite">
  <img id="scene" alt="" src="${img}" width="2172" height="724" fetchpriority="high">
  <div id="hero-text">${activity(board,focus)}</div>
</section>
${station}
${test?'':invitation(board,focus)}
<div class="columns">
<section id="services">
  <div class="section-title"><h2>${icon('status',23)}Service status</h2>
  <button id="check" title="Refresh status" aria-label="Refresh status"><span id="last-check">Checking…</span>${icon('refresh',15)}</button></div>
  <div class="panel" id="list">${serviceRows(board,focus,true)}</div>
  <p class="fine">Checked every minute using official status pages. <button data-help>How we check</button><br>
    <span id="last-measurement">${board.checkedAt?'Latest check '+new Date(board.checkedAt).toUTCString():'Waiting for the first check.'}</span></p>
</section>
<aside>
  ${focus?guide(focus,!!board.active):''}
  <section id="gatherings">
    <div class="section-title"><h2>${icon('book',22)}Gatherings</h2><button class="more" data-history>View log ${icon('arrow',16)}</button></div>
    <div class="panel" id="latest"></div>
  </section>
  <section id="reports" hidden><div class="section-title"><h2>${icon('reports',21)}Recent reports</h2></div>
  <div id="news" class="panel"></div></section>
</aside>
</div>
<section class="sponsors" aria-label="Projects by Lifthill Studio">
  <div class="section-title"><h2>While you wait</h2><a href="https://lifthill.studio/" target="_blank" rel="noopener">More from Lifthill Studio ${icon('out',16)}</a></div>
  <ul class="rail">${tickets()}</ul>
</section>
</main>
<footer class="wrap"><span>Made by <a href="https://lifthill.studio/">Lifthill Studio</a></span>
<a href="/developers">API &amp; MCP</a><button data-help>About &amp; privacy</button><button id="share">${icon('share',15)}Share</button></footer>
<dialog id="help" aria-labelledby="help-title"><div class="dialog-body">
${close}<img src="/ghost.svg" width="45" height="45" alt=""><h2 id="help-title">Hear ye, hear ye!</h2>
<p>When the machines stop talking, the humans get a turn. If an AI service goes down, these gates open for everyone.</p>
<h3>When do we gather?</h3>
<p>Every minute we check the official service reports. Open a row to see exactly what we track. A partial or major outage opens one shared room, even if it affects only some users or regions.</p>
<p>Timers start when we first detect the outage. Slowness, maintenance and missing reports don’t open the room. A green light means no outage was reported on those components. Reports can lag behind what you see.</p>
<h3>Can I listen when the gates are closed?</h3>
<p>Yes! Press play under the gates to listen to <a href="https://webiswild.com/radio" target="_blank" rel="noopener">Radio Flamingo</a> anytime. Thomas Geelens makes the music. The hosts use AI voices.</p>
<h3>What happens inside?</h3>
<p>You get a temporary name and a thoroughly unearned title. The radio starts on entry unless you’ve paused or muted it. If you started listening on the homepage, the music carries on when you leave.</p>
<p>Be kind. No links, swearing, spam or personal details. Everyone inside can see your messages and country flag. Moderators can remove messages and mute guests.</p>
<p>GIFs are optional. <a href="https://gifsnap.com/privacy" target="_blank" rel="noopener noreferrer">GifSnap</a> receives your search words and may save them. Images load from its servers when you search or reveal a GIF. We don’t send your chat name or email to GifSnap. Results are filtered by text and may still contain surprises.</p>
<h3>When everyone heads home</h3>
<p>After two checks without an outage we close the room, stop music started in the chat and clear the messages. We also close if the outage goes unconfirmed for ten minutes. The log keeps the times and counts.</p>
<h3>Privacy</h3>
<p>Invitations are optional. Confirming an address sets its service choice. We keep it separately from chat until you unsubscribe. Unconfirmed requests expire after a day. You can always join without email.</p>
<p>A first-party cookie lasting one day helps count a browser once per gathering. Cloudflare estimates your country and nearest town from your connection, never your precise location. To leave programs out of the numbers, we look at the browser's name and the network it calls from, without keeping either; a visit without a source counts once you touch the page or after ten seconds. For up to eight days the studio sees visits with that estimate, how long they lasted, listener counts, referral categories and clicks. For the radio we keep some numbers for longer: how long each station and song was listened to, on which site and from which country. None of it says who listened. No advertising trackers. This independent site is unaffiliated with the services shown.</p>
</div></dialog>
<dialog id="archive" aria-labelledby="archive-title"><div class="dialog-body">${close}
<h2 id="archive-title">Gathering log</h2><p id="archive-count"></p><div id="entries"></div>
<button hidden id="older" class="more">Load older gatherings</button></div></dialog>
<dialog id="room" aria-labelledby="room-title">
  <div class="room-top"><div><h2 id="room-title">The gathering</h2><div class="timers" id="room-timers"></div><span id="population">Joining…</span></div>
    <button class="close exit">Leave ${icon('close',17)}</button></div>
  <div class="radio"><button type="button" class="radio-switch" id="power" aria-label="Pause radio">Ⅱ</button>
    <div><strong>Radio Flamingo</strong><span id="playing" aria-live="polite">Tuning in…</span></div>
    <input type="range" min="0" max="100" value="48" aria-label="Radio volume" id="volume">
  </div>
  <div id="lines" role="log" aria-live="polite" aria-label="Chat messages" tabindex="0"></div>
  <div class="composer"><div id="feedback" aria-live="polite"></div>
  <div class="chat-actions"><button type="button" id="gif-open" aria-label="Search GIFs" aria-haspopup="dialog" disabled>GIF</button>
  <form id="say"><input type="text" name="message" autocomplete="off" placeholder="Say something kind…" maxlength="200" required aria-label="Message" disabled>
  <button type="submit" aria-label="Send message" disabled>${icon('send')}</button></form></div>
  <small>Be kind. No links or swearing. Messages disappear at closing.</small></div>
</dialog>
<dialog id="gifs" aria-labelledby="gif-heading"><div class="dialog-body">
  ${close}<h2 id="gif-heading">Say it with a GIF</h2>
  <div id="gif-pick">
    <p>Search via GifSnap. Keep personal details out of your search.</p>
    <form id="gif-search" method="dialog">
      <input type="search" aria-label="Search GifSnap" autocomplete="off" placeholder="e.g. server on fire" minlength="2" maxlength="48" autofocus required>
      <button type="submit">Search</button>
    </form>
    <div id="gif-status" role="status">Try “waiting”, “laundry” or “cat typing”.</div>
    <div id="gif-results"></div>
    <button id="gif-next" class="more" hidden>More GIFs ${icon('arrow',16)}</button>
  </div>
  <div id="gif-confirm" hidden>
    <div id="gif-preview"></div><p id="gif-credit" role="status"></p>
    <div><button id="gif-back">Go back</button><button id="gif-send" disabled>Send GIF</button></div>
  </div>
</div></dialog>
<div id="toast" role="status" hidden></div>
<noscript>Turn on JavaScript for automatic updates, the gathering log and live chat.</noscript>
<script type="application/json" id="initial">${JSON.stringify(board).replaceAll('<','\\u003c')}</script>
</body></html>`;
}
