import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useAppearanceStore } from "./appearanceStore";
import { useAccentStore } from "./accentStore";

function resetAll() {
  useAppearanceStore.getState().resetAll();
  useAccentStore.getState().setAccent("#FF4545");
}

beforeEach(resetAll);
afterEach(resetAll);

describe("Liner old UI toggle", () => {
  it("turns on without touching the look underneath", () => {
    useAppearanceStore.setState({ radiusScale: 0.8, fontId: "montserrat" });
    useAppearanceStore.getState().setLinerOldUi(true);
    const state = useAppearanceStore.getState();
    expect(state.linerOldUi).toBe(true);
    expect(state.glyphEnabled).toBe(false);
    expect(state.radiusScale).toBe(0.8);
    expect(state.fontId).toBe("montserrat");
    expect(useAccentStore.getState().accent).toBe("#FF4545");
  });

  it("is mutually exclusive with Glyph mode", () => {
    useAppearanceStore.getState().setLinerOldUi(true);
    useAppearanceStore.getState().setGlyphEnabled(true);
    const state = useAppearanceStore.getState();
    expect(state.glyphEnabled).toBe(true);
    expect(state.linerOldUi).toBe(false);
  });

  it("turning Glyph back off restores the accent and stays on new UI", () => {
    useAppearanceStore.getState().setLinerOldUi(true);
    useAppearanceStore.getState().setGlyphEnabled(true);
    useAppearanceStore.getState().setGlyphEnabled(false);
    const state = useAppearanceStore.getState();
    expect(state.glyphEnabled).toBe(false);
    expect(state.linerOldUi).toBe(false);
    expect(useAccentStore.getState().accent).toBe("#FF4545");
  });
});
