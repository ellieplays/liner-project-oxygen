import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_APPEARANCE_VALUES,
  GLYPH_THEME_ACCENT,
} from "../lib/appearance";
import { useAppearanceStore } from "./appearanceStore";
import { useAccentStore } from "./accentStore";

const CUSTOM = {
  colors: {
    ...DEFAULT_APPEARANCE_VALUES.colors,
    bgCanvas: "#112233",
  },
  fontId: "montserrat",
  radiusScale: 0.8,
  glassBlur: 12,
  sidebarWidth: 120,
  customBackground: "data:image/png;base64,iVBORw0KGgo=",
  customBackgroundBlur: 48,
};

function resetAll() {
  useAppearanceStore.getState().resetAll();
  useAccentStore.getState().setAccent("#FF4545");
  useAppearanceStore.setState({
    ...CUSTOM,
    glyphEnabled: false,
    presetId: null,
  });
}

beforeEach(resetAll);
afterEach(resetAll);

describe("Glyph mode toggle", () => {
  it("runs the real Glyph UI and records the accent", () => {
    useAppearanceStore.getState().setGlyphEnabled(true);
    const state = useAppearanceStore.getState();
    expect(state.glyphEnabled).toBe(true);
    expect(useAccentStore.getState().accent).toBe(GLYPH_THEME_ACCENT);
    // the Oxygen look underneath is untouched; layout choices survive
    expect(state.colors.bgCanvas).toBe("#112233");
    expect(state.sidebarWidth).toBe(120);
    expect(state.customBackground).toBe(CUSTOM.customBackground);
    expect(state.customBackgroundBlur).toBe(48);
  });

  it("restores the previous accent when turned off", () => {
    useAppearanceStore.getState().setGlyphEnabled(true);
    useAppearanceStore.getState().setGlyphEnabled(false);
    const state = useAppearanceStore.getState();
    expect(state.glyphEnabled).toBe(false);
    expect(state.colors.bgCanvas).toBe("#112233");
    expect(state.fontId).toBe("montserrat");
    expect(state.radiusScale).toBe(0.8);
    expect(state.glassBlur).toBe(12);
    expect(useAccentStore.getState().accent).toBe("#FF4545");
  });
});
