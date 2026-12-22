// Pure track mapping between Oxygen tracks and Glyph wire tracks.
// Kept dependency-light (no player engine) so it is unit-testable.

import { toClientTrack } from "@/shared/api";
import type { Track as OxygenTrack } from "@/shared/types";

export type AnyRecord = Record<string, any>;

export function isSoundCloudId(id: string): boolean {
  return id.startsWith("sc:");
}

export function toGlyphTrack(t: OxygenTrack): AnyRecord {
  return {
    id: t.id,
    source: isSoundCloudId(t.id) ? "soundcloud" : "youtube",
    title: t.title,
    artist: t.artists || "",
    ...(t.album?.title ? { album: t.album.title } : {}),
    ...(t.durationMs > 0 ? { duration_ms: t.durationMs } : {}),
    ...(t.coverUrl ? { cover_url: t.coverUrl } : {}),
    ...(t.explicit !== undefined ? { explicit: t.explicit } : {}),
  };
}

export function fromGlyphTrack(
  t: AnyRecord | null | undefined,
): OxygenTrack | null {
  if (!t || typeof t.id !== "string" || !t.id) return null;
  if (Array.isArray(t.tracks)) return null;
  return toClientTrack({
    id: t.id,
    title: typeof t.title === "string" ? t.title : "",
    artists: [{ id: null, name: typeof t.artist === "string" ? t.artist : "" }],
    durationMs: typeof t.duration_ms === "number" ? t.duration_ms : null,
    ...(typeof t.album === "string" && t.album
      ? { album: { id: "", title: t.album } }
      : {}),
    ...(typeof t.cover_url === "string" && t.cover_url
      ? { cover: { url: t.cover_url, width: null, height: null } }
      : {}),
    ...(typeof t.explicit === "boolean" ? { explicit: t.explicit } : {}),
  } as never);
}

export function glyphTrackList(tracks: unknown): OxygenTrack[] {
  if (!Array.isArray(tracks)) return [];
  const out: OxygenTrack[] = [];
  for (const item of tracks) {
    const converted =
      typeof item === "string"
        ? fromGlyphTrack({ id: item })
        : fromGlyphTrack(item as AnyRecord);
    if (converted) out.push(converted);
  }
  return out;
}
