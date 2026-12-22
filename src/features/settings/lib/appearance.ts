// Pure helpers and data for the Appearance studio: color fields, font
// choices, presets, validation and the CSS-variable mapping the sync
// hook writes to <html>. Kept free of store/DOM imports so it is easy
// to unit test.

export type AppearanceColorKey =
  | "bgCanvas"
  | "bgSurface"
  | "bgPrimary"
  | "bgElevated"
  | "bgPanel"
  | "textPrimary"
  | "textSecondary"
  | "textTertiary";

export type MotionMode = "full" | "reduced";

export type SidebarPosition = "left" | "right";
export type PlayerBarPosition = "bottom" | "top";
export type PlayerBarStyle = "classic" | "floating";
export type WindowControlsSide = "right" | "left";

/** Home feed sections, in their default order. */
export const HOME_SECTION_IDS = [
  "wave",
  "mixes",
  "albums",
  "listeningNow",
  "recent",
  "mostListened",
  "mostSaved",
] as const;

export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

export interface AppearanceValues {
  colors: Record<AppearanceColorKey, string>;
  fontId: string;
  customFont: string;
  /** 0.8 - 1.3, applied as CSS zoom on #root. */
  uiScale: number;
  /** 0 - 2 multiplier on the radius scale. */
  radiusScale: number;
  /** px, 0 - 40. */
  glassBlur: number;
  motion: MotionMode;
  customCss: string;
  /** Startup intro animation (src/app/IntroAnimation.tsx). */
  introEnabled: boolean;
  /** Gaming mode: animations, glass blur and glow effects off, intro skipped. */
  gamingMode: boolean;
  /** Sidebar rail width in px; labels appear at >= 120. */
  sidebarWidth: number;
  sidebarPosition: SidebarPosition;
  playerBarPosition: PlayerBarPosition;
  playerBarStyle: PlayerBarStyle;
  windowControlsSide: WindowControlsSide;
  homeSectionOrder: string[];
  homeHiddenSections: string[];
  /** Fullscreen (canvas) lyrics style. */
  lyricsFontScale: number;
  lyricsInactiveOpacity: number;
  lyricsInactiveBlur: number;
  /** FONT_OPTIONS id for lyrics; its own default is Montserrat. */
  lyricsFontId: string;
  lyricsCustomFont: string;
  lyricsWeight: number;
  lyricsAlign: "auto" | "start" | "center" | "end";
  /** Long-word glow radius multiplier, 0-2. */
  lyricsGlow: number;
  /** Edge fog depths, percent of the canvas height. */
  lyricsFogTop: number;
  lyricsFogBottom: number;
  /** User-picked PNG shown full-window behind the app, as a data URL. */
  customBackground: string;
  /** Blur radius in px for the custom background, 0-100. */
  customBackgroundBlur: number;
  /** The real Glyph UI (vendored glyph-ui) replaces the Oxygen shell. */
  glyphEnabled: boolean;
  /** The v0.2.11 ("old UI") look: Inter, monochrome primary buttons,
   *  default Tailwind radius steps. Mutually exclusive with glyph. */
  linerOldUi: boolean;
}

const emptyColors = (): Record<AppearanceColorKey, string> => ({
  bgCanvas: "",
  bgSurface: "",
  bgPrimary: "",
  bgElevated: "",
  bgPanel: "",
  textPrimary: "",
  textSecondary: "",
  textTertiary: "",
});

export const DEFAULT_APPEARANCE_VALUES: AppearanceValues = {
  colors: emptyColors(),
  fontId: "sf",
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
  homeSectionOrder: [...HOME_SECTION_IDS],
  homeHiddenSections: [],
  lyricsFontScale: 1,
  lyricsInactiveOpacity: 0.35,
  lyricsInactiveBlur: 0.4,
  lyricsFontId: "montserrat",
  lyricsCustomFont: "",
  lyricsWeight: 600,
  lyricsAlign: "auto",
  lyricsGlow: 1,
  lyricsFogTop: 22,
  lyricsFogBottom: 26,
  customBackground: "",
  customBackgroundBlur: 32,
  glyphEnabled: false,
  linerOldUi: false,
};

