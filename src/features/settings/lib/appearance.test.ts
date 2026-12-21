import { describe, it, expect } from "vitest";
import {
  CUSTOM_BACKGROUND_MAX_LENGTH,
  DEFAULT_APPEARANCE_VALUES,
  GLYPH_THEME_ACCENT,
  appearanceCssVars,
  fontStackById,
  fontStackFor,
  normalizeAppearanceValues,
  normalizeCustomBackground,
  normalizeHexColor,
  sanitizeCustomCss,
} from "./appearance";

describe("normalizeHexColor", () => {
  it("accepts #rrggbb and lowercases it", () => {
    expect(normalizeHexColor("#FAFF6E")).toBe("#faff6e");
  });
  it("expands #rgb", () => {
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");
  });
  it("rejects junk", () => {
    expect(normalizeHexColor("red")).toBeNull();
    expect(normalizeHexColor("#12345")).toBeNull();
    expect(normalizeHexColor(42)).toBeNull();
    expect(normalizeHexColor("")).toBeNull();
  });
});

describe("sanitizeCustomCss", () => {
  it("strips style-element breakouts and @import", () => {
    const css = `@import url(evil.css); .x{color:red}</STYLE><script>alert(1)</script>`;
    const cleaned = sanitizeCustomCss(css);
    expect(cleaned.toLowerCase()).not.toContain("</style");
    expect(cleaned.toLowerCase()).not.toContain("@import");
    expect(cleaned).toContain(".x{color:red}");
  });
});

describe("fontStackFor", () => {
  it("returns null for the default font", () => {
    expect(fontStackFor("sf", "")).toBeNull();
  });
  it("maps bundled fonts", () => {
    expect(fontStackFor("inter", "")).toContain("Inter Variable");
    expect(fontStackFor("unknown-font", "")).toBeNull();
  });
  it("quotes and sanitizes a custom font", () => {
    expect(fontStackFor("custom", 'Segoe UI"; }')).toBe(
      '"Segoe UI", sans-serif',
    );
    expect(fontStackFor("custom", "  ")).toBeNull();
  });
});

describe("appearanceCssVars", () => {
  it("emits nothing for defaults", () => {
    expect(appearanceCssVars(DEFAULT_APPEARANCE_VALUES)).toEqual({});
  });
  it("maps colors, radius, blur and font", () => {
    const vars = appearanceCssVars({
      ...DEFAULT_APPEARANCE_VALUES,
      colors: {
        ...DEFAULT_APPEARANCE_VALUES.colors,
        bgCanvas: "#112233",
        textPrimary: "#AABBCC",
      },
      radiusScale: 1.5,
      glassBlur: 32,
      fontId: "mono",
    });
    expect(vars["--bg-canvas"]).toBe("#112233");
    expect(vars["--text-primary"]).toBe("#aabbcc");
    expect(vars["--radius-control"]).toBe("12px");
    expect(vars["--radius-panel"]).toBe("30px");
    expect(vars["--glass-blur"]).toBe("32px");
    expect(vars["--font-sf"]).toContain("Geist Mono");
    expect(vars["--bg-panel"]).toBeUndefined();
  });
});

describe("normalizeCustomBackground", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";
  it("keeps image data URLs", () => {
    expect(normalizeCustomBackground(png)).toBe(png);
    expect(normalizeCustomBackground("data:image/jpeg;base64,/9j/4AAQ")).toBe(
      "data:image/jpeg;base64,/9j/4AAQ",
    );
  });
  it("drops remote urls and non-strings", () => {
    expect(normalizeCustomBackground("https://example.com/bg.png")).toBe("");
    expect(normalizeCustomBackground(42)).toBe("");
    expect(normalizeCustomBackground(undefined)).toBe("");
  });
  it("drops oversized data", () => {
    const big = `data:image/png;base64,${"A".repeat(CUSTOM_BACKGROUND_MAX_LENGTH)}`;
    expect(normalizeCustomBackground(big)).toBe("");
  });
});

