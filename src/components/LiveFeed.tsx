"use client";

import { memo, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFeed, useNow, usePins } from "@/lib/hooks";
import { provider } from "@/lib/providers";
import { flagEmoji } from "@/lib/geo";
import { reactPin } from "@/lib/api";
import { hasReacted, markReacted, unmarkReacted } from "@/lib/identity";
import { durLabel, timeAgo } from "@/lib/time";
import { hashString } from "@/lib/hash";
import type { FeedEvent, Pin } from "@/lib/types";
import type { FocusTarget } from "./MapView";
import { FireworkIcon } from "./FireworkIcon";
import { ProviderDot } from "./ProviderDot";
import { WallStatus } from "./WallStatus";
import { patchNoteFor, type PatchNote } from "@/lib/lore";

// ── The wire rhythm ───────────────────────────────────────────────────────────
// A kill is the story — it gets the full casualty card. Everything else
// (revivals, reactions) is the murmur between the booms: one thin pulse line.
// That contrast is what makes the feed scannable instead of a wall of cards.

// The downed dev's name, always the visual hero of a line.
function Name({ children }: { children: React.ReactNode }) {
  return <span className="font-extrabold text-white">{children}</span>;
}

const KILL_QUIPS = [
  (e: FeedEvent) => `Another one has to touch grass for ${durLabel(e.minutes)}. 🌱`,
  (e: FeedEvent) => `${durLabel(e.minutes)} of silence ahead. We've all been there. 🫶`,
  (e: FeedEvent) => `Got 429'd by ${provider(e.provider).label}. Hang in there.`,
  (e: FeedEvent) => `Send thoughts & coffee ☕ — ${durLabel(e.minutes)} to go.`,
  (e: FeedEvent) => `${durLabel(e.minutes)} in the penalty box. RIP the flow state.`,
  // Ambient kills carry no global seq — give them the plain variant.
  (e: FeedEvent) => (e.seq ? `Dev Down #${e.seq} · grass-pilled for ${durLabel(e.minutes)}.` : `Grass-pilled for ${durLabel(e.minutes)}. It happens to the best.`),
];

const REVIVE_LINES = [
  "clawed back to life",
  "is back online",
  "touched enough grass — we're so back",
  "rose from the dead",
];

// One presentation spec per pulse type: accent tone + a headline with the name
// front and centre. (Kills have their own richer card below.)
function pulseView(ev: FeedEvent): { accent: string; tone: string; icon: React.ReactNode; headline: React.ReactNode } {
  const name = <Name>{ev.name}</Name>;
  switch (ev.type) {
    case "resurrection":
      return {
        accent: "border-l-gold/60 bg-gold/[0.05]",
        tone: "text-gold",
        icon: <FireworkIcon size={13} />,
        headline: <>{name} {REVIVE_LINES[hashString(ev.id) % REVIVE_LINES.length]}</>,
      };
    case "good4u":
      return {
        accent: "border-l-gold/40 bg-gold/[0.03]",
        tone: "text-gold/80",
        icon: <span className="text-[11px] leading-none">💛</span>,
        headline: <>cheered {name}&rsquo;s comeback</>,
      };
    case "sympathy":
      return {
        accent: "border-l-emerald-400/40 bg-emerald-400/[0.03]",
        tone: "text-emerald-400/80",
        icon: <span className="text-[11px] leading-none">🫂</span>,
        headline: <>sent {name} some sympathy</>,
      };
    default: // handshake
      return {
        accent: "border-l-electric/40 bg-electric/[0.03]",
        tone: "text-electric/80",
        icon: <span className="text-[11px] leading-none">🤝</span>,
        headline: <>told {name} they&rsquo;re not alone</>,
      };
  }
}