export interface ColorFieldMeta {
  key: AppearanceColorKey;
  cssVar: string;
  labelKey: string;
  /** Shown in the swatch while the field is unset (theme default). */
  fallbackDark: string;
  fallbackLight: string;
}

export const COLOR_FIELDS: readonly ColorFieldMeta[] = [
  {
    key: "bgCanvas",
    cssVar: "--bg-canvas",
    labelKey: "settings.studio.color_bg_canvas.title",
    fallbackDark: "#000000",
    fallbackLight: "#e4e4e7",
  },
  {
    key: "bgSurface",
    cssVar: "--bg-surface",
    labelKey: "settings.studio.color_bg_surface.title",
    fallbackDark: "#0a0a0a",
    fallbackLight: "#ffffff",
  },
  {
    key: "bgPrimary",
    cssVar: "--bg-primary",
    labelKey: "settings.studio.color_bg_primary.title",
    fallbackDark: "#0a0a0a",
    fallbackLight: "#f5f5f7",
  },
  {
    key: "bgElevated",
    cssVar: "--bg-elevated",
    labelKey: "settings.studio.color_bg_elevated.title",
    fallbackDark: "#141414",
    fallbackLight: "#e6e6eb",
  },
  {
    key: "bgPanel",
    cssVar: "--bg-panel",
    labelKey: "settings.studio.color_bg_panel.title",
    fallbackDark: "#1a1a1a",
    fallbackLight: "#dedee3",
  },
  {
    key: "textPrimary",
    cssVar: "--text-primary",
    labelKey: "settings.studio.color_text_primary.title",
    fallbackDark: "#ffffff",
    fallbackLight: "#18181b",
  },
  {
    key: "textSecondary",
    cssVar: "--text-secondary",
    labelKey: "settings.studio.color_text_secondary.title",
    fallbackDark: "#b3b3b3",
    fallbackLight: "#595959",
  },
  {
    key: "textTertiary",
    cssVar: "--text-tertiary",
    labelKey: "settings.studio.color_text_tertiary.title",
    fallbackDark: "#737373",
    fallbackLight: "#737373",
  },
];

export interface FontOption {
  id: string;
  label: string;
  stack: string;
}

export const FONT_OPTIONS: readonly FontOption[] = [
  {
    id: "sf",
    label: "SF Pro",
    stack:
      '"SF Pro", -apple-system, BlinkMacSystemFont, "Inter Variable", sans-serif',
  },
  {
    id: "inter",
    label: "Inter",
    stack: '"Inter Variable", "Inter", sans-serif',
  },
  { id: "montserrat", label: "Montserrat", stack: '"Montserrat", sans-serif' },
  { id: "roboto", label: "Roboto Flex", stack: '"Roboto Flex", sans-serif' },
  {
    id: "playfair",
    label: "Playfair",
    stack: '"Playfair Variable", Georgia, serif',
  },
  {
    id: "pixelify",
    label: "Pixelify Sans",
    stack: '"Pixelify Sans Variable", monospace',
  },
  {
    id: "comic",
    label: "Comic Neue",
    stack: '"Comic Neue", "Comic Sans MS", cursive',
  },
  {
    id: "brokenfax",
    label: "Rubik Broken Fax",
    stack: '"Rubik Broken Fax", sans-serif',
  },
  {
    id: "barcode",
    label: "Libre Barcode",
    stack: '"Libre Barcode 128 Text", monospace',
  },
  {
    id: "mono",
    label: "Monospace",
    stack: '"Geist Mono", ui-monospace, monospace',
  },
  { id: "custom", label: "Custom font…", stack: "" },
];

const FONT_STACK_BY_ID = new Map(
  FONT_OPTIONS.map((option) => [option.id, option.stack]),
);

