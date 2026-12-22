"use client";

// The whole CTA lives inside ONE big red orb — no separate card. It floats off the
// map with a deep coral glow and opens the kill modal on the first tap. An ✕
// dismisses it so you can roam the map; a compact pill brings the action back.
export function KillButton({
  variant = "hero",
  onClick,
  onDismiss,
}: {
  variant?: "hero" | "compact";
  onClick: () => void;
  onDismiss?: () => void;
}) {
  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="I've been hit — log your kill"
        className="vk-pulse pointer-events-auto flex min-h-11 touch-manipulation items-center gap-2 rounded-full bg-coral px-4 py-2.5 text-sm font-black uppercase tracking-wide text-black shadow-[0_12px_40px_-8px_rgba(255,94,91,0.7)] transition hover:scale-105 active:scale-95"
      >
        <span className="text-base" aria-hidden>💀</span>
        I&apos;ve been hit
      </button>
    );
  }

  return (
    <div className="vk-float pointer-events-auto relative h-40 w-40 sm:h-44 sm:w-44">
      <button
        type="button"
        onClick={onClick}
        aria-label="I've been hit — log your kill"
        className="grid h-full w-full touch-manipulation place-items-center rounded-full bg-gradient-to-b from-[#ff7a72] to-coral text-black shadow-[0_28px_70px_-12px_rgba(255,94,91,0.75)] ring-1 ring-white/20 transition-transform duration-150 hover:scale-[1.04] active:scale-95"
      >
        <span className="flex flex-col items-center leading-none">
          <span className="relative grid place-items-center" aria-hidden>
            <span className="absolute text-[3.25rem] opacity-30">⚔️</span>
            <span className="relative text-[2.75rem] drop-shadow-sm">💀</span>
          </span>
          <span className="mt-2 text-[12px] font-black uppercase tracking-wider">I&apos;ve been hit</span>
          <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-black/45">
            rate-limited? drop it
          </span>
        </span>
      </button>

      {/* A real sibling button avoids nesting an interactive role inside the CTA. */}
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss hit button"
          onClick={onDismiss}
          className="absolute -right-1.5 -top-1.5 z-10 grid h-10 w-10 touch-manipulation place-items-center rounded-full bg-[#150f12] text-[15px] font-bold text-white shadow-lg ring-2 ring-white/25 transition hover:scale-110 hover:bg-black"
        >
          ✕
        </button>
      )}
    </div>
  );
}
