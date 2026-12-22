"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AttributionControl, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { Pin } from "@/lib/types";
import { provider } from "@/lib/providers";
import { Fireworks } from "./Fireworks";
import { PinPopup } from "./PinPopup";
import { WallWeather } from "./WallWeather";
import { reactPin } from "@/lib/api";

export interface FocusTarget {
  id: string;
  lat: number;
  lng: number;
  /** Bumped on every focus request so re-clicking the same pin re-flies. */
  n: number;
  /** Own-drop / instant reveal: skip the lazy glide and SNAP the view so the
   *  card is on screen the very frame it lands (the card is the dopamine hit). */
  snap?: boolean;
}

export interface ArriveTarget {
  lat: number;
  lng: number;
  /** Bumped once to trigger the one-time arrival fly-in. */
  n: number;
}

// How recently a kill / resurrection counts as "fresh" — only fresh pins get the
// drop-in + a brief (finite) attention ring. Everything else renders as a static
// halo, so thousands of idle pins on screen cost zero animation.
const FRESH_KILL_MS = 15_000;
const FRESH_RISE_MS = 30_000;

function makeIcon(pin: Pin): L.DivIcon {
  const meta = provider(pin.provider);
  const glow = pin.resurrected ? "#ffd166" : meta.glow;
  const emoji = pin.resurrected ? "🎆" : "💀";
  const now = Date.now();
  const freshKill = !pin.resurrected && now - pin.createdAt < FRESH_KILL_MS;
  const freshRise = pin.resurrected && now - pin.recoverAt < FRESH_RISE_MS;
  const container = `vk-pin${pin.resurrected ? " vk-pin-resurrected" : ""}`;
  // Pulse ring only on fresh kills/resurrections (self-stopping); drop-in only on
  // a fresh kill. Backdated ambient devs are never "fresh", so they arrive calm.
  const glowCls =
    "vk-pin-glow" + (freshKill || freshRise ? " vk-pin-pulse" : "") + (freshKill ? " vk-pin-new" : "");
  return L.divIcon({
    className: container,
    html: `<span class="${glowCls}" style="color:${glow};background:radial-gradient(circle, ${glow}55 0%, transparent 70%)"></span><span class="vk-pin-emoji">${emoji}</span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -12],
  });
}

// Render only what's in view, capped, so the DOM never holds thousands of markers
// at once. Your own pin and any focused pin are always kept (their cards must work).
const RENDER_CAP = 400;

function cullPins(
  pins: Pin[],
  bounds: L.LatLngBounds | null,
  myPinId: string | null,
  focusId: string | null,
): Pin[] {
  let arr = bounds ? pins.filter((p) => bounds.contains([p.lat, p.lng])) : pins;
  if (arr.length > RENDER_CAP) arr = arr.slice(0, RENDER_CAP); // pins arrive newest-first
  const ids = new Set(arr.map((p) => p.id));
  for (const must of [myPinId, focusId]) {
    if (must && !ids.has(must)) {
      const p = pins.find((x) => x.id === must);
      if (p) {
        arr = [...arr, p];
        ids.add(must);
      }
    }
  }
  return arr;
}

// One marker. Memoized so an unchanged pin never re-renders on a poll — that's
// what stops the whole map from flickering/"refreshing" every few seconds.
// Keep auto-panned popups clear of the fixed overlay furniture: the provider
// filter bar up top (taller zone on phones, where it sits below the header)
// and the bottom sheet toggle. Computed once — a mid-session resize just gets
// slightly conservative padding.
const COMPACT = typeof window !== "undefined" && window.innerWidth < 640;
const POPUP_PAD_TOP: [number, number] = COMPACT ? [12, 156] : [12, 60];
const POPUP_PAD_BOTTOM: [number, number] = COMPACT ? [12, 140] : [12, 24];

const PinMarker = memo(function PinMarker({
  pin,
  mine,
  onRef,
}: {
  pin: Pin;
  mine: boolean;
  onRef: (id: string, m: L.Marker | null) => void;
}) {
  // Icon is stable unless the pin's look actually changes (death ↔ resurrection),
  // so reactions/presence updates never re-trigger the spawn glow animation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const icon = useMemo(() => makeIcon(pin), [pin.provider, pin.resurrected]);
  const ref = useRef<L.Marker | null>(null);

  // YOUR OWN pin opens its card the instant this marker mounts — no dependency on
  // any external focus/ref timing (which kept failing). By the time this effect
  // runs, react-leaflet has already added the layer to the map and bound the
  // popup (child effects run first), so openPopup() is guaranteed to work. The
  // popup's autoPan brings it into view. This is what makes the card appear
  // IMMEDIATELY after a drop and on every reload while you're still down.
  useEffect(() => {
    if (mine && ref.current) ref.current.openPopup();
  }, [mine]);

  return (
    <Marker
      position={[pin.lat, pin.lng]}
      icon={icon}
      ref={(r) => {
        ref.current = r;
        onRef(pin.id, r);
      }}
      eventHandlers={{
        popupopen: () => {
          if (!mine) reactPin(pin.id, "view").catch(() => {});
        },
      }}
    >
      {/* Your own card stays open and is wide enough to host the Campfire. */}
      <Popup
        autoClose={!mine}
        closeOnClick={!mine}
        maxWidth={mine ? 340 : 300}
        minWidth={mine ? (COMPACT ? 250 : 300) : 0}
        autoPanPaddingTopLeft={POPUP_PAD_TOP}
        autoPanPaddingBottomRight={POPUP_PAD_BOTTOM}
        className={mine ? "vk-mypopup" : undefined}
      >
        <PinPopup pin={pin} isMine={mine} />
      </Popup>
    </Marker>
  );
});

// Flies to a focused pin and opens its card — but only ONCE per request. Without
// the `opened` guard this effect (which re-runs on every poll via `pins`) would
// re-open the popup every few seconds, and the popup's autoPan would yank the
// map around. That repeated reopen was the "map moves randomly" glitch.
function FocusController({
  focusTarget,
  pins,
  markerRefs,
}: {
  focusTarget: FocusTarget | null;
  pins: Pin[];
  markerRefs: React.RefObject<Map<string, L.Marker>>;
}) {
  const map = useMap();
  const flown = useRef<number>(-1);
  const opened = useRef<number>(-1);
  const hooked = useRef<number>(-1);

  useEffect(() => {
    if (!focusTarget) return;
    const n = focusTarget.n;
    const id = focusTarget.id;

    // Snappy, dramatic fly straight to the pin — unless this is an instant drop,
    // in which case we SNAP (no glide) so your card is there the moment it lands.
    if (flown.current !== n) {
      flown.current = n;
      if (focusTarget.snap) {
        map.setView([focusTarget.lat, focusTarget.lng], Math.max(map.getZoom(), 6), { animate: false });
      } else {
        map.flyTo([focusTarget.lat, focusTarget.lng], 7, { duration: 1.0 });
      }
    }

    // Open the card the INSTANT its marker exists — the optimistic cache insert
    // means it's usually already mounted this same render, so this is "BAM, no
    // timer". Opening while the map is still flying is fine. closePopup() first
    // kills any arrival / stray card so yours is the only one that stays.
    const openNow = () => {
      const m = markerRefs.current?.get(id);
      if (!m) return;
      map.closePopup();
      m.openPopup();
      opened.current = n;
    };
    if (opened.current !== n) openNow();

    // Re-assert once the flight settles, so the card wins any autoPan / stray
    // popup race. Attach once per focus request, and only if it's still newest.
    if (hooked.current !== n) {
      hooked.current = n;
      map.once("moveend", () => {
        if (flown.current === n) openNow();
      });
    }
  }, [focusTarget, pins, map, markerRefs]);

  return null;
}

// (Auto-follow removed: now that ambient devs keep the map populated, a controller
// that flew to every freshly-seen pin chased the view around every few seconds and
// made the map unusable. A lively, stable map is the better trade.)

// On arrival, eases the map to the visitor's own region (from coarse IP geo) so
// they open on a populated neighbourhood instead of the whole globe. One-time;
// only used when you don't have your own pin to fly to.
function ArriveController({ arriveAt }: { arriveAt: ArriveTarget | null }) {
  const map = useMap();
  const flown = useRef(-1);
  useEffect(() => {
    if (!arriveAt || flown.current === arriveAt.n) return;
    flown.current = arriveAt.n;
    map.flyTo([arriveAt.lat, arriveAt.lng], 5, { duration: 1.8 });
  }, [arriveAt, map]);
  return null;
}

// Reports the visible bounds up so the parent can render only on-screen markers.
function BoundsTracker({ onChange }: { onChange: (b: L.LatLngBounds) => void }) {
  const map = useMapEvents({
    moveend: () => onChange(map.getBounds()),
    zoomend: () => onChange(map.getBounds()),
  });
  return null;
}

// Tells the page whether ANY card (popup) is open — on small screens the big
// CTA steps aside while you're reading a card instead of covering its buttons.
function PopupWatcher({ onToggle }: { onToggle: (open: boolean) => void }) {
  useMapEvents({
    popupopen: () => onToggle(true),
    popupclose: () => onToggle(false),
  });
  return null;
}

// Jumps back out to the whole world when the user hits "Global View".
function GlobalViewController({ seq }: { seq: number }) {
  const map = useMap();
  const last = useRef(0);
  useEffect(() => {
    if (seq > 0 && seq !== last.current) {
      last.current = seq;
      map.flyTo([20, 10], 3, { duration: 1.6 });
    }
  }, [seq, map]);
  return null;
}

export default function MapView({
  pins,
  myPinId,
  focusTarget,
  arriveTarget = null,
  globalViewSeq = 0,
  weather = false,
  onCardToggle,
}: {
  pins: Pin[];
  myPinId: string | null;
  focusTarget: FocusTarget | null;
  arriveTarget?: ArriveTarget | null;
  globalViewSeq?: number;
  weather?: boolean;
  /** Fires when any pin card opens/closes (mobile hides the big CTA meanwhile). */
  onCardToggle?: (open: boolean) => void;
}) {
  const markerRefs = useRef(new Map<string, L.Marker>());
  const [bounds, setBounds] = useState<L.LatLngBounds | null>(null);

  // Stable ref-setter so memoized markers never re-render just to rebind a ref.
  const setMarkerRef = useCallback((id: string, m: L.Marker | null) => {
    if (m) markerRefs.current.set(id, m);
    else markerRefs.current.delete(id);
  }, []);

  // Only mount markers that are actually on screen (capped) — keeps the DOM light
  // even with thousands of pins live. Weather/Fireworks still see every pin.
  const rendered = useMemo(
    () => cullPins(pins, bounds, myPinId, focusTarget?.id ?? null),
    [pins, bounds, myPinId, focusTarget],
  );

  return (
    <MapContainer
      center={[25, 10]}
      zoom={3}
      // minZoom 3 keeps one world wide enough to fill the viewport, so you can
      // never zoom out far enough to see the map tiled side-by-side.
      minZoom={3}
      maxZoom={12}
      // One bounded world — pan/zoom freely inside, but no endless wrapping.
      // Infinite wrap let Leaflet jump the view a whole world over to chase a
      // popup, which fed the "map moves randomly" glitch. Hard edges fix that.
      maxBounds={[
        [-85, -180],
        [85, 180],
      ]}
      maxBoundsViscosity={1}
      zoomControl={false}
      // Bottom-left: the full-height feed column owns the bottom-right corner.
      attributionControl={false}
      className="absolute inset-0 h-full w-full"
      style={{ background: "#050507" }}
    >
      <AttributionControl position="bottomleft" />
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        attribution="&copy; OpenStreetMap &copy; CARTO"
        subdomains="abcd"
        noWrap
        maxZoom={20}
      />

      {rendered.map((pin) => (
        <PinMarker key={pin.id} pin={pin} mine={pin.id === myPinId} onRef={setMarkerRef} />
      ))}

      {weather && <WallWeather pins={pins} />}

      <Fireworks pins={pins} />
      {onCardToggle && <PopupWatcher onToggle={onCardToggle} />}
      <BoundsTracker onChange={setBounds} />
      <FocusController focusTarget={focusTarget} pins={pins} markerRefs={markerRefs} />
      <ArriveController arriveAt={arriveTarget} />
      <GlobalViewController seq={globalViewSeq} />
    </MapContainer>
  );
}