describe("normalizeAppearanceValues", () => {
  it("falls back to defaults for missing/invalid data", () => {
    expect(normalizeAppearanceValues(null)).toEqual(DEFAULT_APPEARANCE_VALUES);
    expect(
      normalizeAppearanceValues({ uiScale: "big", glassBlur: -5 }),
    ).toMatchObject({
      uiScale: 1,
      glassBlur: 0,
      fontId: "sf",
      motion: "full",
    });
  });
  it("clamps numbers and validates colors", () => {
    const values = normalizeAppearanceValues({
      colors: { bgCanvas: "#ABCDEF", textPrimary: "nope" },
      uiScale: 9,
      radiusScale: -1,
      glassBlur: 99,
      motion: "reduced",
    });
    expect(values.colors.bgCanvas).toBe("#abcdef");
    expect(values.colors.textPrimary).toBe("");
    expect(values.uiScale).toBe(1.3);
    expect(values.radiusScale).toBe(0);
    expect(values.glassBlur).toBe(40);
    expect(values.motion).toBe("reduced");
  });
  it("normalizes layout fields", () => {
    const values = normalizeAppearanceValues({
      sidebarWidth: 999,
      sidebarPosition: "right",
      playerBarPosition: "top",
      playerBarStyle: "floating",
      windowControlsSide: "left",
      homeSectionOrder: ["mostSaved", "bogus", "wave", "mostSaved"],
      homeHiddenSections: ["wave", "bogus", "wave"],
      lyricsFontScale: 2,
      lyricsInactiveOpacity: 0,
      lyricsInactiveBlur: 99,
    });
    expect(values.sidebarWidth).toBe(260);
    expect(values.sidebarPosition).toBe("right");
    expect(values.playerBarPosition).toBe("top");
    expect(values.playerBarStyle).toBe("floating");
    expect(values.windowControlsSide).toBe("left");
    expect(values.homeSectionOrder[0]).toBe("mostSaved");
    expect(values.homeSectionOrder[1]).toBe("wave");
    expect(values.homeSectionOrder).toHaveLength(7);
    expect(values.homeHiddenSections).toEqual(["wave"]);
    expect(values.lyricsFontScale).toBe(1.6);
    expect(values.lyricsInactiveOpacity).toBe(0.05);
    expect(values.lyricsInactiveBlur).toBe(4);
  });
  it("defaults the Glyph theme off and normalizes it", () => {
    expect(DEFAULT_APPEARANCE_VALUES.glyphEnabled).toBe(false);
    expect(normalizeAppearanceValues({}).glyphEnabled).toBe(false);
    expect(normalizeAppearanceValues({ glyphEnabled: true }).glyphEnabled).toBe(
      true,
    );
    expect(
      normalizeAppearanceValues({ glyphEnabled: "yes" }).glyphEnabled,
    ).toBe(false);
    expect(GLYPH_THEME_ACCENT).toBe("#ff5fd2");
  });
  it("normalizes the custom background fields", () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const values = normalizeAppearanceValues({
      customBackground: png,
      customBackgroundBlur: 140,
    });
    expect(values.customBackground).toBe(png);
    expect(values.customBackgroundBlur).toBe(100);
    expect(
      normalizeAppearanceValues({ customBackground: "https://x/bg.png" })
        .customBackground,
    ).toBe("");
  });
});

describe("fontStackById (lyrics font choice)", () => {
  it("returns stacks for bundled fonts including sf", () => {
    expect(fontStackById("sf")).toContain("SF Pro");
    expect(fontStackById("montserrat")).toContain("Montserrat");
    expect(fontStackById("playfair")).toContain("Playfair");
  });
  it("returns null for custom and unknown ids", () => {
    expect(fontStackById("custom")).toBeNull();
    expect(fontStackById("nope")).toBeNull();
  });
  it("lyrics defaults are Montserrat at weight 600, auto aligned", () => {
    expect(DEFAULT_APPEARANCE_VALUES.lyricsFontId).toBe("montserrat");
    expect(DEFAULT_APPEARANCE_VALUES.lyricsWeight).toBe(600);
    expect(DEFAULT_APPEARANCE_VALUES.lyricsAlign).toBe("auto");
    expect(DEFAULT_APPEARANCE_VALUES.lyricsGlow).toBe(1);
    expect(DEFAULT_APPEARANCE_VALUES.lyricsFogTop).toBe(22);
    expect(DEFAULT_APPEARANCE_VALUES.lyricsFogBottom).toBe(26);
  });
  it("normalizes lyrics fields with clamps", () => {
    const values = normalizeAppearanceValues({
      lyricsFontId: "playfair",
      lyricsWeight: 450,
      lyricsAlign: "center",
      lyricsGlow: 9,
      lyricsFogTop: -5,
      lyricsFogBottom: 99,
    });
    expect(values.lyricsFontId).toBe("playfair");
    expect(values.lyricsWeight).toBe(500);
    expect(values.lyricsAlign).toBe("center");
    expect(values.lyricsGlow).toBe(2);
    expect(values.lyricsFogTop).toBe(0);
    expect(values.lyricsFogBottom).toBe(40);
  });
});
