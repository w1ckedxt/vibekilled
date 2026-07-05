// The provider glow-dot — the one colored identity mark used everywhere a
// provider shows up (filter pills, cards, modals, panels). One idiom, one place.
export function ProviderDot({
  glow,
  className = "h-2 w-2",
  glowing = true,
  dim = false,
}: {
  /** Provider accent color (see lib/providers). */
  glow: string;
  /** Size override, e.g. "h-3 w-3". */
  className?: string;
  /** Soft halo around the dot. */
  glowing?: boolean;
  /** Faded look for disabled/off states. */
  dim?: boolean;
}) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full transition ${className}`}
      style={{ background: glow, boxShadow: glowing ? `0 0 8px ${glow}` : "none", opacity: dim ? 0.4 : 1 }}
    />
  );
}
