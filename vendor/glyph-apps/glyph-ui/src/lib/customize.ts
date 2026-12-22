// Built-in customization studio (Settings, Appearance, Customize): the
// user's own look, applied through the same skin pipeline as plugin looks
// (skin.ts) so corners, spacing and the style sheet work exactly like a
// look's. Everything lives in config.ui.customize; the Oxygen host keeps
// its own copy of the same object (see customize-store on the host side),
// and a localStorage mirror covers hosts that do not store config.
import type { GlyphCustomize } from "./api/types";
import { safeSkinCss, type PluginLook } from "./skin";
import type { CornerPart } from "./corners";

export const CUSTOMIZE_MIRROR_KEY = "glyph.customize.v1";

const HEX = /^#[0-9a-f]{6}$/i;
const CORNER_PARTS: CornerPart[] = ["covers", "buttons", "fields", "cards", "menus", "dialogs", "player"];
export const CUSTOMIZE_CSS_MAX = 8000;

function num(v: unknown, min: number, max: number): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;
}

function hex(v: unknown): string | undefined {
  return typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : undefined;
}

/** A picture address for the background builder: http, https or a data image, nothing with quotes or spaces. */
export function cleanBgUrl(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (!s || s.length > 262144 || /["<>\s\\]/.test(s)) return undefined;
  return /^https?:\/\//i.test(s) || /^data:image\//i.test(s) ? s : undefined;
}

/** Keeps only known fields, clamped to their ranges. Unknown input gives {}. */
export function sanitizeCustomize(input: unknown): GlyphCustomize {
  if (!input || typeof input !== "object") return {};
  const c = input as Record<string, unknown>;
  const out: GlyphCustomize = {};
  const accent = hex(c.accent);
  if (accent) out.accent = accent;
  const bg = hex(c.bg);
  if (bg) out.bg = bg;
  if (c.ink === "light" || c.ink === "dark") out.ink = c.ink;
  const panelAlpha = num(c.panelAlpha, 0.3, 1);
  if (panelAlpha !== undefined) out.panelAlpha = panelAlpha;
  const blur = num(c.blur, 0, 24);
  if (blur !== undefined && blur > 0) out.blur = blur;
  const borderAlpha = num(c.borderAlpha, 0, 0.4);
  if (borderAlpha !== undefined) out.borderAlpha = borderAlpha;
  const radius = num(c.radius, 0, 2);
  if (radius !== undefined) out.radius = radius;
  if (c.radii && typeof c.radii === "object") {
    const radii: Record<string, number> = {};
    for (const p of CORNER_PARTS) {
      const v = num((c.radii as Record<string, unknown>)[p], 0, 2.5);
      if (v !== undefined) radii[p] = v;
    }
    if (Object.keys(radii).length) out.radii = radii;
  }
  const spacing = num(c.spacing, 0.5, 1.8);
  if (spacing !== undefined) out.spacing = spacing;
  const fontWeight = num(c.fontWeight, 300, 700);
  if (fontWeight !== undefined) out.fontWeight = Math.round(fontWeight / 10) * 10;
  const letterSpacing = num(c.letterSpacing, -0.5, 2);
  if (letterSpacing !== undefined && letterSpacing !== 0) out.letterSpacing = letterSpacing;
  if (c.playerStyle === "floating" || c.playerStyle === "glass") out.playerStyle = c.playerStyle;
  if (typeof c.css === "string" && c.css.trim() && c.css.length <= CUSTOMIZE_CSS_MAX && safeSkinCss(c.css)) out.css = c.css;
  if (typeof c.preset === "string" && c.preset && c.preset.length <= 40) out.preset = c.preset;
  if (c.bgMode === "gradient" || c.bgMode === "image" || c.bgMode === "pattern") out.bgMode = c.bgMode;
  const bgFrom = hex(c.bgFrom);
  if (bgFrom) out.bgFrom = bgFrom;
  const bgTo = hex(c.bgTo);
  if (bgTo) out.bgTo = bgTo;
  const bgAngle = num(c.bgAngle, 0, 360);
  if (bgAngle !== undefined) out.bgAngle = Math.round(bgAngle);
  const bgUrl = cleanBgUrl(c.bgUrl);
  if (bgUrl) out.bgUrl = bgUrl;
  if (c.bgFit === "cover" || c.bgFit === "contain" || c.bgFit === "tile") out.bgFit = c.bgFit;
  if (c.bgPattern === "dots" || c.bgPattern === "grid" || c.bgPattern === "lines" || c.bgPattern === "checker") out.bgPattern = c.bgPattern;
  const bgPatternColor = hex(c.bgPatternColor);
  if (bgPatternColor) out.bgPatternColor = bgPatternColor;
  const bgPatternScale = num(c.bgPatternScale, 12, 96);
  if (bgPatternScale !== undefined) out.bgPatternScale = Math.round(bgPatternScale);
  const bgDim = num(c.bgDim, 0, 0.9);
  if (bgDim !== undefined) out.bgDim = bgDim;
  const bgBlur = num(c.bgBlur, 0, 1);
  if (bgBlur !== undefined) out.bgBlur = bgBlur;
  return out;
}

export function isCustomizeEmpty(c: GlyphCustomize | undefined): boolean {
  return !c || Object.keys(c).length === 0;
}

export function loadCustomizeMirror(): GlyphCustomize | undefined {
  try {
    const raw = localStorage.getItem(CUSTOMIZE_MIRROR_KEY);
    if (!raw) return undefined;
    const clean = sanitizeCustomize(JSON.parse(raw) as unknown);
    return isCustomizeEmpty(clean) ? undefined : clean;
  } catch {
    return undefined;
  }
}

export function saveCustomizeMirror(c: GlyphCustomize): void {
  try {
    localStorage.setItem(CUSTOMIZE_MIRROR_KEY, JSON.stringify(sanitizeCustomize(c)));
  } catch {
    /* storage unavailable */
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The studio's own style sheet: surfaces, ink tone, blur, type and the
 *  player bar style. Only set values emit rules, so {} emits nothing. */
function buildCss(c: GlyphCustomize): string {
  const rules: string[] = [];
  if (c.ink === "dark") {
    rules.push(`:root{--ink:13,13,13;--ink-inv:245,245,245;--text:rgba(13,13,13,1);--dim:rgba(13,13,13,.78);--faint:rgba(13,13,13,.64);--ghost:rgba(13,13,13,.28);--hover:rgba(0,0,0,.07);--active:rgba(0,0,0,.12);--border:rgba(0,0,0,.14);--border-strong:rgba(0,0,0,.2);--border-faint:rgba(0,0,0,.09)}`);
  } else if (c.ink === "light") {
    rules.push(`:root{--ink:242,242,242;--ink-inv:13,13,13;--text:rgba(242,242,242,1);--dim:rgba(242,242,242,.72);--faint:rgba(242,242,242,.56);--ghost:rgba(242,242,242,.22);--hover:rgba(255,255,255,.06);--active:rgba(255,255,255,.1);--border:rgba(255,255,255,.12);--border-strong:rgba(255,255,255,.15);--border-faint:rgba(255,255,255,.1)}`);
  }
  if (c.panelAlpha !== undefined) {
    const a = clamp01(c.panelAlpha);
    rules.push(`:root{--panel:rgba(0,0,0,${r2(a)});--panel-strong:rgba(0,0,0,${r2(clamp01(a + 0.07))});--panel-light:rgba(0,0,0,${r2(Math.max(0.2, a - 0.08))});--card:rgba(20,20,20,${r2(clamp01(a + 0.07))});--card-hover:rgba(31,31,31,${r2(clamp01(a + 0.14))})}`);
  }
  if (c.borderAlpha !== undefined) {
    const ch = c.ink === "dark" ? "0,0,0" : "255,255,255";
    const b = clamp01(c.borderAlpha);
    rules.push(`:root{--border:rgba(${ch},${r2(b)});--border-strong:rgba(${ch},${r2(clamp01(b + 0.03))});--border-faint:rgba(${ch},${r2(clamp01(b - 0.02))})}`);
  }
  if (c.blur !== undefined && c.blur > 0) {
    const b = Math.round(c.blur);
    rules.push(`[data-part="sidebar"],[data-part="player-bar"],[data-part="dialog"],[data-part="menu"],[data-part="side-panel"]{backdrop-filter:blur(${b}px) saturate(1.25);-webkit-backdrop-filter:blur(${b}px) saturate(1.25)}`);
  }
  if (c.fontWeight !== undefined) rules.push(`html:root{--fw-body:${Math.round(c.fontWeight)}}`);
  if (c.letterSpacing !== undefined && c.letterSpacing !== 0) rules.push(`body{letter-spacing:${r2(c.letterSpacing)}px}`);
  if (c.playerStyle === "floating" || c.playerStyle === "glass") {
    rules.push(`[data-part="player-bar"]{width:calc(100% - 24px);margin:0 12px 12px;border-radius:calc(var(--radius, 10px) + 6px)}`);
    rules.push(`[data-part="player-bar"].above{margin:12px 12px 0}`);
  }
  if (c.playerStyle === "glass") {
    rules.push(`[data-part="player-bar"]{background:rgba(12,12,14,.55);border:1px solid var(--border);backdrop-filter:blur(18px) saturate(1.3);-webkit-backdrop-filter:blur(18px) saturate(1.3)}`);
  }
  return rules.join("\n");
}

/** The studio's look for the skin pipeline, or null when nothing is set.
 *  It goes first in the looks list: its corners and spacing win over
 *  plugin looks, its sheet still comes before theirs. */
export function builtInLook(c: GlyphCustomize | undefined): PluginLook | null {
  const clean = sanitizeCustomize(c);
  if (isCustomizeEmpty(clean)) return null;
  const css = [buildCss(clean), clean.css ?? ""].filter((s) => s.trim()).join("\n");
  return {
    plugin: "builtin-customize",
    font: "",
    radius: clean.radius ?? null,
    radii: clean.radii,
    spacing: clean.spacing ?? null,
    css,
  };
}

export interface BgBuilderStyle {
  image: string;
  size: string;
  repeat: string;
  position: string;
}

/** The background builder's layer (Background.svelte and the studio
 *  preview), or null when no builder background is set. */
export function bgBuilderStyle(c: GlyphCustomize | undefined, baseHex: string, accentHex: string): BgBuilderStyle | null {
  const clean = sanitizeCustomize(c);
  if (clean.bgMode === "gradient") {
    const from = clean.bgFrom ?? accentHex;
    const to = clean.bgTo ?? baseHex;
    const angle = Math.round(clean.bgAngle ?? 135);
    return { image: `linear-gradient(${angle}deg, ${from}, ${to})`, size: "100% 100%", repeat: "no-repeat", position: "center" };
  }
  if (clean.bgMode === "image") {
    if (!clean.bgUrl) return null;
    const fit = clean.bgFit ?? "cover";
    return {
      image: `url("${clean.bgUrl}")`,
      size: fit === "contain" ? "contain" : fit === "tile" ? "auto" : "cover",
      repeat: fit === "tile" ? "repeat" : "no-repeat",
      position: "center",
    };
  }
  if (clean.bgMode === "pattern") {
    const col = clean.bgPatternColor ?? accentHex;
    const s = Math.round(clean.bgPatternScale ?? 28);
    const base = `linear-gradient(${baseHex}, ${baseHex})`;
    const kind = clean.bgPattern ?? "dots";
    if (kind === "grid") {
      return {
        image: `linear-gradient(${col} 1.5px, transparent 1.5px), linear-gradient(90deg, ${col} 1.5px, transparent 1.5px), ${base}`,
        size: `${s}px ${s}px, ${s}px ${s}px, 100% 100%`,
        repeat: "repeat, repeat, no-repeat",
        position: "0 0, 0 0, center",
      };
    }
    if (kind === "lines") {
      return {
        image: `repeating-linear-gradient(45deg, ${col} 0 2px, transparent 2px ${s}px), ${base}`,
        size: "100% 100%, 100% 100%",
        repeat: "repeat, no-repeat",
        position: "center",
      };
    }
    if (kind === "checker") {
      return {
        image: `conic-gradient(${col} 25%, ${baseHex} 0 50%, ${col} 0 75%, ${baseHex} 0)`,
        size: `${s}px ${s}px`,
        repeat: "repeat",
        position: "center",
      };
    }
    return {
      image: `radial-gradient(circle, ${col} 1.6px, transparent 1.7px), ${base}`,
      size: `${s}px ${s}px, 100% 100%`,
      repeat: "repeat, no-repeat",
      position: "0 0, center",
    };
  }
  return null;
}

export interface CustomizePreset {
  id: string;
  nameKey: string;
  values: GlyphCustomize;
}

/** Built-in starting looks. Applying one replaces the studio values
 *  (the user's own CSS stays). */
export const CUSTOMIZE_PRESETS: CustomizePreset[] = [
  { id: "default", nameKey: "sp.customize.preset.default", values: {} },
  { id: "midnight", nameKey: "sp.customize.preset.midnight", values: { accent: "#7c5cff", bg: "#04060f", radius: 1.3, spacing: 1.05, panelAlpha: 0.82, blur: 10, ink: "light", preset: "midnight" } },
  { id: "neon", nameKey: "sp.customize.preset.neon", values: { accent: "#b6ff3c", bg: "#0a0f05", radius: 2, spacing: 0.9, panelAlpha: 0.85, blur: 6, playerStyle: "floating", preset: "neon" } },
  { id: "ember", nameKey: "sp.customize.preset.ember", values: { accent: "#ff8a3d", bg: "#0d0603", radius: 1.2, spacing: 1.05, panelAlpha: 0.85, blur: 8, preset: "ember" } },
  { id: "ocean", nameKey: "sp.customize.preset.ocean", values: { accent: "#38bdf8", bg: "#020a14", radius: 1.5, spacing: 1.1, panelAlpha: 0.55, blur: 18, borderAlpha: 0.22, playerStyle: "glass", preset: "ocean" } },
  { id: "paper", nameKey: "sp.customize.preset.paper", values: { accent: "#d6336c", bg: "#f4f1ea", radius: 1.1, spacing: 1.05, panelAlpha: 0.9, blur: 0, ink: "dark", fontWeight: 400, preset: "paper" } },
  { id: "mono", nameKey: "sp.customize.preset.mono", values: { accent: "#e8e8e8", bg: "#050505", radius: 0, spacing: 1, ink: "light", fontWeight: 400, preset: "mono" } },
];
