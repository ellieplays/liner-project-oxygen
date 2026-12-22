import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { debouncedStorage } from "@/shared/utils/storage";
import {
  clampNumber,
  normalizeHexColor,
  sanitizeCustomCss,
} from "@/features/settings/lib/appearance";

/**
 * Host copy of the Glyph customization studio state
 * (Glyph Settings, Appearance, Customize). The guest sends the whole
 * object with every set_config call; the host keeps only known fields,
 * clamped to the same ranges the guest uses, and hands it back in the
 * snapshot config on the next start.
 */
export type GlyphCustomizeState = Record<string, unknown>;

const CORNER_PARTS = [
  "covers",
  "buttons",
  "fields",
  "cards",
  "menus",
  "dialogs",
  "player",
] as const;

function cleanBgUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const s = value.trim();
  if (!s || s.length > 262144 || /["<>\s\\]/.test(s)) return undefined;
  return /^https?:\/\//i.test(s) || /^data:image\//i.test(s) ? s : undefined;
}

function numInRange(
  out: GlyphCustomizeState,
  key: string,
  value: unknown,
  min: number,
  max: number,
) {
  if (typeof value === "number" && Number.isFinite(value)) {
    out[key] = clampNumber(value, min, max, min);
  }
}

export function sanitizeGlyphCustomize(value: unknown): GlyphCustomizeState {
  if (!value || typeof value !== "object") return {};
  const c = value as Record<string, unknown>;
  const out: GlyphCustomizeState = {};
  const accent = normalizeHexColor(c.accent);
  if (accent) out.accent = accent;
  const bg = normalizeHexColor(c.bg);
  if (bg) out.bg = bg;
  if (c.ink === "light" || c.ink === "dark") out.ink = c.ink;
  numInRange(out, "panelAlpha", c.panelAlpha, 0.3, 1);
  if (typeof c.blur === "number" && Number.isFinite(c.blur)) {
    const blur = clampNumber(c.blur, 0, 24, 0);
    if (blur > 0) out.blur = Math.round(blur);
  }
  numInRange(out, "borderAlpha", c.borderAlpha, 0, 0.4);
  numInRange(out, "radius", c.radius, 0, 2);
  if (c.radii && typeof c.radii === "object") {
    const radii: Record<string, number> = {};
    for (const part of CORNER_PARTS) {
      const v = (c.radii as Record<string, unknown>)[part];
      if (typeof v === "number" && Number.isFinite(v)) {
        radii[part] = clampNumber(v, 0, 2.5, 1);
      }
    }
    if (Object.keys(radii).length) out.radii = radii;
  }
  numInRange(out, "spacing", c.spacing, 0.5, 1.8);
  if (typeof c.fontWeight === "number" && Number.isFinite(c.fontWeight)) {
    out.fontWeight =
      Math.round(clampNumber(c.fontWeight, 300, 700, 400) / 10) * 10;
  }
  if (typeof c.letterSpacing === "number" && Number.isFinite(c.letterSpacing)) {
    const ls = clampNumber(c.letterSpacing, -0.5, 2, 0);
    if (ls !== 0) out.letterSpacing = ls;
  }
  if (c.playerStyle === "floating" || c.playerStyle === "glass") {
    out.playerStyle = c.playerStyle;
  }
  if (typeof c.css === "string" && c.css.trim()) {
    out.css = sanitizeCustomCss(c.css).slice(0, 8000);
  }
  if (typeof c.preset === "string" && c.preset && c.preset.length <= 40) {
    out.preset = c.preset;
  }
  if (c.bgMode === "gradient" || c.bgMode === "image" || c.bgMode === "pattern") {
    out.bgMode = c.bgMode;
  }
  const bgFrom = normalizeHexColor(c.bgFrom);
  if (bgFrom) out.bgFrom = bgFrom;
  const bgTo = normalizeHexColor(c.bgTo);
  if (bgTo) out.bgTo = bgTo;
  if (typeof c.bgAngle === "number" && Number.isFinite(c.bgAngle)) {
    out.bgAngle = Math.round(clampNumber(c.bgAngle, 0, 360, 135));
  }
  const bgUrl = cleanBgUrl(c.bgUrl);
  if (bgUrl) out.bgUrl = bgUrl;
  if (c.bgFit === "cover" || c.bgFit === "contain" || c.bgFit === "tile") {
    out.bgFit = c.bgFit;
  }
  if (
    c.bgPattern === "dots" ||
    c.bgPattern === "grid" ||
    c.bgPattern === "lines" ||
    c.bgPattern === "checker"
  ) {
    out.bgPattern = c.bgPattern;
  }
  const bgPatternColor = normalizeHexColor(c.bgPatternColor);
  if (bgPatternColor) out.bgPatternColor = bgPatternColor;
  if (typeof c.bgPatternScale === "number" && Number.isFinite(c.bgPatternScale)) {
    out.bgPatternScale = Math.round(clampNumber(c.bgPatternScale, 12, 96, 28));
  }
  numInRange(out, "bgDim", c.bgDim, 0, 0.9);
  numInRange(out, "bgBlur", c.bgBlur, 0, 1);
  return out;
}

interface GlyphCustomizeStore {
  customize: GlyphCustomizeState;
  setCustomize: (value: unknown) => void;
  /** Glyph visuals flags the gaming mode toggle drives (host-persisted). */
  performanceMode: boolean;
  asciiEffects: boolean;
  startupAnimation: boolean;
  throttleUnfocused: boolean;
  setGlyphVisuals: (patch: Partial<
    Pick<
      GlyphCustomizeStore,
      "performanceMode" | "asciiEffects" | "startupAnimation" | "throttleUnfocused"
    >
  >) => void;
}

export const useGlyphCustomizeStore = create<GlyphCustomizeStore>()(
  persist(
    (set) => ({
      customize: {},
      setCustomize: (value) =>
        set({ customize: sanitizeGlyphCustomize(value) }),
      performanceMode: false,
      asciiEffects: true,
      startupAnimation: false,
      throttleUnfocused: true,
      setGlyphVisuals: (patch) => set(patch),
    }),
    {
      name: "liner_glyph_customize_v1",
      storage: createJSONStorage(() => debouncedStorage),
      partialize: (state) => ({
        customize: state.customize,
        performanceMode: state.performanceMode,
        asciiEffects: state.asciiEffects,
        startupAnimation: state.startupAnimation,
        throttleUnfocused: state.throttleUnfocused,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as {
          customize?: unknown;
          performanceMode?: unknown;
          asciiEffects?: unknown;
          startupAnimation?: unknown;
          throttleUnfocused?: unknown;
        };
        return {
          ...current,
          customize: sanitizeGlyphCustomize(saved.customize),
          performanceMode: saved.performanceMode === true,
          asciiEffects: saved.asciiEffects !== false,
          startupAnimation: saved.startupAnimation === true,
          throttleUnfocused: saved.throttleUnfocused !== false,
        };
      },
    },
  ),
);
