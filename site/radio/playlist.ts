import { seededRandom } from './random';
import type { RadioSong, Station, StationAir } from './types';
import { buildProgram, itemAt, type Program } from './program';

/**
 * A station with a playlist: one timeline for everyone who listens, wherever they are. First what goes first (the
 * lead), then the list, round and round. It is worked out from StationAir alone, so it plays on by itself.
 */

/** A song with nothing before it and nobody over it: what the owner asked for starts with its first note. */
export const bare = ({ interview: _talk, ...song }: RadioSong): RadioSong => ({ ...song, lines: [] });

interface Timeline {
  lead: Program;
  /** One round of the playlist, from the place it goes on at. */
  round: Program;
}

const laidOut = new WeakMap<Station, Timeline>();

function timelineOf(station: Station, air: StationAir): Timeline {
  const known = laidOut.get(station);
  if (known) return known;
  const { ads: _ads, chart: _chart, ...plain } = station;
  const from = air.from % station.songs.length;
  const inTurn = [...station.songs.slice(from), ...station.songs.slice(0, from)];
  // Every round draws the same commercials and lines, so a round always takes as long as the one before it.
  const random = () => seededRandom(`${station.id}|${air.list}|${from}`);
  const timeline = {
    lead: buildProgram({ ...plain, songs: air.lead.map(bare) }, random(), true),
    round: buildProgram({ ...station, songs: inTurn }, random(), true),
  };
  laidOut.set(station, timeline);
  return timeline;
}

/** What the playlist has on at a moment (UTC, in seconds). A moment before it began counts as its beginning. */
export function onPlaylist(station: Station, air: StationAir, seconds: number): { program: Program; position: number } {
  const { lead, round } = timelineOf(station, air);
  const elapsed = Math.max(seconds - air.at, 0);
  return elapsed < lead.duration ? { program: lead, position: elapsed } : { program: round, position: (elapsed - lead.duration) % round.duration };
}

/** The song a playlist has on, or is about to start, and what is left of what goes before the list goes on. */
export interface Playing {
  song: RadioSong;
  /** UTC, in seconds. Later than now while a commercial or a talk stands before the song. */
  startedAt: number;
  /** Songs that still go first. */
  waiting: RadioSong[];
  /** The place on the playlist that comes after those. */
  from: number;
}

export function playingAt(station: Station, air: StationAir, seconds: number): Playing {
  const { program, position } = onPlaylist(station, air, seconds);
  const item = itemAt(program, position);
  const place = program.items.indexOf(item);
  const isLead = program === timelineOf(station, air).lead;
  return {
    song: item.song,
    startedAt: Math.max(seconds, air.at) - position + item.startsAt,
    waiting: isLead ? air.lead.slice(place + 1) : [],
    from: isLead ? air.from % station.songs.length : (air.from + place + 1) % station.songs.length,
  };
}
