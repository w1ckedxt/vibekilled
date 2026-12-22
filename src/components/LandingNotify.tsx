"use client";

import { useEffect, useState } from "react";
import { notifySupported, notifyPermission, requestNotify, landingDismissed, dismissLanding } from "@/lib/notify";
import { toast } from "@/lib/toast";

// The moment you land, offer browser notifications — framed around what we
// actually ping for: incoming sympathy / Good4U on your pin (see fireReaction)
// and your resurrection (see fireResurrection). The native OS prompt still only
// fires on the explicit "Enable" tap, so it stays gesture-safe across browsers
// (Safari/iOS included).
// Shown once per device; reading window/localStorage is gated behind `mounted`
// so the first render matches the server and never trips hydration.
export function LandingNotify({ hidden = false }: { hidden?: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(t);
  }, []);

  if (!mounted || gone || hidden) return null;
  if (!notifySupported() || notifyPermission() !== "default" || landingDismissed()) return null;

  async function enable() {
    const res = await requestNotify();
    dismissLanding();
    setGone(true);
    if (res === "granted") {
      toast({
        tone: "info",
        emoji: "🔔",
        title: "Notifications on",
        body: "We'll ping you for sympathy, Good4U & the moment you're back.",
        ttl: 5000,
      });
    }
  }

  function notNow() {
    dismissLanding();
    setGone(true);
  }

  return (
    // Mobile: a banner up top (the bottom edge belongs to the sheet toggle +
    // map controls). Desktop: tucked bottom-left as before.
    <div className="glass pointer-events-auto fixed inset-x-3 top-[7.5rem] z-[900] rounded-2xl border border-electric/25 bg-electric/[0.07] p-2.5 sm:inset-x-auto sm:bottom-6 sm:left-3 sm:top-auto sm:w-[300px] sm:p-3.5">
      <p className="text-[13px] font-bold text-white/90">
        <span className="sm:hidden">🔔 Get sympathy &amp; comeback pings</span>
        <span className="hidden sm:inline">🔔 Don&apos;t miss your people</span>
      </p>
      <p className="mt-1 hidden text-[12px] leading-snug text-white/60 sm:block">
        Turn on notifications and we&apos;ll ping you when a dev sends you sympathy or a Good4U — and the second
        you&apos;re resurrected.
      </p>
      <div className="mt-2 flex gap-2 sm:mt-2.5">
        <button
          onClick={enable}
          className="min-h-11 flex-1 touch-manipulation rounded-lg bg-electric/85 px-3 text-[13px] font-bold text-black transition hover:brightness-110"
        >
          <span className="sm:hidden">Turn on</span>
          <span className="hidden sm:inline">Enable notifications</span>
        </button>
        <button
          onClick={notNow}
          className="min-h-11 touch-manipulation rounded-lg border border-white/10 px-3 text-[13px] font-semibold text-white/55 transition hover:text-white"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
