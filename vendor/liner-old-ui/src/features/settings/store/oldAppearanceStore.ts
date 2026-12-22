// Old-UI (v0.2.11) customization state, persisted in the guest's
// localStorage and applied live as CSS variables, zoom and data
// attributes on <html>. Kept separate from the host appearance store:
// these values style only this embedded build.
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type OldColorKey =
  | "bgCanvas"
  | "bgSurface"
  | "bgPrimary"
  | "bgElevated"
  | "bgPanel"
  | "textPrimary"
  | "textSecondary"
  | "textTertiary";

export const OLD_COLOR_FIELDS: Array<{
  key: OldColorKey;
  cssVar: string;
  label: string;
}> = [
  { key: "bgCanvas", cssVar: "--bg-canvas", label: "Canvas" },
  { key: "bgSurface", cssVar: "--bg-surface", label: "Surface" },
  { key: "bgPrimary", cssVar: "--bg-primary", label: "Primary" },
  { key: "bgElevated", cssVar: "--bg-elevated", label: "Elevated" },
  { key: "bgPanel", cssVar: "--bg-panel", label: "Panel" },
  { key: "textPrimary", cssVar: "--text-primary", label: "Text" },
  { key: "textSecondary", cssVar: "--text-secondary", label: "Secondary text" },
  { key: "textTertiary", cssVar: "--text-tertiary", label: "Tertiary text" },
];

export interface OldAppearanceValues {
  colors: Record<OldColorKey, string>;
  fontId: string;
  customFont: string;
  uiScale: number;
  radiusScale: number;
  glassBlur: number;
  motion: "full" | "reduced";
  customCss: string;
  introEnabled: boolean;
  gamingMode: boolean;
  sidebarWidth: number;
  sidebarPosition: "left" | "right";
  playerBarPosition: "bottom" | "top";
  playerBarStyle: "classic" | "floating";
  windowControlsSide: "right" | "left";
  lyricsFontScale: number;
  lyricsInactiveOpacity: number;
  lyricsInactiveBlur: number;
  lyricsGlow: number;
  customBackground: string;
  customBackgroundBlur: number;
}

export const DEFAULT_OLD_APPEARANCE: OldAppearanceValues = {
  colors: {
    bgCanvas: "",
    bgSurface: "",
    bgPrimary: "",
    bgElevated: "",
    bgPanel: "",
    textPrimary: "",
    textSecondary: "",
    textTertiary: "",
  },
  fontId: "inter",
  customFont: "",
  uiScale: 1,
  radiusScale: 1,
  glassBlur: 20,
  motion: "full",
  customCss: "",
  introEnabled: true,
  gamingMode: false,
  sidebarWidth: 56,
  sidebarPosition: "left",
  playerBarPosition: "bottom",
  playerBarStyle: "classic",
  windowControlsSide: "right",
  lyricsFontScale: 1,
  lyricsInactiveOpacity: 0.35,
  lyricsInactiveBlur: 0.4,
  lyricsGlow: 1,
  customBackground: "",
  customBackgroundBlur: 32,
};

const RADIUS_BASE: Array<readonly [string, number]> = [
  ["--radius-xs", 4],
  ["--radius-control", 8],
  ["--radius-lg", 10],
  ["--radius-item", 12],
  ["--radius-2xl", 14],
  ["--radius-3xl", 16],
  ["--radius-panel", 20],
];

const FONT_STACKS: Record<string, string> = {
  inter: '"Inter Variable", "Inter", sans-serif',
  montserrat: '"Montserrat", sans-serif',
  roboto: '"Roboto Flex", sans-serif',
  playfair: '"Playfair Variable", Georgia, serif',
  mono: '"Geist Mono", ui-monospace, monospace',
  sf: '"SF Pro", -apple-system, "Inter Variable", sans-serif',
};

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function hex(value: unknown): string {
  if (typeof value !== "string") return "";
  const t = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(t)) return t.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(t)) {
    const [, r, g, b] = t;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return "";
}

