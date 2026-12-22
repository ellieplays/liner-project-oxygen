import { describe, expect, it } from "vitest";
import { sanitizeGlyphCustomize } from "./customize-store";

describe("sanitizeGlyphCustomize", () => {
  it("keeps valid values and normalizes colours", () => {
    const out = sanitizeGlyphCustomize({
      accent: "#FF5FD2",
      bg: "#030303",
      radius: 1.4,
      spacing: 1.1,
      playerStyle: "floating",
      preset: "midnight",
    });
    expect(out.accent).toBe("#ff5fd2");
    expect(out.bg).toBe("#030303");
    expect(out.radius).toBe(1.4);
    expect(out.spacing).toBe(1.1);
    expect(out.playerStyle).toBe("floating");
    expect(out.preset).toBe("midnight");
  });

  it("clamps numbers to the studio ranges", () => {
    const out = sanitizeGlyphCustomize({
      panelAlpha: 5,
      blur: 99,
      borderAlpha: -1,
      radius: 9,
      spacing: 0.1,
      fontWeight: 1000,
      letterSpacing: 0,
      radii: { covers: 8, bogus: 1 },
    });
    expect(out.panelAlpha).toBe(1);
    expect(out.blur).toBe(24);
    expect(out.borderAlpha).toBe(0);
    expect(out.radius).toBe(2);
    expect(out.spacing).toBe(0.5);
    expect(out.fontWeight).toBe(700);
    expect(out.letterSpacing).toBeUndefined();
    expect(out.radii).toEqual({ covers: 2.5 });
  });

  it("drops unknown fields and bad values", () => {
    expect(sanitizeGlyphCustomize(null)).toEqual({});
    expect(sanitizeGlyphCustomize("nope")).toEqual({});
    const out = sanitizeGlyphCustomize({
      accent: "red",
      ink: "sepia",
      playerStyle: "huge",
      evil: true,
      css: 42,
    });
    expect(out).toEqual({});
  });

  it("keeps background builder values and drops bad picture addresses", () => {
    const out = sanitizeGlyphCustomize({
      bgMode: "gradient",
      bgFrom: "#FF0000",
      bgTo: "#0000FF",
      bgAngle: 400,
      bgUrl: "https://example.com/wallpaper.jpg",
      bgFit: "tile",
      bgPattern: "dots",
      bgPatternColor: "not-a-colour",
      bgPatternScale: 500,
      bgDim: 2,
      bgBlur: -1,
    });
    expect(out.bgMode).toBe("gradient");
    expect(out.bgFrom).toBe("#ff0000");
    expect(out.bgTo).toBe("#0000ff");
    expect(out.bgAngle).toBe(360);
    expect(out.bgUrl).toBe("https://example.com/wallpaper.jpg");
    expect(out.bgFit).toBe("tile");
    expect(out.bgPattern).toBe("dots");
    expect(out.bgPatternColor).toBeUndefined();
    expect(out.bgPatternScale).toBe(96);
    expect(out.bgDim).toBe(0.9);
    expect(out.bgBlur).toBe(0);

    const bad = sanitizeGlyphCustomize({
      bgMode: "image",
      bgUrl: 'https://example.com/a"b.jpg',
      bgFit: "huge",
    });
    expect(bad.bgMode).toBe("image");
    expect(bad.bgUrl).toBeUndefined();
    expect(bad.bgFit).toBeUndefined();
  });

  it("strips imports and closing style tags from own CSS", () => {
    const out = sanitizeGlyphCustomize({
      css: '@import url("https://example.com/x.css");\n.a{color:red}</style>',
    });
    expect(String(out.css)).not.toContain("@import");
    expect(String(out.css)).not.toContain("</style");
    expect(String(out.css)).toContain(".a{color:red}");
  });
});
