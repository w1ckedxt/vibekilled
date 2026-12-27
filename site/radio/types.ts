export interface RadioHost {
  id: string;
  name: string;
}

export type RadioSpot = 'intro' | 'outro';

/** Something a host says around a song, already spoken. */
export interface RadioLine {
  /** A host id of the station. */
  host: string;
  spot: RadioSpot;
  /** What is said, shown on screen while the radio is muted. */
  text: string;
  audio: string;
  /** Seconds. */
  duration: number;
}

export interface RadioLinks {
  /** The song's own page. */
  listen?: string;
  spotify?: string;
  appleMusic?: string;
  youtube?: string;
}

/** The parts of a day on the radio, on the listener's own clock: each six hours, the night from midnight. */
export type Daypart = 'night' | 'morning' | 'afternoon' | 'evening';

/**
 * Thomas in the booth: a host asks him about the song, he answers, the host reacts. One piece of sound with the
 * song's instrumental under it, that ends where the song begins.
 */
export interface RadioInterview {
  host: string;
  /** Everything that is said, in order. */
  text: string;
  audio: string;
  /** Seconds. */
  duration: number;
}

/**
 * A commercial on the station, for something else its maker made: one piece of sound (voices, sound effects, music)
 * that plays between two songs.
 */
export interface RadioAd {
  id: string;
  /** What it sells, as the display names it. */
  product: string;
  /** Where the product lives. */
  link?: string;
  /** Everything that is said, in order. */
  text: string;
  audio: string;
  /** Seconds. */
  duration: number;
}

/** Who a call of the chart leads up to: the game on top, the one that climbed most, or a new name on the chart. */
export type ChartCallAbout = 'top' | 'climber' | 'newcomer';

/** A few words of a host, spoken once: the station says takes right after each other when it calls the chart. */
export interface RadioTake {
  /** A host id of the station. */
  host: string;
  /** What is said, shown on screen while the radio is muted. */
  text: string;
  audio: string;
  /** Seconds. */
  duration: number;
}

/**
 * What the hosts call the site's chart with. The chart moves while people play, so nothing here names a game and
 * a place in one breath: a call is a lead-in, the name of whoever stands there at that moment, and sometimes a
 * closer, all by one host.
 */
export interface RadioChartCalls {
  leadIns: (RadioTake & { about: ChartCallAbout })[];
  closers: RadioTake[];
  /** How a host says the name of something the site lists, by its id. */
  names: (RadioTake & { listed: string })[];
}

export interface RadioSong {
  id: string;
  title: string;
  artist: string;
  audio: string;
  /** Seconds. */
  duration: number;
  /** When the singing starts: a host talks the song in until just before it. */
  vocalStart?: number;
  /** From here a host may talk the song out. */
  outroStart?: number;
  links: RadioLinks;
  lines: RadioLine[];
  /** A talk with Thomas about this song: it plays right before it, every time. */
  interview?: RadioInterview;
  /** When the song belongs on air. Left out: all day. */
  dayparts?: Daypart[];
}

export interface Station {
  id: string;
  name: string;
  link?: string;
  /** Shown with the radio: who is real and who is not. */
  disclosure?: string;
  hosts: RadioHost[];
  songs: RadioSong[];
  /** The commercials the station plays between its songs. Left out: none. */
  ads?: RadioAd[];
  /** What its hosts call the site's chart with. Left out: they say nothing about it. */
  chart?: RadioChartCalls;
  /** Set while the owner's playlist is on: `songs` is that list, in order. Left out: the station follows the listener's own clock (src/radio/schedule.ts). */
  air?: StationAir;
}

/**
 * Where a station with a playlist is, the same for everyone who listens. From `at` on it plays the songs of `lead`
 * one after another, and then the playlist from the place `from`, round and round. Whatever the owner does is a new
 * one of these; left alone, it holds for ever.
 */
export interface StationAir {
  /** Which playlist this is about: another number means that the station has to be asked for again. */
  list: number;
  /** UTC, in seconds. */
  at: number;
  /** What goes first, whether it is on the playlist or not: the song that was on, and what the owner asked for. */
  lead: RadioSong[];
  from: number;
}

/** The song a station has on, with when it began and ends (UTC, in seconds). */
export interface SongOnAir {
  id: string;
  title: string;
  startedAt: number;
  endsAt: number;
}

/** What a page that listens asks when the station's line says that something changed. */
export interface StationNow {
  /** The server's clock, UTC in seconds: a device whose own clock is off corrects itself with it. */
  now: number;
  /** Null while no playlist is on. */
  air: StationAir | null;
  onAir: SongOnAir | null;
}