export function sanitizeFontName(name: string): string {
  return name
    .replace(/[";{}<>]/g, "")
    .trim()
    .slice(0, 80);
}

/** Font stack to write to --font-sf, or null for the built-in default. */
export function fontStackFor(
  fontId: string,
  customFont: string,
): string | null {
  if (fontId === "custom") {
    const name = sanitizeFontName(customFont);
    return name ? `"${name}", sans-serif` : null;
  }
  if (fontId === "sf") return null;
  return FONT_STACK_BY_ID.get(fontId) ?? null;
}

const HEX3 = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/;
const HEX6 = /^#[0-9a-fA-F]{6}$/;

/** Accepts #rgb or #rrggbb; returns normalized lowercase #rrggbb or null. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (HEX6.test(trimmed)) return trimmed.toLowerCase();
  const short = HEX3.exec(trimmed);
  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  }
  return null;
}

export function isHexColor(value: unknown): boolean {
  return normalizeHexColor(value) !== null;
}

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/**
 * User CSS goes into a dedicated <style> element via textContent, so the
 * main risk is breaking out of the element or smuggling imports; strip
 * both. The app CSP already allows 'unsafe-inline' styles (vite.csp.ts).
 */
export function sanitizeCustomCss(css: string): string {
  return css
    .replace(/<\/style/gi, "")
    .replace(/@import[^;{]*;?/gi, "")
    .slice(0, 20000);
}

const RADIUS_BASE: ReadonlyArray<readonly [string, number]> = [
  ["--radius-xs", 4],
  ["--radius-control", 8],
  ["--radius-lg", 10],
  ["--radius-item", 12],
  ["--radius-2xl", 14],
  ["--radius-3xl", 16],
  ["--radius-panel", 20],
];

/** Every CSS variable the appearance sync owns (for cleanup). */
export const MANAGED_CSS_VARS: readonly string[] = [
  ...COLOR_FIELDS.map((field) => field.cssVar),
  ...RADIUS_BASE.map(([name]) => name),
  "--glass-blur",
  "--font-sf",
];

const formatPx = (value: number) => `${Math.round(value * 100) / 100}px`;

/** CSS variables to set on <html> for these values (defaults omitted). */
export function appearanceCssVars(
  values: AppearanceValues,
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const field of COLOR_FIELDS) {
    const color = normalizeHexColor(values.colors[field.key]);
    if (color) vars[field.cssVar] = color;
  }
  if (values.radiusScale !== 1) {
    for (const [name, base] of RADIUS_BASE) {
      vars[name] = formatPx(base * values.radiusScale);
    }
  }
  if (values.glassBlur !== 20) {
    vars["--glass-blur"] = `${values.glassBlur}px`;
  }
  const fontStack = fontStackFor(values.fontId, values.customFont);
  if (fontStack) vars["--font-sf"] = fontStack;
  return vars;
}

function normalizeHomeSectionOrder(value: unknown): string[] {
  const known = new Set<string>(HOME_SECTION_IDS);
  const seen = new Set<string>();
  const order: string[] = [];
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string" && known.has(entry) && !seen.has(entry)) {
        seen.add(entry);
        order.push(entry);
      }
    }
  }
  for (const id of HOME_SECTION_IDS) {
    if (!seen.has(id)) order.push(id);
  }
  return order;
}

function normalizeHomeHiddenSections(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const known = new Set<string>(HOME_SECTION_IDS);
  return [
    ...new Set(
      value.filter((e): e is string => typeof e === "string" && known.has(e)),
    ),
  ];
}

/**
 * Stack for a FONT_OPTIONS id (including "sf", whose stack fontStackFor
 * treats as the default). Used for the separate lyrics font choice.
 * Returns null for "custom" (use sanitizeFontName) and unknown ids.
 */
export function fontStackById(fontId: string): string | null {
  if (fontId === "custom") return null;
  return FONT_STACK_BY_ID.get(fontId) ?? null;
}