// Thin one-liner: icon · headline · (flags) · time. The murmur between booms.
const PulseLine = memo(function PulseLine({
  ev,
  now,
  pin,
  onFocus,
}: {
  ev: FeedEvent;
  now: number;
  pin?: Pin;
  onFocus: (t: FocusTarget) => void;
}) {
  const v = pulseView(ev);
  const targetFlag = flagEmoji(ev.country);
  const actorFlag = flagEmoji(ev.actorCountry);
  const canFocus = Boolean(pin);

  return (
    <div
      onClick={() => pin && onFocus({ id: pin.id, lat: pin.lat, lng: pin.lng, n: now })}
      className={`vk-fadeup flex items-center gap-2 rounded-lg border-l-2 ${v.accent} px-2.5 py-1 transition ${
        canFocus ? "cursor-pointer hover:brightness-125" : ""
      }`}
    >
      <span className="grid h-4 w-4 shrink-0 place-items-center">{v.icon}</span>
      <p className={`min-w-0 flex-1 truncate text-[12px] leading-snug text-white/55`}>{v.headline}</p>
      {(actorFlag || targetFlag) && (
        <span className="shrink-0 text-[13px] leading-none opacity-90">
          {actorFlag ? `${actorFlag}→${targetFlag || "🌍"}` : targetFlag}
        </span>
      )}
      <span className="shrink-0 font-mono text-[10px] tabular-nums text-white/25">{timeAgo(ev.at, now)}</span>
    </div>
  );
});