export function normalizeOldAppearance(input: unknown): OldAppearanceValues {
  const raw = (input ?? {}) as Partial<OldAppearanceValues> & Record<string, any>;
  const colors = { ...DEFAULT_OLD_APPEARANCE.colors };
  const rawColors = (raw.colors ?? {}) as Partial<Record<OldColorKey, unknown>>;
  for (const field of OLD_COLOR_FIELDS) {
    colors[field.key] = hex(rawColors[field.key]);
  }
  return {
    colors,
    fontId:
      typeof raw.fontId === "string" && raw.fontId in FONT_STACKS
        ? raw.fontId
        : "inter",
    customFont: typeof raw.customFont === "string" ? raw.customFont.replace(/[";{}<>]/g, "") : "",
    uiScale: Math.round(clamp(raw.uiScale, 0.8, 1.3, 1) * 100) / 100,
    radiusScale: Math.round(clamp(raw.radiusScale, 0, 2, 1) * 100) / 100,
    glassBlur: Math.round(clamp(raw.glassBlur, 0, 40, 20)),
    motion: raw.motion === "reduced" ? "reduced" : "full",
    customCss: typeof raw.customCss === "string" ? raw.customCss.slice(0, 20000) : "",
    introEnabled: raw.introEnabled !== false,
    gamingMode: raw.gamingMode === true,
    sidebarWidth: Math.round(clamp(raw.sidebarWidth, 56, 260, 56)),
    sidebarPosition: raw.sidebarPosition === "right" ? "right" : "left",
    playerBarPosition: raw.playerBarPosition === "top" ? "top" : "bottom",
    playerBarStyle: raw.playerBarStyle === "floating" ? "floating" : "classic",
    windowControlsSide: raw.windowControlsSide === "left" ? "left" : "right",
    lyricsFontScale: Math.round(clamp(raw.lyricsFontScale, 0.8, 1.6, 1) * 100) / 100,
    lyricsInactiveOpacity: Math.round(clamp(raw.lyricsInactiveOpacity, 0.05, 0.9, 0.35) * 100) / 100,
    lyricsInactiveBlur: Math.round(clamp(raw.lyricsInactiveBlur, 0, 4, 0.4) * 10) / 10,
    lyricsGlow: Math.round(clamp(raw.lyricsGlow, 0, 2, 1) * 100) / 100,
    customBackground:
      typeof raw.customBackground === "string" &&
      /^data:image\/(?:png|jpe?g|webp|avif);base64,/i.test(raw.customBackground) &&
      raw.customBackground.length <= 2_500_000
        ? raw.customBackground
        : "",
    customBackgroundBlur: Math.round(clamp(raw.customBackgroundBlur, 0, 100, 32)),
  };
}

export function oldDebugDefaults(): OldAppearanceValues {
  return normalizeOldAppearance({
    ...DEFAULT_OLD_APPEARANCE,
    fontId: "inter",
  });
}

interface OldAppearanceState extends OldAppearanceValues {
  setColor: (key: OldColorKey, value: string) => void;
  applyPatch: (patch: Partial<OldAppearanceValues>) => void;
  resetAll: () => void;
}

export const useOldAppearanceStore = create<OldAppearanceState>()(
  persist(
    (set) => ({
      ...oldDebugDefaults(),
      setColor: (key, value) =>
        set((s) => {
          const next = hex(value);
          if (s.colors[key] === next) return s;
          return { colors: { ...s.colors, [key]: next } };
        }),
      applyPatch: (patch) =>
        set((s) => {
          const next = normalizeOldAppearance({ ...s, ...patch });
          // Return the same state for no-op patches so subscribers do
          // not re-render (and loop) on unchanged values.
          const changed =
            JSON.stringify(next) !== JSON.stringify(s) ||
            Object.keys(next).some(
              (k) => (next as any)[k] !== (s as any)[k],
            );
          return changed ? next : s;
        }),
      resetAll: () => set({ ...oldDebugDefaults() }),
    }),
    {
      name: "liner_old_appearance_v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        colors: s.colors,
        fontId: s.fontId,
        customFont: s.customFont,
        uiScale: s.uiScale,
        radiusScale: s.radiusScale,
        glassBlur: s.glassBlur,
        motion: s.motion,
        customCss: s.customCss,
        introEnabled: s.introEnabled,
        gamingMode: s.gamingMode,
        sidebarWidth: s.sidebarWidth,
        sidebarPosition: s.sidebarPosition,
        playerBarPosition: s.playerBarPosition,
        playerBarStyle: s.playerBarStyle,
        windowControlsSide: s.windowControlsSide,
        lyricsFontScale: s.lyricsFontScale,
        lyricsInactiveOpacity: s.lyricsInactiveOpacity,
        lyricsInactiveBlur: s.lyricsInactiveBlur,
        lyricsGlow: s.lyricsGlow,
        customBackground: s.customBackground,
        customBackgroundBlur: s.customBackgroundBlur,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...normalizeOldAppearance(persisted),
      }),
    },
  ),
);

/** One-tap preset themes for the old UI panel. Values only touch the
 *  theme fields; layout choices (sidebar/player) are preserved. */
export interface OldPreset {
  id: string;
  name: string;
  values: Partial<OldAppearanceValues>;
}

const emptyOldColors: Record<OldColorKey, string> = {
  bgCanvas: "",
  bgSurface: "",
  bgPrimary: "",
  bgElevated: "",
  bgPanel: "",
  textPrimary: "",
  textSecondary: "",
  textTertiary: "",
};

