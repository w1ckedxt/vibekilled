import { NextRequest, NextResponse } from "next/server";
import { heartbeat } from "@/lib/store";

export const dynamic = "force-dynamic";

// POST /api/presence — heartbeat from a viewer; returns current online count.
// The member is the visitor's userId — pin cards match it against ownerId for
// the online badge. (`sessionId` is accepted for old tabs from before the rename.)
export async function POST(req: NextRequest) {
  let userId = "anon";
  try {
    const body = await req.json();
    userId = String(body.userId ?? body.sessionId ?? "anon").slice(0, 48) || "anon";
  } catch {
    /* keep default */
  }
  const country = req.headers.get("x-vercel-ip-country") ?? undefined;
  const online = await heartbeat(userId, country);
  return NextResponse.json({ online }, { headers: { "Cache-Control": "no-store" } });
}
