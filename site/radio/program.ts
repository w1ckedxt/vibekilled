import { shuffled } from './shuffle';
import type { ChartCallAbout, RadioAd, RadioInterview, RadioLine, RadioSong, RadioSpot, Station } from './types';

/** A host stops talking this long before the singing starts. */
const VOCAL_GAP_SECONDS = 0.4;
/** One song in this many is also talked out; the song after it then starts without a lead-in. */
const OUTRO_EVERY_SONGS = 3;
/** One song in this many has a commercial before it, when the station has any. */
const AD_EVERY_SONGS = 4;
/** After this many songs a host may call the chart, at the first song that can carry it (see chartCalls.ts). */
const CHART_EVERY_SONGS = 5;
/** What a call of the chart is drawn with: who says it, about whom, with which lead-in, and how it closes. */
const CHART_DRAWS = 4;

/**
 * One song on air. Songs follow each other without a gap, unless something stands before the next one: a
 * commercial, then the song's talk with Thomas.
 */
export interface ProgramItem {
  song: RadioSong;
  /**
   * Seconds after the program starts. What stands before the song plays right before this: after the song before
   * has ended, never over it.
   */
  startsAt: number;
  /** The commercial before this song in this round. It comes first; the song's talk with Thomas follows it. */
  ad: RadioAd | null;
}

/** One piece of sound in a talk: a host's line, or a few words of his that the station says right after others. */
export interface Take {
  audio: string;
  /** Seconds. */
  duration: number;
  /** Seconds after the talk starts. */
  startsAt: number;
}

/** A host talking. The music never stops for it: it plays on underneath. */
export interface Talk {
  /** A host id of the station. */
  host: string;
  /** Where on its song the talk sits: it talks the song in, or out. */
  spot: RadioSpot;
  /** What is said, shown on screen while the radio is muted. */
  text: string;
  /** What is heard: one take, or a few right after each other. */
  takes: Take[];
  /** Seconds, from the first word to the last. */
  duration: number;
  /** Seconds after the program starts, anywhere in the loop. */
  at: number;
  /** Set when the talk calls the chart: what it names, by its id on the site's list, and as what. */
  names?: { listedId: string; about: ChartCallAbout };
}

/**
 * A song in a round that a host may talk in by calling the chart. What he says is only known when it goes on air,
 * because the chart moves (chartCalls.ts): the round itself keeps the lead-in that stands there otherwise.
 */
export interface ChartSlot {
  item: ProgramItem;
  /** The lead-in the call takes the place of, where the song has one: it is said when no call can be made. */
  instead: Talk | null;
  /** Numbers from 0 up to 1 that decide who calls and with which words: the same for everyone who hears this round. */
  draws: readonly number[];
}

/** A round as far as its clock goes: which song starts when, with what before it, and how long the round takes. */
export interface RoundTimes {
  items: ProgramItem[];
  duration: number;
}

/** One round of a station's broadcast: every song once. Each round has its own order (see schedule.ts). */
export interface Program {
  items: ProgramItem[];
  talks: Talk[];
  /** Where a host may call the chart in this round. */
  chartSlots: ChartSlot[];
  duration: number;
}

/** What a listener who tunes in at some moment hears. */
export interface OnAir {
  song: RadioSong;
  /** Seconds into the song. */
  songOffset: number;
  /** A host talking: what he says, how far he is, and the take that sounds now (none in the breath between two). */
  talk: { said: Talk; offset: number; take: { audio: string; offset: number } | null } | null;
  /** Set while the commercial before this song is on. */
  ad: { spot: RadioAd; offset: number } | null;
  /** Set while the talk with Thomas before this song is on: the song itself has not started yet. */
  interview: { piece: RadioInterview; offset: number } | null;
  /** The sound a host needs next: the takes he still has to start, and those of his next talk. Fetched before he gets there. */
  voiceAhead: string[];
  /** Seconds until what is on now is over: the commercial, or else the song (with its talk). */
  remaining: number;
}

const linesAt = (song: RadioSong, spot: RadioSpot) => song.lines.filter((line) => line.spot === spot);
const pick = <T>(items: T[], random: () => number): T | undefined => items[Math.floor(random() * items.length)];

/** A line of a song as a talk: one take, said at `at`. */
const talkOf = (line: RadioLine, at: number): Talk => ({
  host: line.host,
  spot: line.spot,
  text: line.text,
  takes: [{ audio: line.audio, duration: line.duration, startsAt: 0 }],
  duration: line.duration,
  at,
});

/**
 * When a talk of `duration` seconds that leads a song in starts: it ends just before the singing does, like a
 * radio host hitting the post. One that is longer than the song's instrumental start begins over the end of the
 * song before it.
 */
export function leadInStart({ song, startsAt }: Pick<ProgramItem, 'song' | 'startsAt'>, duration: number): number {
  const post = Math.max((song.vocalStart ?? 0) - VOCAL_GAP_SECONDS, 0);
  return startsAt + post - duration;
}

function leadIn(item: Pick<ProgramItem, 'song' | 'startsAt'>, random: () => number): Talk | null {
  const line = pick(linesAt(item.song, 'intro'), random);
  return line ? talkOf(line, leadInStart(item, line.duration)) : null;
}

/** A lead-out that ends with the song and starts no earlier than the song's outro. */
function leadOut({ song, startsAt }: Pick<ProgramItem, 'song' | 'startsAt'>, random: () => number): Talk | null {
  if (song.outroStart === undefined) return null;
  const room = song.duration - song.outroStart;
  const line = pick(linesAt(song, 'outro').filter((candidate) => candidate.duration <= room), random);
  return line ? talkOf(line, startsAt + song.duration - line.duration) : null;
}

