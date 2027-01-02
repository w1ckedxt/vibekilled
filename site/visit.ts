import type { RadioPresence, Service } from '../shared/model';
import { endpoint, rehearsal } from './dom';

// A visit without a source counts once somebody is really there: at the first touch, or after ten seconds in sight.
const enough = 10_000;
const touches = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown'];

// Returns what the page reports through. Nothing is kept on the device.
export function visitCounter(channel: string, landing?: Service) {
  let certain = channel !== 'Direct', touched = false, sight = 0, since = 0, timer = 0;
  // What happened before the visit was certain, in order. It follows the view.
  const held: string[] = [];
  function send(action: string, radio?: RadioPresence, extra?: {wait?: true; waited?: number}) {
    if (rehearsal) return;
    void fetch(endpoint('visit'), {method: 'POST', keepalive: true, body: JSON.stringify({action, channel, radio,
      landing: action === 'view' ? landing : undefined, touched: touched || undefined,
      steered: navigator.webdriver || undefined, ...extra})}).catch(() => undefined);
  }
  function confirm() {
    if (certain) return;
    certain = true;
    clearTimeout(timer);
    send('view', undefined, {waited: Math.round(sight + (since ? Date.now() - since : 0))});
    for (const action of held.splice(0)) send(action);
  }
  // Only time in sight adds up. A hidden tab waits.
  function look() {
    clearTimeout(timer);
    if (since) sight += Date.now() - since;
    since = 0;
    if (certain || document.hidden) return;
    since = Date.now();
    timer = window.setTimeout(confirm, enough - sight);
  }
  function touch(event: Event) {
    // A page that moves under a resting mouse is no hand.
    if (!event.isTrusted || event.type === 'pointermove' &&
      !(event as PointerEvent).movementX && !(event as PointerEvent).movementY) return;
    for (const type of touches) removeEventListener(type, touch, true);
    touched = true;
    if (certain) send('touch');
    else confirm();
  }
  for (const type of touches) addEventListener(type, touch, {capture: true, passive: true});
  document.addEventListener('visibilitychange', look);
  look();
  return (action: string, radio?: RadioPresence) => {
    if (certain) send(action, radio);
    else if (action === 'view') send(action, undefined, {wait: true});
    // Heartbeats and leaving say nothing yet; the rest is kept for later.
    else if (action !== 'heartbeat' && action !== 'leave') held.push(action);
  };
}
