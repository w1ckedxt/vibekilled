"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMe, useNow, usePins, usePresence, useStats } from "@/lib/hooks";
import { addUnlocked, clearReactions, getMyPin, getName, getUserId, setMyPin, takeFirstVisit } from "@/lib/identity";
import { createPin, fetchWhereami, type CreateResponse } from "@/lib/api";
import { obfuscate, hubForSeed } from "@/lib/geo";
import { toast } from "@/lib/toast";
import { PROVIDER_LIST } from "@/lib/providers";
import type { DropForm, Pin, ProviderId } from "@/lib/types";
import type { FocusTarget, ArriveTarget } from "@/components/MapView";
import { KillButton } from "@/components/KillButton";
import { KillModal } from "@/components/KillModal";
import { DropFlash } from "@/components/DropFlash";
import { LolReads } from "@/components/LolReads";
import { Leaderboard } from "@/components/Leaderboard";
import { LandingNotify } from "@/components/LandingNotify";
import { LiveFeed } from "@/components/LiveFeed";
import { MedalsPanel } from "@/components/MedalsPanel";
import { ProviderFilter } from "@/components/ProviderFilter";
import { ReactionFX } from "@/components/ReactionFX";
import { ReactionNotify } from "@/components/ReactionNotify";
import { SessionPanel } from "@/components/SessionPanel";
import { ShareButton } from "@/components/ShareButton";
import { StatsBar } from "@/components/StatsBar";
import { TabBar } from "@/components/TabBar";
import { SallyBadge } from "@/components/SallyBadge";
import { NowPlaying } from "@/components/NowPlaying";
import { Toaster } from "@/components/Toaster";
import { durLabel } from "@/lib/time";

const ALL_PROVIDERS = new Set<ProviderId>(PROVIDER_LIST.map((p) => p.id));
const DEV = process.env.NEXT_PUBLIC_VK_DEV === "1";

// Closest pin to a coordinate (rough planar distance, lng scaled by latitude —
// plenty accurate at city/region scale). Used to land arrivals on a real card.
function nearestPin(pins: Pin[], loc: { lat: number; lng: number }, exceptId?: string | null): Pin | null {
  const cos = Math.cos((loc.lat * Math.PI) / 180);
  let best: Pin | null = null;
  let bestD = Infinity;
  for (const p of pins) {
    if (p.id === exceptId) continue;
    const dLat = p.lat - loc.lat;
    const dLng = (p.lng - loc.lng) * cos;
    const d = dLat * dLat + dLng * dLng;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center text-white/30">Loading the graveyard…</div>,
});

// A fully-formed local pin so your card is alive on the very first frame — no
// waiting on the server. The server's real pin (real id, jittered coords, flag)
// replaces this a moment later. Coords fall back GPS → arrival area → your stable
// dev-hub (the same last-resort the server uses), so the reconcile shift is tiny.
function buildOptimisticPin(form: DropForm, fallback: { lat: number; lng: number } | null): Pin {
  const now = Date.now();
  const src = form.coords ?? fallback ?? hubForSeed(getUserId());
  const { lat, lng } = obfuscate(src.lat, src.lng); // jitter locally too — never an exact spot on the map
  return {
    id: `tmp_${crypto.randomUUID()}`,
    provider: form.provider,
    lat,
    lng,
    createdAt: now,
    recoverAt: now + form.minutes * 60_000,
    name: form.name,
    message: form.message,
    good4u: 0,
    sympathy: 0,
    views: 0,
    handshake: 1, // a warm welcome — you're never alone behind the wall 🤝
    resurrected: false,
  };
}

type LeftKey = "medals" | "kings";
type MobileKey = "globe" | "kings" | "medals";