/**
 * Whether a host may talk a song in at all, in this round. The talk with Thomas is a song's announcement, so no
 * host talks it in as well; and after a song that was talked out, a lead-in would run through that talk.
 */
const mayBeTalkedIn = (item: ProgramItem, followsLeadOut: boolean): boolean => !item.song.interview && !followsLeadOut;

/** How a host talks a song in this round, if he does. He does not talk through a commercial, or over the round before this one. */
function introOf(item: ProgramItem, followsLeadOut: boolean, random: () => number): Talk | null {
  if (!mayBeTalkedIn(item, followsLeadOut)) return null;
  const leadsIn = leadIn(item, random);
  const earliest = item.ad ? item.startsAt : 0;
  return leadsIn && leadsIn.at >= earliest ? leadsIn : null;
}

/**
 * Lays out the songs of one round: their order, the commercials between them, and when each starts. It is the
 * first thing a round draws from its random source, so whoever needs only a round's clock (schedule.ts walks a
 * year of them to know what is on now) gets the same songs at the same moments as the whole program gives, without
 * the work of laying out what the hosts say. With `inOrder` the songs keep the station's own order.
 */
export function layOutSongs(station: Station, random: () => number, inOrder = false): RoundTimes {
  const items: ProgramItem[] = [];
  let duration = 0;
  const ads = station.ads ?? [];
  (inOrder ? station.songs : shuffled(station.songs, random)).forEach((song, index) => {
    const ad = index % AD_EVERY_SONGS === AD_EVERY_SONGS - 1 ? (pick(ads, random) ?? null) : null;
    duration += (ad?.duration ?? 0) + (song.interview?.duration ?? 0);
    items.push({ song, startsAt: duration, ad });
    duration += song.duration;
  });
  return { items, duration };
}

/**
 * Lays out one round. The same station and random source always give the same program. A round stands on its
 * own: nothing in it talks over the end of the round before, because that round had another order.
 */
export function buildProgram(station: Station, random: () => number, inOrder = false): Program {
  const { items, duration } = layOutSongs(station, random, inOrder);

  const talks: Talk[] = [];
  const carriesChart: Pick<ChartSlot, 'item' | 'instead'>[] = [];
  let followsLeadOut = false;
  let songsSinceChart = 0;
  items.forEach((item, index) => {
    const intro = introOf(item, followsLeadOut, random);
    const outro = index % OUTRO_EVERY_SONGS === OUTRO_EVERY_SONGS - 1 ? leadOut(item, random) : null;
    for (const talk of [intro, outro]) if (talk) talks.push(talk);
    // The chart is called over a song's start like any lead-in, and never right after a commercial: it would run through it.
    const isDue = songsSinceChart >= CHART_EVERY_SONGS - 1 && mayBeTalkedIn(item, followsLeadOut) && !item.ad;
    if (isDue) carriesChart.push({ item, instead: intro });
    songsSinceChart = isDue ? 0 : songsSinceChart + 1;
    followsLeadOut = outro !== null;
  });
  // Drawn after everything else, so a round sounds the same with or without the chart.
  const chartSlots = carriesChart.map((slot) => ({ ...slot, draws: Array.from({ length: CHART_DRAWS }, random) }));
  return { items, talks, chartSlots, duration };
}

const inLoop = (seconds: number, duration: number) => ((seconds % duration) + duration) % duration;

/** The item whose song plays, or is about to, `position` seconds into the round. */
export const itemAt = (program: Program, position: number): ProgramItem =>
  program.items.find(({ song, startsAt }) => position < startsAt + song.duration) ?? program.items[0];

/** What is on air `seconds` into this round (or any moment of the clock: it is read within the round). */
export function onAir(program: Program, seconds: number): OnAir {
  const position = inLoop(seconds, program.duration);
  const item = itemAt(program, position);
  // Before its song starts, an item is in its commercial, and after that in the talk with Thomas.
  const untilSong = item.startsAt - position;
  const piece = item.song.interview;
  const talkSeconds = piece?.duration ?? 0;
  const ad = item.ad && untilSong > talkSeconds ? { spot: item.ad, offset: item.ad.duration - (untilSong - talkSeconds) } : null;
  const interview = piece && untilSong > 0 && !ad ? { piece, offset: piece.duration - untilSong } : null;
  const songOffset = Math.max(position - item.startsAt, 0);
  const said = program.talks.find(({ at, duration }) => inLoop(position - at, program.duration) < duration);
  const offset = said ? inLoop(position - said.at, program.duration) : 0;
  const take = said?.takes.find(({ startsAt, duration }) => offset >= startsAt && offset < startsAt + duration);
  const next = program.talks.reduce<Talk | null>((soonest, candidate) => (candidate.at > position && (!soonest || candidate.at < soonest.at) ? candidate : soonest), null);
  const stillToStart = said ? said.takes.filter(({ startsAt }) => startsAt > offset) : [];
  return {
    song: item.song,
    songOffset,
    talk: said ? { said, offset, take: take ? { audio: take.audio, offset: offset - take.startsAt } : null } : null,
    ad,
    interview,
    voiceAhead: [...stillToStart, ...(next?.takes ?? [])].map(({ audio }) => audio),
    remaining: ad ? untilSong - talkSeconds : interview ? untilSong : item.song.duration - songOffset,
  };
}
