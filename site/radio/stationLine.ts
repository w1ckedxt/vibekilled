import type { Station, StationNow } from './types';

/**
 * Keeps a page on what the owner has on air. The station itself is asked for once; after that a live line says when
 * he did something, and the page asks where the station is now. Nothing here plays: the timeline does (playlist.ts).
 */

/** Where a page finds its station. Each site has its own addresses for it. */
export interface StationSource {
  /** The whole station. With the number of a playlist: the one with that playlist, never a kept answer from before it. */
  load(list?: number): Promise<Station | null>;
  /** Address of what is on now (StationNow). */
  air: string;
  /** Address of the live line. */
  live: string;
}

export interface Followed {
  station: Station;
  /** Seconds the server's clock is ahead of this device's: with it every device plays the same moment. */
  clockLead: number;
}

/** Missed a word? The page asks by itself too: seldom while the line is open, more often while it is not. */
const ASK_AGAIN_MS = 5 * 60_000;
const ASK_WITHOUT_LINE_MS = 20_000;
/** A line that opens asks at once; a page whose line does not open this soon asks without it. */
const FIRST_ASK_MS = 2_000;
const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 60_000;
const ANSWER_TIMEOUT_MS = 8_000;

/** What the server says is on now, with its clock against this device's. Null when it could not say. */
async function askNow(address: string): Promise<{ now: StationNow; clockLead: number } | null> {
  const askedAt = Date.now();
  try {
    const response = await fetch(address, { cache: 'no-store', signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS) });
    if (!response.ok) return null;
    const now = (await response.json()) as StationNow;
    return { now, clockLead: now.now - (askedAt + Date.now()) / 2000 };
  } catch {
    return null;
  }
}

const isSameAir = (one: Station['air'], other: StationNow['air']): boolean => JSON.stringify(one ?? null) === JSON.stringify(other);

/**
 * Follows from `first`, the station the page has already, until the returned function is called. `onChange` hears
 * the station whenever something else goes on, at the moment it goes on, and once the clocks were compared.
 */
export function followStation(source: StationSource, first: Station, onChange: (followed: Followed) => void): () => void {
  let station = first;
  let isStopped = false;
  let question = 0;
  let socket: WebSocket | null = null;
  let failures = 0;
  let hasLine = false;
  let atItsMoment: ReturnType<typeof setTimeout> | undefined;
  let askAgain: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const askLater = (wait: number) => {
    clearTimeout(askAgain);
    askAgain = setTimeout(ask, wait);
  };
  const ask = async (): Promise<void> => {
    const mine = ++question;
    askLater(hasLine ? ASK_AGAIN_MS : ASK_WITHOUT_LINE_MS);
    const answer = await askNow(source.air);
    if (!answer || isStopped || mine !== question) return;
    const { now, clockLead } = answer;
    const tell = (next: Station) => {
      station = next;
      onChange({ station, clockLead });
    };
    if (isSameAir(station.air, now.air)) return tell(station);

    const isOtherList = now.air?.list !== station.air?.list;
    const next = isOtherList ? await source.load(now.air?.list ?? 0) : station;
    if (isStopped || mine !== question) return;
    // Without the songs of that very playlist there is nothing to go on to: what is on plays on, and the page asks again soon.
    if (!next || next.air?.list !== now.air?.list) return askLater(ASK_WITHOUT_LINE_MS);
    const { air: _before, ...rest } = next;
    const changed: Station = now.air ? { ...rest, air: now.air } : rest;
    // What goes on in a moment waits for that moment: until then what is on plays on.
    const untilThen = now.air ? now.air.at * 1000 - (Date.now() + clockLead * 1000) : 0;
    clearTimeout(atItsMoment);
    if (untilThen > 0) atItsMoment = setTimeout(() => tell(changed), untilThen);
    else tell(changed);
  };

  const listen = () => {
    const address = new URL(source.live, location.href);
    address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(address);
    socket.onopen = () => {
      hasLine = true;
      failures = 0;
      void ask();
    };
    socket.onmessage = () => void ask();
    socket.onclose = () => {
      if (isStopped) return;
      const hadLine = hasLine;
      hasLine = false;
      if (hadLine) void ask();
      retry = setTimeout(listen, Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** failures++));
    };
  };
  askLater(FIRST_ASK_MS);
  listen();

  return () => {
    isStopped = true;
    for (const timer of [atItsMoment, askAgain, retry]) clearTimeout(timer);
    socket?.close();
  };
}
