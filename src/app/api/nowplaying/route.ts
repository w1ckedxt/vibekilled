import { NextResponse } from "next/server";

// Sally's "listening to" list — ONE source of truth (the CynicalSally render
// backend). We proxy it server-side because the source sends no CORS headers,
// and cache hard so a page full of visitors costs the backend ~nothing.
const SOURCE = "https://cynicalsally.com/api/v1/now-playing";

interface Track {
  name: string;
  artist: string;
  url: string;
}

// GET /api/nowplaying — { tracks: [{ name, artist, url }] }; failures degrade
// to an empty list (the widget simply doesn't render).
export async function GET() {
  try {
    const res = await fetch(SOURCE, { next: { revalidate: 300 } });
    const data = (await res.json()) as { tracks?: Array<Partial<Track>> };
    const tracks: Track[] = (Array.isArray(data?.tracks) ? data.tracks : [])
      .filter((t) => t?.name && t?.url)
      .map((t) => ({ name: String(t.name), artist: String(t.artist ?? ""), url: String(t.url) }));
    return NextResponse.json(
      { tracks },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
    );
  } catch {
    return NextResponse.json({ tracks: [] });
  }
}