export const OLD_PRESETS: readonly OldPreset[] = [
  {
    id: "default",
    name: "Default (v0.2.11)",
    values: { ...DEFAULT_OLD_APPEARANCE, colors: { ...emptyOldColors } },
  },
  {
    id: "midnight",
    name: "Midnight",
    values: {
      colors: {
        bgCanvas: "#050508",
        bgSurface: "#0b0b12",
        bgPrimary: "#0e0e16",
        bgElevated: "#151522",
        bgPanel: "#1b1b2c",
        textPrimary: "#f4f4fa",
        textSecondary: "#a8a8c0",
        textTertiary: "#6d6d88",
      },
      radiusScale: 1.1,
      glassBlur: 24,
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    values: {
      colors: {
        bgCanvas: "#160b08",
        bgSurface: "#221009",
        bgPrimary: "#2a140c",
        bgElevated: "#371c10",
        bgPanel: "#452416",
        textPrimary: "#fff1e6",
        textSecondary: "#e8bfa5",
        textTertiary: "#b98a6e",
      },
      fontId: "inter",
      radiusScale: 1.25,
      glassBlur: 20,
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    values: {
      colors: {
        bgCanvas: "#04141a",
        bgSurface: "#07222b",
        bgPrimary: "#0a2a35",
        bgElevated: "#0e3542",
        bgPanel: "#124252",
        textPrimary: "#e6f7ff",
        textSecondary: "#a8c8d8",
        textTertiary: "#6d8a99",
      },
      radiusScale: 1,
      glassBlur: 28,
    },
  },
  {
    id: "forest",
    name: "Forest",
    values: {
      colors: {
        bgCanvas: "#071209",
        bgSurface: "#0c1d10",
        bgPrimary: "#10261a",
        bgElevated: "#163324",
        bgPanel: "#1c402c",
        textPrimary: "#eefbf0",
        textSecondary: "#a9cbb2",
        textTertiary: "#74917e",
      },
      radiusScale: 0.9,
      glassBlur: 20,
    },
  },
  {
    id: "candy",
    name: "Candy",
    values: {
      colors: {
        bgCanvas: "#1c0a1e",
        bgSurface: "#2a0f30",
        bgPrimary: "#33123c",
        bgElevated: "#421a4c",
        bgPanel: "#53215e",
        textPrimary: "#ffeefc",
        textSecondary: "#d8a8e0",
        textTertiary: "#9d749f",
      },
      radiusScale: 1.6,
      glassBlur: 20,
    },
  },
  {
    id: "mono",
    name: "Mono",
    values: {
      colors: {
        bgCanvas: "#0a0a0a",
        bgSurface: "#111111",
        bgPrimary: "#141414",
        bgElevated: "#1c1c1c",
        bgPanel: "#242424",
        textPrimary: "#ffffff",
        textSecondary: "#b5b5b5",
        textTertiary: "#737373",
      },
      fontId: "mono",
      radiusScale: 0.5,
      glassBlur: 12,
    },
  },
  {
    id: "paper",
    name: "Paper",
    values: {
      colors: {
        bgCanvas: "#e8ddcb",
        bgSurface: "#efe4cd",
        bgPrimary: "#f7f0e1",
        bgElevated: "#e6d7b8",
        bgPanel: "#d9c8a8",
        textPrimary: "#1c1408",
        textSecondary: "#5c4a33",
        textTertiary: "#8a7358",
      },
      fontId: "playfair",
      radiusScale: 0.8,
      glassBlur: 8,
    },
  },
  {
    id: "glyph",
    name: "Glyph",
    values: {
      colors: {
        bgCanvas: "#030303",
        bgSurface: "#0a0a0a",
        bgPrimary: "#0d0d0d",
        bgElevated: "#141414",
        bgPanel: "#1f1f1f",
        textPrimary: "#f2f2f2",
        textSecondary: "#b8b8b8",
        textTertiary: "#8f8f8f",
      },
      fontId: "inter",
      radiusScale: 0.5,
      glassBlur: 20,
    },
  },
];

/** Apply the old-appearance values to <html> as CSS variables. */
export function applyOldAppearance(values: OldAppearanceValues): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const style = root.style;
  for (const field of OLD_COLOR_FIELDS) style.removeProperty(field.cssVar);
  for (const field of OLD_COLOR_FIELDS) {
    const v = values.colors[field.key];
    if (v) style.setProperty(field.cssVar, v);
  }
  if (values.radiusScale !== 1) {
    for (const [name, base] of RADIUS_BASE) {
      style.setProperty(name, `${Math.round(base * values.radiusScale * 100) / 100}px`);
    }
  } else {
    for (const [name] of RADIUS_BASE) style.removeProperty(name);
  }
  const stack =
    values.fontId === "custom"
      ? values.customFont.trim()
        ? `"${values.customFont.trim()}", sans-serif`
        : null
      : (FONT_STACKS[values.fontId] ?? null);
  if (stack) style.setProperty("--font-sf", stack);
  else style.removeProperty("--font-sf");
  style.setProperty(
    "--glass-blur",
    values.gamingMode ? "0px" : `${values.glassBlur}px`,
  );
  if (values.motion === "reduced" || values.gamingMode)
    root.dataset.uiMotion = "reduced";
  else delete root.dataset.uiMotion;
  if (values.gamingMode) root.dataset.gaming = "on";
  else delete root.dataset.gaming;
  root.dataset.oldSidebarWidth = String(values.sidebarWidth);
  root.dataset.oldSidebarPosition = values.sidebarPosition;
  root.dataset.oldPlayerBarPosition = values.playerBarPosition;
  root.dataset.oldPlayerBarStyle = values.playerBarStyle;
  root.dataset.oldWindowControlsSide = values.windowControlsSide;
}
