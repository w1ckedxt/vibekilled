import { seededRandom } from './random';
import type { Daypart, RadioSong, Station } from './types';
import { onPlaylist } from './playlist';
import { buildProgram, layOutSongs, type Program, type RoundTimes } from './program';

/**
 * The station's day, on the listener's own clock: four parts, each with the songs that belong in it. A part
 * plays round after round of its songs, every round in another order. A part never cuts a song off: it takes
 * over when the last song of the part before it has ended.
 *
 * A station with a playlist of its owner's (`air`) leaves all that: it plays that list, for everyone at the same moment (playlist.ts).
 */
const SECONDS_PER_HOUR = 3600;
export const PART_HOURS = 6;
const PART_SECONDS = PART_HOURS * SECONDS_PER_HOUR;
/** In the order of the clock, from midnight. */
export const DAYPARTS: readonly Daypart[] = ['night', 'morning', 'afternoon', 'evening'];

/** A part of one day as it really runs: from the end of the part before it to the end of its own last song. */
interface Part {
  daypart: Daypart;
  songs: RadioSong[];
  startsAt: number;
  endsAt: number;
  /** Tells this part of this day apart from every other, for its running orders. */
  name: string;
}

export interface Tuned {
  daypart: Daypart;
  /** The round that is on air. */
  program: Program;
  /** Seconds into that round. */
  position: number;
}

/** The songs of a part of the day. A song without parts plays all day; a part without songs plays everything. */
export function songsOf(station: Station, daypart: Daypart): RadioSong[] {
  const songs = station.songs.filter((song) => !song.dayparts?.length || song.dayparts.includes(daypart));
  return songs.length > 0 ? songs : station.songs;
}

/** What a round of a part draws its order from: the same for everyone, and for the round's clock and the whole round alike. */
const randomOf = (station: Station, part: Part, round: number) => seededRandom(`${station.id}|${part.name}|${round}`);

/**
 * The rounds of a part as far as their clocks go, each laid out once. Knowing what is on now means walking every
 * part of the year so far, and for that only the clocks are needed: a round's talks are laid out when someone
 * listens into it, and not before.
 */
const clocksOfRounds = new WeakMap<Part, RoundTimes[]>();

function clockOf(station: Station, part: Part, round: number): RoundTimes {
  const rounds = clocksOfRounds.get(part) ?? [];
  clocksOfRounds.set(part, rounds);
  rounds[round] ??= layOutSongs({ ...station, songs: part.songs }, randomOf(station, part, round));
  return rounds[round];
}

/** The rounds of a part that someone has listened into, whole, so each is laid out once. */
const laidOutRounds = new WeakMap<Part, Program[]>();

function roundOf(station: Station, part: Part, round: number): Program {
  const rounds = laidOutRounds.get(part) ?? [];
  laidOutRounds.set(part, rounds);
  rounds[round] ??= buildProgram({ ...station, songs: part.songs }, randomOf(station, part, round));
  return rounds[round];
}

/** Where a moment falls in a part: which round, and how far into it. Rounds differ in length, so they are walked. */
function placeIn(station: Station, part: Part, seconds: number): { round: number; position: number } {
  let position = seconds - part.startsAt;
  for (let round = 0; ; round++) {
    const { duration } = clockOf(station, part, round);
    if (position < duration) return { round, position };
    position -= duration;
  }
}

/** The round that is on at a moment in a part, whole, and how far into it that moment is. */
function inPart(station: Station, part: Part, seconds: number): { program: Program; position: number } {
  const { round, position } = placeIn(station, part, seconds);
  return { program: roundOf(station, part, round), position };
}

/** When the song that plays at `seconds` in this part is over. */
function endOfSongAt(station: Station, part: Part, seconds: number): number {
  const { round, position } = placeIn(station, part, seconds);
  const item = clockOf(station, part, round).items.find(({ song, startsAt }) => position < startsAt + song.duration)!;
  return seconds - position + item.startsAt + item.song.duration;
}

/** The start of the local year a moment is in: there the chain of parts begins anew, once a year. */
function yearStartOf(localSeconds: number): number {
  const year = new Date(localSeconds * 1000).getUTCFullYear();
  return Date.UTC(year, 0, 1) / 1000;
}

/** The parts of one year laid end to end, worked out as far as someone has listened. Kept per station. */
const laidOut = new WeakMap<Station, Map<number, Part[]>>();

function partsOfYear(station: Station, yearStart: number): Part[] {
  const years = laidOut.get(station) ?? new Map<number, Part[]>();
  laidOut.set(station, years);
  if (!years.has(yearStart)) years.set(yearStart, []);
  return years.get(yearStart)!;
}

/** The part that is on air at `localSeconds`: seconds on the listener's own clock, as if it were UTC. */
function partAt(station: Station, localSeconds: number): Part {
  const yearStart = yearStartOf(localSeconds);
  const parts = partsOfYear(station, yearStart);
  for (let index = parts.length; index === 0 || parts[index - 1].endsAt <= localSeconds; index++) {
    const daypart = DAYPARTS[index % DAYPARTS.length];
    const startsAt = index === 0 ? yearStart : parts[index - 1].endsAt;
    const part: Part = { daypart, songs: songsOf(station, daypart), startsAt, endsAt: 0, name: `${yearStart}|${index}` };
    // The clock says this part is over at the end of its six hours; it plays out the song that is on then.
    part.endsAt = endOfSongAt(station, part, Math.max(yearStart + (index + 1) * PART_SECONDS, startsAt));
    parts.push(part);
  }
  // The parts follow each other without a gap, so the one on air is the first that has not ended yet.
  return parts.find((part) => localSeconds < part.endsAt)!;
}

const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
const daypartAt = (localSeconds: number): Daypart => DAYPARTS[Math.floor((localSeconds % SECONDS_PER_DAY) / PART_SECONDS)];

/** The moment a time on this device's own clock stands for: UTC, in seconds. */
const onThisDevice = (localSeconds: number): number => localSeconds + new Date().getTimezoneOffset() * 60;

/** What the station plays at this moment of the listener's own clock. Whoever answers for a clock elsewhere says which moment that is (`utcSeconds`). */
export function tuneIn(station: Station, localSeconds: number, utcSeconds = onThisDevice(localSeconds)): Tuned {
  if (station.air) return { daypart: daypartAt(localSeconds), ...onPlaylist(station, station.air, utcSeconds) };
  const part = partAt(station, localSeconds);
  return { daypart: part.daypart, ...inPart(station, part, localSeconds) };
}

/** Seconds on the listener's own clock, counted as if that clock were UTC. */
export function localClockSeconds(now = new Date()): number {
  return now.getTime() / 1000 - now.getTimezoneOffset() * 60;
}
