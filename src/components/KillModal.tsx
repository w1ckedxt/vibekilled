"use client";

import { useEffect, useState } from "react";
import { PROVIDER_LIST } from "@/lib/providers";
import type { DropForm, ProviderId } from "@/lib/types";
import { getName, getShareLocation, setName, setShareLocation } from "@/lib/identity";
import { useNow } from "@/lib/hooks";
import { ProviderDot } from "./ProviderDot";
import { durLabel } from "@/lib/time";

// You don't count hours when you're rate-limited — the provider tells you a
// TIME ("back at 18:00"). So the form asks for the clock time in your own
// timezone; we do the math. These offsets just seed the quick-pick chips.
const CHIP_OFFSETS_MIN = [15, 30, 60, 120, 240, 480];

const pad = (n: number) => String(n).padStart(2, "0");

function hmFromMs(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Chip target: now + offset, snapped UP to a 5-min mark so it reads like a
 *  clock time someone would actually say ("14:35", never "14:33"). */
function chipHM(now: number, offsetMin: number): string {
  const t = now + offsetMin * 60_000;
  return hmFromMs(Math.ceil(t / 300_000) * 300_000);
}

/** Minutes from now until the chosen local clock time. A time that already
 *  passed today means tomorrow. Clamped to the server's 5m–24h window. */
function minutesUntil(hm: string, now: number): number {
  const [h, m] = hm.split(":").map(Number);
  const d = new Date(now);
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  let diff = Math.round((d.getTime() - now) / 60_000);
  if (diff <= 0) diff += 1440;
  return Math.min(1440, Math.max(5, diff));
}

export function KillModal({ onClose, onDrop }: { onClose: () => void; onDrop: (form: DropForm) => void }) {
  const [provider, setProvider] = useState<ProviderId>("claude");
  const [until, setUntil] = useState(() => chipHM(Date.now(), 60)); // local clock time you're back
  const [share, setShare] = useState(() => getShareLocation());
  const [name] = useState(() => getName());
  const [message, setMessage] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  // Keeps the chips + "behind the wall" summary honest while the modal is open.
  const now = useNow(30_000);

  // Ask for precise location only when the user opts in.
  useEffect(() => {
    if (!share) return;
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setCoords(null),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 600000 },
    );
  }, [share]);

  function toggleShare(on: boolean) {
    setShare(on);
    setShareLocation(on);
    if (!on) setCoords(null);
  }

  // No await here — the page opens your card on the very next frame and confirms
  // with the server in the background. The modal's only job is the form.
  function submit() {
    const cleanName = name.trim() || getName();
    setName(cleanName);
    onDrop({
      name: cleanName,
      provider,
      minutes: minutesUntil(until, Date.now()),
      share,
      coords,
      message: message.trim() || undefined,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[900] flex items-end justify-center sm:items-center" role="dialog" aria-modal>
      <div className="vk-backdrop-in absolute inset-0 bg-black/70 backdrop-blur-md" onClick={onClose} />
      <div className="glass vk-modal-in relative z-10 max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl border border-coral/20 p-4 shadow-[0_30px_80px_-20px_rgba(255,94,91,0.45)] sm:rounded-2xl sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
            <span className="text-2xl" aria-hidden>💀</span>
            You hit the wall <span className="text-coral">:(</span>
          </h2>
          <button
            onClick={onClose}
            className="grid min-h-11 min-w-11 touch-manipulation place-items-center rounded-full text-white/40 hover:bg-white/5 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Provider */}
        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-white/40">Who killed your vibe?</label>
        <div className="mb-4 grid grid-cols-5 gap-1.5">
          {PROVIDER_LIST.map((p) => (
            <button
              key={p.id}
              onClick={() => setProvider(p.id)}
              className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[11px] transition ${
                provider === p.id ? "border-white/40 bg-white/10" : "border-white/10 hover:bg-white/5"
              }`}
            >
              <ProviderDot glow={p.glow} className="h-3 w-3" />
              {p.label}
            </button>
          ))}
        </div>

        {/* Until when — the clock time your provider promised, in YOUR timezone.
            No counting hours; pick "18:00" and we do the math. */}
        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-white/40">
          You&apos;re back at… (your local time)
        </label>
        <div className="mb-2 grid grid-cols-6 gap-1.5">
          {CHIP_OFFSETS_MIN.map((m) => {
            const hm = chipHM(now, m);
            return (
              <button
                key={m}
                onClick={() => setUntil(hm)}
                className={`rounded-lg border py-1.5 transition ${
                  until === hm ? "border-ember/60 bg-ember/15 text-ember" : "border-white/10 text-white/70 hover:bg-white/5"
                }`}
              >
                <span className="block font-mono text-xs font-semibold tabular-nums">{hm}</span>
                <span className="block text-[9px] opacity-50">+{durLabel(m)}</span>
              </button>
            );
          })}
        </div>
        <div className="mb-4 flex items-center gap-2">
          <input
            type="time"
            value={until}
            onChange={(e) => e.target.value && setUntil(e.target.value)}
            className="rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 font-mono text-sm text-ember [color-scheme:dark] focus:border-ember/50 focus:outline-none"
          />
          <span className="flex-1 text-right text-xs text-white/45">
            ⏳ <span className="font-mono text-ember">{durLabel(minutesUntil(until, now))}</span> behind the wall
          </span>
        </div>

        {/* Optional message */}
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 140))}
          placeholder="Optional: last words… (e.g. 'mid-refactor, of course')"
          className="mb-4 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-electric/50 focus:outline-none"
        />

        {/* Location toggle — privacy first */}
        <button
          onClick={() => toggleShare(!share)}
          className="mb-1 flex w-full items-center justify-between rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-left"
        >
          <span>
            <span className="block text-sm text-white">Share approximate location</span>
            <span className="block text-[11px] text-white/40">
              {share ? "Using a jittered estimate — never your exact spot." : "Off → placed by coarse region only."}
            </span>
          </span>
          <span className={`relative h-6 w-11 rounded-full transition ${share ? "bg-electric/70" : "bg-white/15"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${share ? "left-[22px]" : "left-0.5"}`} />
          </span>
        </button>
        <p className="mb-4 text-[12px] leading-snug text-white/30">
          🔒 We always estimate &amp; jitter locations. No accounts, no tracking — everything lives in your browser.
        </p>

        <button
          onClick={submit}
          className="w-full rounded-xl bg-coral py-3 text-sm font-bold text-black transition hover:brightness-110"
        >
          Drop my pin 🪦
        </button>
      </div>
    </div>
  );
}