/** Validates/clamps arbitrary persisted data into safe appearance values. */
export function normalizeAppearanceValues(input: unknown): AppearanceValues {
  const raw = (input ?? {}) as Partial<Record<keyof AppearanceValues, unknown>>;
  const rawColors = (raw.colors ?? {}) as Partial<
    Record<AppearanceColorKey, unknown>
  >;
  const colors = emptyColors();
  for (const field of COLOR_FIELDS) {
    colors[field.key] = normalizeHexColor(rawColors[field.key]) ?? "";
  }
  return {
    colors,
    fontId:
      typeof raw.fontId === "string" && FONT_STACK_BY_ID.has(raw.fontId)
        ? raw.fontId
        : DEFAULT_APPEARANCE_VALUES.fontId,
    customFont:
      typeof raw.customFont === "string"
        ? sanitizeFontName(raw.customFont)
        : "",
    uiScale: Math.round(clampNumber(raw.uiScale, 0.8, 1.3, 1) * 100) / 100,
    radiusScale: Math.round(clampNumber(raw.radiusScale, 0, 2, 1) * 100) / 100,
    glassBlur: Math.round(clampNumber(raw.glassBlur, 0, 40, 20)),
    motion: raw.motion === "reduced" ? "reduced" : "full",
    customCss:
      typeof raw.customCss === "string" ? sanitizeCustomCss(raw.customCss) : "",
    introEnabled:
      typeof raw.introEnabled === "boolean"
        ? raw.introEnabled
        : DEFAULT_APPEARANCE_VALUES.introEnabled,
    gamingMode:
      typeof raw.gamingMode === "boolean"
        ? raw.gamingMode
        : DEFAULT_APPEARANCE_VALUES.gamingMode,
    sidebarWidth: Math.round(clampNumber(raw.sidebarWidth, 56, 260, 56)),
    sidebarPosition: raw.sidebarPosition === "right" ? "right" : "left",
    playerBarPosition: raw.playerBarPosition === "top" ? "top" : "bottom",
    playerBarStyle: raw.playerBarStyle === "floating" ? "floating" : "classic",
    windowControlsSide: raw.windowControlsSide === "left" ? "left" : "right",
    homeSectionOrder: normalizeHomeSectionOrder(raw.homeSectionOrder),
    homeHiddenSections: normalizeHomeHiddenSections(raw.homeHiddenSections),
    lyricsFontScale:
      Math.round(clampNumber(raw.lyricsFontScale, 0.8, 1.6, 1) * 100) / 100,
    lyricsInactiveOpacity:
      Math.round(
        clampNumber(raw.lyricsInactiveOpacity, 0.05, 0.9, 0.35) * 100,
      ) / 100,
    lyricsInactiveBlur:
      Math.round(clampNumber(raw.lyricsInactiveBlur, 0, 4, 0.4) * 10) / 10,
    lyricsFontId:
      typeof raw.lyricsFontId === "string" &&
      FONT_STACK_BY_ID.has(raw.lyricsFontId)
        ? raw.lyricsFontId
        : DEFAULT_APPEARANCE_VALUES.lyricsFontId,
    lyricsCustomFont:
      typeof raw.lyricsCustomFont === "string"
        ? sanitizeFontName(raw.lyricsCustomFont)
        : "",
    lyricsWeight:
      Math.round(clampNumber(raw.lyricsWeight, 400, 900, 600) / 100) * 100,
    lyricsAlign:
      raw.lyricsAlign === "start" ||
      raw.lyricsAlign === "center" ||
      raw.lyricsAlign === "end"
        ? raw.lyricsAlign
        : "auto",
    lyricsGlow: Math.round(clampNumber(raw.lyricsGlow, 0, 2, 1) * 100) / 100,
    lyricsFogTop: Math.round(clampNumber(raw.lyricsFogTop, 0, 40, 22)),
    lyricsFogBottom: Math.round(clampNumber(raw.lyricsFogBottom, 0, 40, 26)),
    customBackground: normalizeCustomBackground(raw.customBackground),
    customBackgroundBlur: Math.round(
      clampNumber(raw.customBackgroundBlur, 0, 100, 32),
    ),
    glyphEnabled: raw.glyphEnabled === true,
    linerOldUi: raw.linerOldUi === true && raw.glyphEnabled !== true,
  };
}

/**
 * Only image data URLs made from a picked file are kept: the persisted
 * value is capped so a huge PNG cannot blow the storage quota, and
 * anything else (remote URLs, corrupt rows) falls back to no background.
 */
export const CUSTOM_BACKGROUND_MAX_LENGTH = 2_500_000;

/**
 * Glyph's own accent (glyph-ui/src/app.css `--accent`). The real
 * glyph-ui drives its theme itself; this is only mirrored into
 * Oxygen's accent store so window chrome matches while it runs.
 */
export const GLYPH_THEME_ACCENT = "#ff5fd2";