export default function Home() {
  const qc = useQueryClient();
  const { data: pins } = usePins();
  const { data: stats } = useStats();
  const online = usePresence();
  const [userId, setUserId] = useState<string | null>(null);
  const [myPinId, setMyPinId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [arrive, setArrive] = useState<ArriveTarget | null>(null);
  const [arriveLoc, setArriveLoc] = useState<{ lat: number; lng: number } | null>(null);
  const arrivedRef = useRef(false);
  const focusSeq = useRef(0);
  // Tracks the newest real kill we've already flown to, so the live map only
  // jumps once per fresh casualty (and never on first load — see below).
  const lastKillSeq = useRef<number | null>(null);
  const [enabled, setEnabled] = useState<Set<ProviderId>>(() => new Set(ALL_PROVIDERS));
  const [leftTab, setLeftTab] = useState<LeftKey>("medals");
  const [mobileTab, setMobileTab] = useState<MobileKey>("globe");
  const [globalSeq, setGlobalSeq] = useState(0);
  // Mobile panels start collapsed so the big "I've been hit" CTA is the first
  // thing in reach — the map + button shouldn't be buried under feeds.
  const [sheetOpen, setSheetOpen] = useState(false);
  // Tap the ✕ to stash the big CTA and roam the map; a compact pill brings it back.
  const [ctaDismissed, setCtaDismissed] = useState(false);
  // Any pin card open? On phones the hero CTA steps aside for it (they both
  // want the centre of the screen) and returns the moment the card closes.
  const [cardOpen, setCardOpen] = useState(false);
  // Bumped on every kill so the DROPPED celebration replays.
  const [dropSeq, setDropSeq] = useState(0);
  // Satirical "Wall Weather" storm overlay toggle.
  const [weatherOn, setWeatherOn] = useState(false);
  const didInitFocus = useRef(false);
  const { data: me } = useMe(userId);
  const pageNow = useNow(30_000);

  useEffect(() => {
    // Defer the browser-storage snapshot one task: the server render stays
    // deterministic and React's strict set-state-in-effect rule stays clean.
    const t = setTimeout(() => {
      setMyPinId(getMyPin());
      setUserId(getUserId());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Resolve our coarse area on load — used both to fly first-time visitors into a
  // populated neighbourhood (see the arrival effect) AND as the location a fresh
  // drop's optimistic card lands on, so it matches where the server will place it
  // (no visible jump on reconcile — including for a resurrected dev re-dropping).
  // Seeding nearby devs is gated to a device's first-ever visit; refreshes just
  // re-center the map, they never spawn more bots.
  useEffect(() => {
    let alive = true;
    fetchWhereami(takeFirstVisit()).then((loc) => {
      if (alive && loc) setArriveLoc(loc);
    });
    return () => {
      alive = false;
    };
  }, []);

  const allPins = useMemo(() => pins ?? [], [pins]);
  const visiblePins = useMemo(() => allPins.filter((p) => enabled.has(p.provider)), [allPins, enabled]);
  const down = Boolean(myPinId);
  const myPin = allPins.find((p) => p.id === myPinId);

  // On load, fly to your own pin so the map opens on YOUR area.
  useEffect(() => {
    if (didInitFocus.current || !myPinId || !myPin) return;
    didInitFocus.current = true;
    focusOn({ id: myPin.id, lat: myPin.lat, lng: myPin.lng });
  }, [myPinId, myPin]);

  // Arrival (no pin of your own): desktop opens the nearest casualty for quick
  // reactions; mobile keeps the primary hit action clear and only flies to the
  // coarse region. Both wait for the first pin batch so the map is ready.
  useEffect(() => {
    if (arrivedRef.current || !arriveLoc) return;
    if (myPinId) {
      arrivedRef.current = true; // your own pin's focus already handles arrival
      return;
    }
    if (!allPins.length) return; // wait for the first batch
    arrivedRef.current = true;
    // On a phone, the primary job is logging your own hit: land in the region
    // without auto-opening a card that hides the hero CTA. Desktop has enough
    // room to keep the richer "arrive on a casualty" behaviour.
    if (window.matchMedia("(max-width: 639px)").matches) {
      flyToRegion(arriveLoc);
      return;
    }
    const near = nearestPin(allPins, arriveLoc, myPinId);
    if (near) focusOn({ id: near.id, lat: near.lat, lng: near.lng });
    else flyToRegion(arriveLoc);
  }, [arriveLoc, allPins, myPinId]);

  // Live "dev down" — when a REAL casualty arrives (ambient never sets this),
  // fly the open map straight to them so watchers see it happen. We baseline the
  // seq on first load (no jump to old kills) and skip our own freshly-dropped pin
  // (the drop flow already centered us).
  useEffect(() => {
    const lk = stats?.lastKill;
    if (!lk) return;
    if (lastKillSeq.current === null) {
      lastKillSeq.current = lk.seq; // first sight → just remember, don't fly
      return;
    }
    if (lk.seq <= lastKillSeq.current) return;
    lastKillSeq.current = lk.seq;
    // Never yank the view away while YOU'RE down — your own card (with the
    // Campfire) must stay open and win. Also skip your own kill / stale ones.
    if (myPinId || Date.now() - lk.at > 30_000) return;
    focusOn({ id: lk.id, lat: lk.lat, lng: lk.lng });
    toast({ tone: "warn", emoji: "💀", title: "A dev just went down", body: "Flying you to the fresh casualty.", ttl: 4000 });
  }, [stats?.lastKill, myPinId]);

  function focusOn(t: { id: string; lat: number; lng: number; snap?: boolean }) {
    focusSeq.current += 1;
    setFocus({ ...t, n: focusSeq.current });
  }

  function flyToRegion(loc: { lat: number; lng: number }) {
    setArrive({ lat: loc.lat, lng: loc.lng, n: 1 });
  }

  function toggleProvider(id: ProviderId) {
    setEnabled((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size === 0 ? new Set(ALL_PROVIDERS) : next;
    });
  }

  function clearMine() {
    setMyPin(null);
    setMyPinId(null);
  }

  function devReset() {
    clearMine();
    clearReactions(); // so you can hand out sympathy / Good4U again while testing
  }

  // ── The drop ─────────────────────────────────────────────────────────────────
  // Your card IS the dopamine hit, so it opens on the FIRST frame — no network in
  // the way. We seed a local pin, snap to it, and fire the celebration instantly;
  // the server confirmation lands a beat later and just reconciles the details.
  function dropPin(form: DropForm) {
    const optimistic = buildOptimisticPin(form, arriveLoc);
    openMyCard(optimistic);
    setModalOpen(false);

    createPin({
      userId: getUserId(),
      name: form.name,
      provider: form.provider,
      recoveryMinutes: form.minutes,
      shareLocation: form.share,
      lat: form.coords?.lat,
      lng: form.coords?.lng,
      message: form.message,
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    })
      .then((res) => reconcileDrop(optimistic.id, res))
      .catch((err) => rollbackDrop(optimistic.id, err));
  }

  // Seed the caches + open the card this render. Nothing here touches the network.
  function openMyCard(pin: Pin) {
    qc.setQueryData<Pin[]>(["pins"], (old) => {
      const list = old ?? [];
      return list.some((p) => p.id === pin.id) ? list : [pin, ...list];
    });
    // Seed the single-pin query too so the Campfire (useMyPin) is alive at once.
    qc.setQueryData(["pin", pin.id], pin);
    // We're focusing right here, so the on-load auto-focus must not double-fire.
    didInitFocus.current = true;
    setMyPinId(pin.id);
    setDropSeq((s) => s + 1); // fire the DROPPED celebration
    focusOn({ id: pin.id, lat: pin.lat, lng: pin.lng, snap: true });
  }

  // Swap the local pin for the server's real one (real id, jittered coords, flag,
  // country). Keeps the card open — the marker just re-mounts on the real id and
  // self-opens. Persist the REAL id so a reload restores the card.
  function reconcileDrop(tempId: string, res: CreateResponse) {
    const real = res.pin;
    qc.setQueryData<Pin[]>(["pins"], (old) => {
      const list = (old ?? []).filter((p) => p.id !== tempId && p.id !== real.id);
      return [real, ...list];
    });
    qc.removeQueries({ queryKey: ["pin", tempId] });
    qc.setQueryData(["pin", real.id], real);
    setMyPin(real.id);
    setMyPinId(real.id);
    qc.invalidateQueries({ queryKey: ["feed"] });
    qc.invalidateQueries({ queryKey: ["stats"] });
    qc.invalidateQueries({ queryKey: ["me"] });
    qc.invalidateQueries({ queryKey: ["leaderboard"] });
    focusOn({ id: real.id, lat: real.lat, lng: real.lng, snap: true });

    if (res.achievement) {
      addUnlocked(res.achievement.id);
      toast({
        tone: "achievement",
        emoji: res.achievement.emoji,
        title: `Achievement: ${res.achievement.title}`,
        body: res.achievement.blurb,
        ttl: 7000,
      });
    }
  }

  // The server said no (rate limit / cooldown / moderation). Pull the local pin
  // back out and tell them why — the rare, unhappy path.
  function rollbackDrop(tempId: string, err: unknown) {
    qc.setQueryData<Pin[]>(["pins"], (old) => (old ?? []).filter((p) => p.id !== tempId));
    qc.removeQueries({ queryKey: ["pin", tempId] });
    setMyPin(null);
    setMyPinId(null);
    const e = err as { status?: number; message?: string; data?: { message?: string } };
    toast({
      tone: "warn",
      emoji: "💀",
      title: "That drop didn't stick",
      body:
        e.data?.message ||
        (e.status === 409
          ? "You're still down — wait for your own resurrection before logging another."
          : e.message || "Something broke. How fitting."),
      ttl: 6000,
    });
  }

  // Your status card. The Campfire itself lives on your pin's card on the map.
  const myCard = (
    <SessionPanel
      myPinId={myPinId!}
      onClear={clearMine}
    />
  );

  const cooldownMinutes = me?.cooldownUntil
    ? Math.max(0, Math.ceil((me.cooldownUntil - pageNow) / 60_000))
    : 0;
  const coolingDown = !down && cooldownMinutes > 0;

  function leftPanel() {
    const fill = "min-h-0 lg:max-h-none"; // grow into the full-height rail, scroll inside
    return leftTab === "kings" ? <Leaderboard className={fill} /> : <MedalsPanel userId={userId} className={fill} />;
  }
  function mobilePanel() {
    if (mobileTab === "kings") return <Leaderboard />;
    if (mobileTab === "medals") return <MedalsPanel userId={userId} />;
    return <LiveFeed myPinId={myPinId} onFocus={focusOn} className="max-h-[44vh]" />;
  }

  return (
    <main className="relative h-full w-full overflow-hidden">
      <MapView pins={visiblePins} myPinId={myPinId} focusTarget={focus} arriveTarget={arrive} globalViewSeq={globalSeq} weather={weatherOn} onCardToggle={setCardOpen} />

      <div className="pointer-events-none absolute inset-0 z-[600]">
        {/* Header */}
        <div className="absolute left-3 top-3">
          <h1 className="flex items-center gap-1 text-base font-extrabold tracking-tight text-white sm:gap-2 sm:text-3xl">
            <span aria-hidden>💀</span>
            VibeKilled<span className="text-coral">.rip</span>
            <span className="vk-caret hidden font-mono text-electric sm:inline">▍</span>
          </h1>
          <div className="hidden sm:block">
            <p className="font-mono text-xs text-white/45">
              <span className="text-electric">&gt;</span> dev-down-detector
            </p>
            <SallyBadge />
          </div>
        </div>

        {/* Stats pill */}
        <div className="absolute right-3 top-3">
          <StatsBar online={online} />
        </div>

        {/* Provider filter */}
        <div className="absolute left-1/2 top-20 -translate-x-1/2 sm:top-3">
          <ProviderFilter pins={allPins} enabled={enabled} onToggle={toggleProvider} />
        </div>

        {/* LEFT column (desktop): Glory — Medals / Vibe Kings. Full-height like
            the right rail; panels grow into it and scroll inside themselves. */}
        <div className="absolute bottom-6 left-3 top-24 hidden w-[340px] flex-col gap-2 lg:flex">
          {/* Sally's live listening list — one source: the CynicalSally backend */}
          <NowPlaying />
          <TabBar
            tabs={[{ key: "medals", label: "🏅 Medals" }, { key: "kings", label: "👑 Vibe Kings" }]}
            active={leftTab}
            onChange={setLeftTab}
          />
          {leftPanel()}
        </div>

        {/* RIGHT column (desktop): your card+campfire (or intro) on top, and the
            Globe of Pain filling every remaining pixel down the screen edge —
            the feed is the heartbeat of the page, not a squeezed footnote. */}
        <div className="absolute bottom-6 right-3 top-24 hidden w-[360px] flex-col gap-2 lg:flex">
          {down ? myCard : <IntroCard online={online} />}
          <LiveFeed myPinId={myPinId} onFocus={focusOn} className="min-h-0 flex-1" />
        </div>

        {/* MOBILE bottom sheet — collapsible so the map stays usable */}
        <div className="absolute inset-x-3 bottom-24 flex flex-col gap-2 lg:hidden">
          <button
            onClick={() => setSheetOpen((o) => !o)}
            className="glass pointer-events-auto self-center rounded-full px-4 py-1.5 text-xs font-semibold text-white/70"
          >
            {sheetOpen ? "▼ hide panels" : "▲ show panels"}
          </button>
          {sheetOpen && (
            <div className="vk-scroll flex max-h-[66vh] flex-col gap-2 overflow-y-auto">
              {down ? myCard : <IntroCard online={online} />}
              <TabBar
                tabs={[
                  { key: "globe", label: "🌍" },
                  { key: "kings", label: "👑" },
                  { key: "medals", label: "🏅" },
                ]}
                active={mobileTab}
                onChange={setMobileTab}
              />
              {mobilePanel()}
            </div>
          )}
        </div>

        {/* Kill CTA — big & dead-center, compact while another card is open or
            after dismissal, and replaced by an honest cooldown status. */}
        {/* The action never disappears on phones. Opening a card swaps the orb
            for a bottom-left compact target, safely away from map controls. */}
        {!down && !coolingDown && (ctaDismissed || cardOpen) && (
          <div
            className={`absolute bottom-6 left-3 sm:left-1/2 sm:-translate-x-1/2 ${
              cardOpen && !ctaDismissed ? "sm:hidden" : ""
            }`}
          >
            <KillButton variant="compact" onClick={() => setModalOpen(true)} />
          </div>
        )}
        {!down && !coolingDown && !ctaDismissed && (
          <div
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 sm:top-auto sm:bottom-8 sm:translate-y-0 ${
              cardOpen ? "hidden sm:block" : ""
            }`}
          >
            <KillButton onClick={() => setModalOpen(true)} onDismiss={() => setCtaDismissed(true)} />
          </div>
        )}
        {coolingDown && (
          <div className="glass pointer-events-auto absolute bottom-6 left-3 rounded-full px-3.5 py-2 text-xs font-semibold text-white/65 sm:left-1/2 sm:-translate-x-1/2">
            🌱 next drop in <span className="font-mono text-ember">{durLabel(cooldownMinutes)}</span>
          </div>
        )}

        {/* Map controls — one tidy segmented card. On desktop the right rail now
            runs full-height, so the controls hug the visible map edge instead. */}
        <div className="glass pointer-events-auto absolute bottom-6 right-3 flex w-[136px] flex-col divide-y divide-white/10 overflow-hidden rounded-2xl text-[12px] font-semibold lg:right-[384px]">
          <button
            onClick={() => setWeatherOn((w) => !w)}
            className={`px-3.5 py-2 text-right transition ${
              weatherOn ? "bg-electric/10 text-electric" : "text-white/70 hover:bg-white/5 hover:text-white"
            }`}
          >
            🌦️ Weather
          </button>
          {down && myPin && (
            <button
              onClick={() => focusOn({ id: myPin.id, lat: myPin.lat, lng: myPin.lng })}
              className="px-3.5 py-2 text-right text-ember transition hover:bg-white/5"
            >
              🔥 My fire
            </button>
          )}
          <button
            onClick={() => setGlobalSeq((s) => s + 1)}
            className="px-3.5 py-2 text-right text-white/70 transition hover:bg-white/5 hover:text-white"
          >
            🌍 Global
          </button>
        </div>

        {/* Bottom-left: dev reset (Sally moved under the header) */}
        {DEV && (
          <button
            onClick={devReset}
            className="pointer-events-auto absolute bottom-4 left-4 hidden rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 font-mono text-xs text-white/60 hover:text-white lg:block"
          >
            🛠 dev: reset me
          </button>
        )}
      </div>

      {modalOpen && <KillModal onClose={() => setModalOpen(false)} onDrop={dropPin} />}
      <DropFlash seq={dropSeq} />
      <ReactionFX />
      {/* Backgrounded-tab pings for incoming sympathy / Good4U while you're down.
          Kept at the page root so it survives a collapsed mobile sheet. */}
      {down && <ReactionNotify myPinId={myPinId} />}
      <LandingNotify hidden={cardOpen || modalOpen} />
      <Toaster />
    </main>
  );
}

function IntroCard({ online }: { online: number }) {
  const { data } = useStats();
  const downNow = data?.active ?? 0;
  const [name, setNameLocal] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setNameLocal(getName()), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
    <div className="glass pointer-events-auto rounded-2xl p-4">
      {name && (
        <p className="mb-2 text-sm text-white/70">
          👋 oh look, it&apos;s <span className="font-bold text-electric">{name}</span>
        </p>
      )}
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-coral" />
        <span className="text-base font-bold text-white">
          <span className="text-coral">{downNow.toLocaleString()}</span> dev{downNow === 1 ? "" : "s"} down ·{" "}
          <span className="text-emerald-400">{online}</span> watching
        </span>
      </div>
      <p className="mt-1.5 text-[13px] leading-snug text-white/60">
        Hit a wall? Log it, watch the world resurrect, and let strangers feel your pain. No accounts. Locations are
        always estimated.
      </p>
      <ShareButton className="mt-3 w-full" />
    </div>
    <LolReads />
    </>
  );
}
