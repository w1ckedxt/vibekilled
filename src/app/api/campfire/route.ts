import { NextRequest, NextResponse } from "next/server";
import { getUserActivePin, joinCampfire } from "@/lib/store";

export const dynamic = "force-dynamic";

// POST /api/campfire — register "around the fire" presence (down devs on their
// own card); returns the live real-human count.
export async function POST(req: NextRequest) {
  let userId = "";
  try {
    userId = String((await req.json()).userId ?? "").trim().slice(0, 64);
  } catch {
    return NextResponse.json({ error: "invalid", message: "Invalid body" }, { status: 400 });
  }
  if (!userId || !(await getUserActivePin(userId))) {
    return NextResponse.json({ live: 0 }, { status: 200 });
  }
  const live = await joinCampfire(userId);
  return NextResponse.json({ live }, { headers: { "Cache-Control": "no-store" } });
}
