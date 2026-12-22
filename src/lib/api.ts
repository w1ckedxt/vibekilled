"use client";

import type { FeedEvent, GlobalStats, LeaderRow, Pin, ProviderId, UserStats } from "./types";
import type { Achievement } from "./achievements";
import { getUserId } from "./identity";

async function jsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((data as { error?: string }).error ?? res.statusText), { status: res.status, data });
  return data as T;
}

export async function fetchPins(): Promise<Pin[]> {
  return (await jsonOrThrow<{ pins: Pin[] }>(await fetch("/api/pins", { cache: "no-store" }))).pins;
}

export interface VisitorLoc {
  lat: number;
  lng: number;
}

/** Coarse self-location to center the map on arrival (null if the edge can't
 *  resolve it, e.g. on localhost). Pass seed=true ONLY for a genuinely new
 *  visitor — that's the single moment we drop ambient devs near them. */
export async function fetchWhereami(seed: boolean): Promise<VisitorLoc | null> {
  try {
    const res = await fetch(`/api/whereami${seed ? "?seed=1" : ""}`, { cache: "no-store" });
    return (await res.json()).loc ?? null;
  } catch {
    return null;
  }
}

export async function fetchPin(id: string): Promise<Pin | null> {
  const res = await fetch(`/api/pins/${id}`, { cache: "no-store" });
  if (res.status === 404) return null;
  return (await jsonOrThrow<{ pin: Pin }>(res)).pin;
}

export async function fetchFeed(): Promise<FeedEvent[]> {
  return (await jsonOrThrow<{ events: FeedEvent[] }>(await fetch("/api/feed", { cache: "no-store" }))).events;
}

export async function fetchStats(): Promise<GlobalStats> {
  return (await jsonOrThrow<{ stats: GlobalStats }>(await fetch("/api/stats", { cache: "no-store" }))).stats;
}

export interface CreatePayload {
  userId: string;
  name: string;
  provider: ProviderId;
  recoveryMinutes: number;
  shareLocation: boolean;
  lat?: number;
  lng?: number;
  message?: string;
  /** Browser `Date#getTimezoneOffset()`, used only for calendar-day streaks. */
  timezoneOffsetMinutes: number;
}

export interface CreateResponse {
  pin: Pin;
  killCount: number;
  achievement: Achievement | null;
}

export async function createPin(payload: CreatePayload): Promise<CreateResponse> {
  return jsonOrThrow<CreateResponse>(
    await fetch("/api/pins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  );
}

export type { LeaderRow } from "./types";

export async function fetchLeaderboard(): Promise<LeaderRow[]> {
  return (await jsonOrThrow<{ leaderboard: LeaderRow[] }>(await fetch("/api/leaderboard", { cache: "no-store" }))).leaderboard;
}

export type MeStats = UserStats;

export async function joinCampfire(userId: string): Promise<number> {
  try {
    const res = await fetch("/api/campfire", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    return (await res.json()).live ?? 0;
  } catch {
    return 0;
  }
}

/** Report a finished Campfire Tetris game (fire-and-forget; never throws). The
 *  server drops it into the admin journey + bumps the play counter / high score. */
export async function reportTetris(payload: {
  userId: string;
  name: string;
  provider: ProviderId;
  score: number;
  lines: number;
}): Promise<void> {
  try {
    await fetch("/api/tetris", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    /* best-effort telemetry — a dropped game log is not worth surfacing */
  }
}

export async function fetchMe(userId: string): Promise<MeStats> {
  const timezoneOffsetMinutes = new Date().getTimezoneOffset();
  return jsonOrThrow<MeStats>(
    await fetch(
      `/api/me?userId=${encodeURIComponent(userId)}&timezoneOffsetMinutes=${timezoneOffsetMinutes}`,
      { cache: "no-store" },
    ),
  );
}

export async function sendHeartbeat(userId: string): Promise<number> {
  try {
    const res = await fetch("/api/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    return (await res.json()).online ?? 0;
  } catch {
    return 0;
  }
}

export interface ReactResponse {
  pin: Pin;
  /** False when the server rejected a duplicate, self, or wrong-phase reaction. */
  counted: boolean;
}

export async function reactPin(
  id: string,
  action: "good4u" | "sympathy" | "handshake" | "view",
): Promise<ReactResponse> {
  return jsonOrThrow<ReactResponse>(
    await fetch(`/api/pins/${id}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, userId: getUserId() }),
    }),
  );
}
