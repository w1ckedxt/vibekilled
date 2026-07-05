"use client";

import { useEffect, useState } from "react";

interface Track {
  name: string;
  artist: string;
  url: string;
}

// "Now playing" — Sally's live listening list, straight from the CynicalSally
// backend (proxied via /api/nowplaying). Rotates through the tracks; tapping
// opens the current one. Renders nothing while empty/unreachable.
export function NowPlaying() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [i, setI] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch("/api/nowplaying")
      .then((r) => r.json())
      .then((d) => {
        if (alive && Array.isArray(d?.tracks)) setTracks(d.tracks);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Give every track its moment on the marquee.
  useEffect(() => {
    if (tracks.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % tracks.length), 15000);
    return () => clearInterval(t);
  }, [tracks.length]);

  const track = tracks[i];
  if (!track) return null;

  return (
    <a
      href={track.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${track.name} — ${track.artist}`}
      className="glass pointer-events-auto mt-1.5 flex max-w-[250px] items-center gap-2 rounded-full py-1 pl-2.5 pr-3 opacity-85 transition hover:opacity-100"
    >
      {/* Tiny live equalizer — the "this is playing right now" signal */}
      <span className="vk-eq flex h-3.5 shrink-0 items-end gap-[2px]" aria-hidden>
        <span className="h-full w-[3px] rounded-sm bg-electric" />
        <span className="h-full w-[3px] rounded-sm bg-electric" style={{ animationDelay: "0.25s" }} />
        <span className="h-full w-[3px] rounded-sm bg-electric" style={{ animationDelay: "0.5s" }} />
      </span>
      <span key={track.url} className="vk-fadeup min-w-0">
        <span className="block text-[9px] font-bold uppercase tracking-widest text-white/35">now playing</span>
        <span className="block truncate text-[11px] font-semibold leading-tight text-white/80">
          {track.name}
          {track.artist && <span className="font-normal text-white/45"> — {track.artist}</span>}
        </span>
      </span>
    </a>
  );
}