// Full casualty card — the boom. Flag, name, quip, last words, and the 🤝.
const FeedCard = memo(function FeedCard({
  ev,
  now,
  pin,
  mine,
  onFocus,
}: {
  ev: FeedEvent;
  now: number;
  pin?: Pin;
  mine: boolean;
  onFocus: (t: FocusTarget) => void;
}) {
  const p = provider(ev.provider);
  const flag = flagEmoji(ev.country);
  const canFocus = Boolean(pin);
  const qc = useQueryClient();

  // Only OTHER downed devs get the "I hear you" handshake — never your own card.
  const canShake = Boolean(ev.pinId && pin && !pin.resurrected && pin.recoverAt > now) && !mine;
  const liveCount = pin?.handshake ?? 0;
  const [optimistic, setOptimistic] = useState<number | null>(null);
  const shownCount = Math.max(liveCount, optimistic ?? 0);
  const [shaken, setShaken] = useState(() => (ev.pinId ? hasReacted(ev.pinId, "handshake") : false));

  async function shake(e: React.MouseEvent) {
    e.stopPropagation();
    if (!ev.pinId || shaken) return;
    setShaken(true);
    setOptimistic(liveCount + 1);
    markReacted(ev.pinId, "handshake");
    try {
      const result = await reactPin(ev.pinId, "handshake");
      qc.setQueryData<Pin[]>(["pins"], (old) =>
        (old ?? []).map((item) => (item.id === result.pin.id ? result.pin : item)),
      );
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["pins"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      setOptimistic(null);
    } catch {
      unmarkReacted(ev.pinId, "handshake");
      setShaken(false);
      setOptimistic(null);
    }
  }

  return (
    <div
      onClick={() => pin && onFocus({ id: pin.id, lat: pin.lat, lng: pin.lng, n: now })}
      className={`vk-fadeup group rounded-lg border-l-[3px] border-l-coral/70 bg-coral/[0.07] px-2.5 py-1.5 transition ${
        canFocus ? "cursor-pointer hover:brightness-125" : ""
      }`}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-coral/15">
          <span className="text-[13px] leading-none">💀</span>
        </span>

        <div className="min-w-0 flex-1">
          {/* Meta line: flag · provider dot · TAG ............ time */}
          <div className="flex items-center gap-1.5">
            {flag && <span className="text-[18px] leading-none drop-shadow-md">{flag}</span>}
            <ProviderDot glow={p.glow} className="h-1.5 w-1.5" glowing={false} />
            <span className="text-[10px] font-bold uppercase tracking-widest text-coral">Dev down</span>
            {mine && (
              <span className="rounded-full bg-white/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white/70">
                you
              </span>
            )}
            <span className="ml-auto shrink-0 font-mono text-[10px] tabular-nums text-white/30">{timeAgo(ev.at, now)}</span>
          </div>

          {/* Headline — the name is the hero */}
          <p className="mt-0.5 text-[13px] leading-snug text-white/75">
            <Name>{ev.name}</Name> hit the wall
          </p>
          <p className="mt-0.5 text-[12px] leading-snug text-white/45">{KILL_QUIPS[hashString(ev.id) % KILL_QUIPS.length](ev)}</p>
          {ev.message && (
            <p className="mt-1 border-l-2 border-white/10 pl-2 text-[11px] italic leading-snug text-white/55">
              &ldquo;{ev.message}&rdquo;
            </p>
          )}

          {/* Action row */}
          <div className="mt-1 flex items-center gap-2">
            {canShake && (
              <button
                onClick={shake}
                disabled={shaken}
                className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold transition ${
                  shaken ? "bg-electric/10 text-electric/60" : "bg-electric/15 text-electric hover:bg-electric/25"
                }`}
              >
                🤝 I hear you{shownCount > 0 ? ` · ${shownCount}` : ""}
              </button>
            )}
            {canFocus && (
              <span className="ml-auto text-[11px] font-medium text-white/30 transition group-hover:text-white/55">
                visit on map →
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

// Satirical changelog card, interleaved into the feed for flavour. Not a real
// event — no pin, no actions.
function PatchNoteCard({ note }: { note: PatchNote }) {
  return (
    <div className="vk-fadeup rounded-lg border border-dashed border-white/10 bg-white/[0.02] px-2.5 py-1.5">
      <div className="flex items-center gap-1.5">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/5 text-[11px]">📟</span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">Patch notes</span>
        <span className="rounded bg-white/5 px-1.5 py-px font-mono text-[10px] text-white/45">{note.tag}</span>
      </div>
      <p className="mt-1 pl-[26px] text-[12px] leading-snug text-white/55">{note.line}</p>
    </div>
  );
}

export function LiveFeed({
  myPinId,
  onFocus,
  className = "",
}: {
  myPinId: string | null;
  onFocus: (t: FocusTarget) => void;
  /** Sizing from the layout that mounts it (flex-fill on desktop, capped on mobile). */
  className?: string;
}) {
  const { data: events } = useFeed();
  const { data: pins } = usePins();
  const now = useNow(5000);
  const slow = Math.floor(now / 20000); // slow rotation for patch notes

  // One lookup map instead of a .find() per row per poll.
  const pinById = useMemo(() => {
    const m = new Map<string, Pin>();
    for (const p of pins ?? []) m.set(p.id, p);
    return m;
  }, [pins]);

  // Honest timeline: the server backdates lazily-observed events (resurrections,
  // ambient kills), so order by when things actually happened — newest first.
  const evs = useMemo(
    () => (events ? [...events].sort((a, b) => b.at - a.at).slice(0, 50) : []),
    [events],
  );

  const rows: React.ReactNode[] = [];
  evs.forEach((ev, i) => {
    const pin = ev.pinId ? pinById.get(ev.pinId) : undefined;
    rows.push(
      ev.type === "kill" ? (
        <FeedCard key={ev.id} ev={ev} now={now} pin={pin} mine={Boolean(ev.pinId) && ev.pinId === myPinId} onFocus={onFocus} />
      ) : (
        <PulseLine key={ev.id} ev={ev} now={now} pin={pin} onFocus={onFocus} />
      ),
    );
    // A satirical patch note every few rows — keyed to the event above it so it
    // doesn't remount (and re-animate) every time the list shifts.
    if ((i + 1) % 6 === 0 && i < evs.length - 1) {
      rows.push(<PatchNoteCard key={`pn-${ev.id}`} note={patchNoteFor(Math.floor(i / 6), slow)} />);
    }
  });

  return (
    <div className={`glass pointer-events-auto flex flex-col rounded-2xl ${className}`}>
      <div className="border-b border-white/10 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="text-[13px] leading-none">🌍</span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/70">Globe of Pain</span>
          <span className="vk-caret ml-auto font-mono text-xs text-coral">▍</span>
        </div>
        {/* Satirical, live "wall status" ticker */}
        <div className="mt-1 flex items-center gap-1 text-[10px] text-white/35">
          <span>🩺</span>
          <WallStatus className="min-w-0 flex-1" />
        </div>
      </div>
      <div className="vk-scroll flex-1 space-y-1 overflow-y-auto px-2 py-2">
        {!rows.length && <div className="py-4 text-center text-xs text-white/30">All quiet… for now.</div>}
        {rows}
      </div>
    </div>
  );
}
