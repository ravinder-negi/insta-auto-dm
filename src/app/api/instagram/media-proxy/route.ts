import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_HOST_SUFFIXES = [".fbcdn.net", ".cdninstagram.com"];

function isAllowedMediaUrl(raw: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return null;
  }
  return parsed;
}

/**
 * Same-origin streaming proxy for Instagram CDN video URLs.
 * Meta's CDN returns `Cross-Origin-Resource-Policy: same-origin` on redirects
 * when browser `Referer`/`Origin` headers are present, which blocks `<video>`.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const rawUrl = request.nextUrl.searchParams.get("url");
  const target = rawUrl ? isAllowedMediaUrl(rawUrl) : null;
  if (!target) {
    return NextResponse.json({ error: "Invalid media URL" }, { status: 400 });
  }

  const upstreamHeaders = new Headers();
  const range = request.headers.get("range");
  if (range) upstreamHeaders.set("range", range);

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      headers: upstreamHeaders,
      redirect: "follow",
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch media" }, { status: 502 });
  }

  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json(
      { error: "Media unavailable" },
      { status: upstream.status === 404 || upstream.status === 410 ? upstream.status : 502 }
    );
  }

  const responseHeaders = new Headers();
  for (const header of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    const value = upstream.headers.get(header);
    if (value) responseHeaders.set(header, value);
  }
  responseHeaders.set("cache-control", "private, max-age=300");

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
