export type LineAlign = "start" | "end" | "center";

export interface LyricToken {
  text: string;
  startMs: number;
  durationMs: number;
  background: boolean;
  space: boolean;
}

export interface LyricLineModel {
  startMs: number;
  durationMs: number;
  endMs: number;
  nextStartMs: number;
  align: LineAlign;
  rtl: boolean;
  instrumental: boolean;
  tokens: LyricToken[];
  subtitle: string | null;
}

export interface LyricsModel {
  lines: LyricLineModel[];
  shiftMs: number;
  timed: boolean;
}

export interface PlacedToken {
  token: LyricToken;
  x: number;
  baseline: number;
  width: number;
}

export interface PlacedText {
  text: string;
  x: number;
  baseline: number;
}

export interface LineLayout {
  line: LyricLineModel;
  top: number;
  height: number;
  tokens: PlacedToken[];
  subtitle: PlacedText[];
}

export interface LyricsTypography {
  family: string;
  size: number;
  weight: number;
  lineHeight: number;
  paddingY: number;
  paddingX: number;
  /** Alpha of lines that are not lit yet (0.05-0.9). */
  inactiveAlpha: number;
  /** Blur in CSS px applied to unlit tokens (0 = sharp). */
  inactiveBlur: number;
  /** Multiplier on the long-word glow radius. */
  glowScale: number;
  /** Alignment override; null keeps each line's own alignment. */
  align: LineAlign | null;
}

/** User-facing lyrics style (Appearance studio), mapped into typography. */
export interface LyricsStyle {
  /** Font stack override; null uses the --font-montserrat-family default. */
  family: string | null;
  weight: number;
  fontScale: number;
  inactiveAlpha: number;
  inactiveBlur: number;
  glowScale: number;
  align: LineAlign | null;
}

export const DEFAULT_LYRICS_STYLE: LyricsStyle = {
  family: null,
  weight: 600,
  fontScale: 1,
  inactiveAlpha: 0.3,
  inactiveBlur: 0,
  glowScale: 1,
  align: null,
};
