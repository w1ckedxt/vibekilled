export const titles = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  codex: 'Codex',
  copilot: 'GitHub Copilot',
  mistral: 'Mistral',
  claudeCode: 'Claude Code',
  openai: 'OpenAI API',
} as const;

export type Service = keyof typeof titles;
export const services = Object.keys(titles) as Service[];
export type Health = 'up' | 'maintenance' | 'unknown' | 'degraded' | 'partial' | 'down';

export const states: Record<Health, string> = {
  up: 'Operational', maintenance: 'Maintenance', unknown: 'Unconfirmed',
  degraded: 'Degraded', partial: 'Partial outage', down: 'Major outage',
};

export const isOutage = (s: Health) => s === 'down' || s === 'partial';
export const minute = 60_000;
export const maxAge = 3 * minute;
export const roomTimeout = 10 * minute;
export const messageLimit = 200;

export type Signal = { name: string; state: Health; source: string };
export type Reading = { id: Service; state: Health; signals: Signal[] };
export type Observation = Reading & {
  // Only for context when current status data is incomplete. Older rows lack the state.
  lastGood: number | null;
  lastCompleteState?: Health;
  // Stays set through a brief gap in a feed and the first recovery observation.
  since: number | null;
  confirmedAt: number | null;
  recoveringAt: number | null;
};
export type Totals = {
  guests: number; countries: number; peak: number; messages: number;
  listeners: number; blocked: number; removed: number;
};
export const emptyTotals = (): Totals => ({
  guests: 0, countries: 0, peak: 0, messages: 0, listeners: 0, blocked: 0, removed: 0,
});
export type Stats = Pick<Totals, 'guests' | 'countries' | 'peak' | 'messages'>;
export type Entry = Stats & {
  number: number; services: Service[]; opened: number; closed: number | null;
  reason: 'restored' | 'unconfirmed' | null;
};
export type Board = {
  checkedAt: number | null; services: Observation[]; count: number;
  active: (Entry & { online: number }) | null;
  last: Entry | null;
};
export type Archive = { entries: Entry[]; next: number | null };
export type Gif = { id:string; title:string; source:string; url:string; still?:string };
export type GifPick = { token:string; gif:Gif };
export type Line = { id: number; name: string; text: string; time: number; country: string; gif?:Gif };
export type Presence = Stats & { online: number };
export type Packet =
  | { type: 'hello'; room: number; name: string; lines: Line[]; presence: Presence }
  | { type: 'presence'; presence: Presence }
  | { type: 'line'; line: Line }
  | { type: 'removed'; ids: number[] }
  | { type: 'error'; message: string }
  | { type: 'closed' | 'muted' };
export type VisitEvent = 'view' | 'history' | 'inspect' | 'help' | 'share' | 'heartbeat' | 'leave';
export type RadioPresence = { tab: string; seq: number; where: 'home'|'room'|null };
export type Audience = { today: number; now: number; home: number; room: number; homeToday: number; roomToday: number;
  /** Browsers that listen right now, per country. */ countries: { country: string; count: number }[] };
export type Traffic = {
  date: string; online: number; visitors: number; views: number;
  // Opened the page today and not counted: not yet sure that somebody is there, or probably a program.
  unsure: number; programs: number;
  radio: Audience;
  countries: { country: string; visitors: number; online: number }[];
  referrals: { channel: string; visitors: number }[];
  hours: { hour: number; views: number; visitors: number }[];
  actions: { action: string; count: number }[];
  // `stay` sits on the last action of a visit that has ended: when, and for how many seconds the page was in use.
  recent: { time: number; action: string; country: string; place: string; channel: string; stay?: { end: number; seconds: number } }[];
};
// The outage invitations someone signed up for: one service or all of them.
export type Choice = 'all'|Service;
export type AdminData = {
  board: Board;
  mail: {active:number;pending:number;invited:number;failed:number;latest:{time:number;choice:Choice}[];
    // Per chosen service: on the list now, and since the start how many emails went out and how many people left.
    groups:{choice:Choice;active:number;invited:number;gone:number}[]};
  totals: Totals;
  current: (Totals & { lines: Line[]; listening: number; locations: {country: string; guests: number}[] }) | null;
  traffic: Traffic; week: { date: string; visitors: number; views: number }[];
  telegram: { configured: boolean; events: { service: Service; time: number; attempts: number; status: string }[] };
};

export type Report = { title: string; source: string; provider: string; at: number; resolved: number | null; monitoring: boolean };