export function normalizeCustomBackground(value: unknown): string {
  if (typeof value !== "string") return "";
  if (!/^data:image\/(?:png|jpe?g|webp|avif);base64,/i.test(value)) return "";
  if (value.length > CUSTOM_BACKGROUND_MAX_LENGTH) return "";
  return value;
}

export interface AppearancePreset {
  id: string;
  name: string;
  accent: string;
  values: AppearanceValues;
}

const withColors = (
  colors: Partial<Record<AppearanceColorKey, string>>,
): Record<AppearanceColorKey, string> => ({
  ...emptyColors(),
  ...colors,
});

export const APPEARANCE_PRESETS: readonly AppearancePreset[] = [
  {
    id: "default",
    name: "Default",
    accent: "#DCF4CA",
    values: { ...DEFAULT_APPEARANCE_VALUES, colors: emptyColors() },
  },
  {
    id: "midnight",
    name: "Midnight",
    accent: "#8D76FF",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#050508",
        bgSurface: "#0b0b12",
        bgPrimary: "#0e0e16",
        bgElevated: "#151522",
        bgPanel: "#1b1b2c",
        textPrimary: "#f4f4fa",
        textSecondary: "#a8a8c0",
        textTertiary: "#6d6d88",
      }),
      radiusScale: 1.1,
      glassBlur: 24,
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    accent: "#FF9E57",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#160b08",
        bgSurface: "#221009",
        bgPrimary: "#2a140c",
        bgElevated: "#371c10",
        bgPanel: "#452416",
        textPrimary: "#fff1e6",
        textSecondary: "#e8bfa5",
        textTertiary: "#b98a6e",
      }),
      fontId: "inter",
      radiusScale: 1.25,
      glassBlur: 20,
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    accent: "#38BDF8",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#04141a",
        bgSurface: "#07222b",
        bgPrimary: "#0a2a35",
        bgElevated: "#0e3542",
        bgPanel: "#124252",
        textPrimary: "#e6f7ff",
        textSecondary: "#9fd3e0",
        textTertiary: "#6fa3b3",
      }),
      fontId: "inter",
      radiusScale: 1,
      glassBlur: 28,
    },
  },
  {
    id: "forest",
    name: "Forest",
    accent: "#9FFF57",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#071209",
        bgSurface: "#0c1d10",
        bgPrimary: "#10261a",
        bgElevated: "#163324",
        bgPanel: "#1c402c",
        textPrimary: "#eefbf0",
        textSecondary: "#a9cdb2",
        textTertiary: "#71967e",
      }),
      radiusScale: 0.9,
      glassBlur: 20,
    },
  },
  {
    id: "candy",
    name: "Candy",
    accent: "#FBCAFF",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#1c0a1e",
        bgSurface: "#2a0f30",
        bgPrimary: "#33123c",
        bgElevated: "#421a4c",
        bgPanel: "#53215e",
        textPrimary: "#ffeefc",
        textSecondary: "#f3b8ec",
        textTertiary: "#cf8ccb",
      }),
      fontId: "comic",
      radiusScale: 1.6,
      glassBlur: 20,
    },
  },
  {
    id: "mono",
    name: "Mono",
    accent: "#FFFFFF",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#0a0a0a",
        bgSurface: "#111111",
        bgPrimary: "#141414",
        bgElevated: "#1c1c1c",
        bgPanel: "#242424",
        textPrimary: "#ffffff",
        textSecondary: "#bdbdbd",
        textTertiary: "#8a8a8a",
      }),
      fontId: "mono",
      radiusScale: 0.5,
      glassBlur: 12,
    },
  },
  {
    id: "paper",
    name: "Paper",
    accent: "#D97706",
    values: {
      ...DEFAULT_APPEARANCE_VALUES,
      colors: withColors({
        bgCanvas: "#e8ddcb",
        bgSurface: "#f7f0e1",
        bgPrimary: "#fbf6ea",
        bgElevated: "#efe4cd",
        bgPanel: "#e6d7b8",
        textPrimary: "#3b2d1c",
        textSecondary: "#7a6547",
        textTertiary: "#a68d64",
      }),
      fontId: "playfair",
      radiusScale: 0.8,
      glassBlur: 8,
    },
  },
];
