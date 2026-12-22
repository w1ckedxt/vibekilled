import { NextRequest, NextResponse } from "next/server";
import { getUserStats } from "@/lib/store";

export const dynamic = "force-dynamic";

// GET /api/me?userId=... — your all-time received love + leaderboard rank.
export async function GET(req: NextRequest) {
  const userId = (req.nextUrl.searchParams.get("userId") ?? "").slice(0, 64);
  const timezoneOffsetMinutes = Number(req.nextUrl.searchParams.get("timezoneOffsetMinutes") ?? 0);
  const stats = await getUserStats(userId, timezoneOffsetMinutes);
  return NextResponse.json(stats, { headers: { "Cache-Control": "no-store" } });
}
