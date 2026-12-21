import { describe, expect, it } from "vitest";
import { fromGlyphTrack, toGlyphTrack } from "./mapping";
import type { Track as OxygenTrack } from "@/shared/types";

function oxygenTrack(overrides: Partial<OxygenTrack> = {}): OxygenTrack {
  return {
    id: "dQw4w9WgXcQ",
    title: "Never Gonna Give You Up",
    artists: "Rick Astley",
    coverUrl: "https://cdn.example.com/cover.jpg",
    durationMs: 213_000,
    playCount: 1,
    ...overrides,
  };
}

describe("toGlyphTrack", () => {
  it("maps a YouTube track", () => {
    const glyph = toGlyphTrack(oxygenTrack());
    expect(glyph.id).toBe("dQw4w9WgXcQ");
    expect(glyph.source).toBe("youtube");
    expect(glyph.title).toBe("Never Gonna Give You Up");
    expect(glyph.artist).toBe("Rick Astley");
    expect(glyph.duration_ms).toBe(213_000);
    expect(glyph.cover_url).toBe("https://cdn.example.com/cover.jpg");
  });

  it("detects SoundCloud ids", () => {
    const glyph = toGlyphTrack(oxygenTrack({ id: "sc:12345" }));
    expect(glyph.source).toBe("soundcloud");
  });

  it("omits empty optional fields", () => {
    const glyph = toGlyphTrack(
      oxygenTrack({ coverUrl: "", durationMs: 0, explicit: undefined }),
    );
    expect(glyph.cover_url).toBeUndefined();
    expect(glyph.duration_ms).toBeUndefined();
  });
});

describe("fromGlyphTrack", () => {
  it("round-trips a Glyph track back to an Oxygen track", () => {
    const glyph = toGlyphTrack(oxygenTrack());
    const back = fromGlyphTrack(glyph);
    expect(back).not.toBeNull();
    expect(back?.id).toBe("dQw4w9WgXcQ");
    expect(back?.title).toBe("Never Gonna Give You Up");
    expect(back?.artists).toBe("Rick Astley");
    expect(back?.durationMs).toBe(213_000);
    expect(back?.coverUrl).toContain("cover.jpg");
  });

  it("rejects tracks without an id", () => {
    expect(fromGlyphTrack(null)).toBeNull();
    expect(fromGlyphTrack(undefined)).toBeNull();
    expect(fromGlyphTrack({ title: "No id" })).toBeNull();
    expect(fromGlyphTrack({ id: "" })).toBeNull();
  });
});
