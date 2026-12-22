import { NextRequest, NextResponse } from "next/server";
import { react } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const ALLOWED = new Set(["good4u", "sympathy", "handshake", "view"]);

// POST /api/pins/:id/react  body: { action: "good4u" | "sympathy" | "view" }
// Per-user dedupe is enforced both client-side for instant feedback and with a
// short-lived Redis NX marker so double taps / concurrent tabs cannot inflate a
// tally. The same server path enforces sympathy-vs-Good4U phase correctness.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let action = "";
  let reactorId = "";
  try {
    const body = await req.json();
    action = String(body.action ?? "");
    reactorId = String(body.userId ?? "").trim().slice(0, 64);
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (!ALLOWED.has(action)) return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  if (action !== "view" && !reactorId) {
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  }

  // Throttle reactions per IP (spam guard).
  const rl = await rateLimit("react", clientIp(req.headers), 200, 60);
  if (!rl.ok) return NextResponse.json({ error: "rate", message: "Easy on the love — try again in a minute." }, { status: 429 });

  // Coarse country of whoever reacted → lets the feed read "🇳🇱 → 🇧🇷".
  const actorCountry = req.headers.get("x-vercel-ip-country") ?? undefined;
  const result = await react(
    id,
    action as "good4u" | "sympathy" | "handshake" | "view",
    reactorId || undefined,
    actorCountry,
  );
  if (!result) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(result);
}
