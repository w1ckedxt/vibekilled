/** One string hash for the whole app (lore, aliases, hub cities, feed quips) —
 *  the classic h*31+char rolled into a non-negative int. Deterministic across
 *  server and client, so seeded picks always agree. */
export function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
