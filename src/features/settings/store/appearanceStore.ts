import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { debouncedStorage } from "@/shared/utils/storage";
import { useAccentStore } from "./accentStore";
import {
  DEFAULT_APPEARANCE_VALUES,
  GLYPH_THEME_ACCENT,
  clampNumber,
  normalizeAppearanceValues,
  normalizeCustomBackground,
  normalizeHexColor,
  sanitizeCustomCss,
  sanitizeFontName,
  type AppearanceColorKey,
  type AppearanceValues,
  type MotionMode,
  type PlayerBarPosition,
  type PlayerBarStyle,
  type SidebarPosition,
  type WindowControlsSide,
} from "../lib/appearance";

export type {
  AppearanceColorKey,
  AppearanceValues,
  MotionMode,
  PlayerBarPosition,
  PlayerBarStyle,
  SidebarPosition,
  WindowControlsSide,
} from "../lib/appearance";
export {
  APPEARANCE_PRESETS,
  COLOR_FIELDS,
  CUSTOM_BACKGROUND_MAX_LENGTH,
  FONT_OPTIONS,
  GLYPH_THEME_ACCENT,
  HOME_SECTION_IDS,
  type AppearancePreset,
  type HomeSectionId,
} from "../lib/appearance";

interface AppearanceState extends AppearanceValues {
  /** Id of the preset last applied, or null once anything is tweaked. */
  presetId: string | null;
  setColor: (key: AppearanceColorKey, value: string) => void;
  setFont: (fontId: string) => void;
  setCustomFont: (name: string) => void;
  setUiScale: (value: number) => void;
  setRadiusScale: (value: number) => void;
  setGlassBlur: (value: number) => void;
  setMotion: (motion: MotionMode) => void;
  setCustomCss: (css: string) => void;
  setIntroEnabled: (enabled: boolean) => void;
  setGamingMode: (enabled: boolean) => void;
  setSidebarWidth: (value: number) => void;
  setSidebarPosition: (position: SidebarPosition) => void;
  setPlayerBarPosition: (position: PlayerBarPosition) => void;
  setPlayerBarStyle: (style: PlayerBarStyle) => void;
  setWindowControlsSide: (side: WindowControlsSide) => void;
  setHomeSectionVisible: (id: string, visible: boolean) => void;
  moveHomeSection: (id: string, direction: "up" | "down") => void;
  setLyricsFontScale: (value: number) => void;
  setLyricsInactiveOpacity: (value: number) => void;
  setLyricsInactiveBlur: (value: number) => void;
  setLyricsFont: (fontId: string) => void;
  setLyricsCustomFont: (name: string) => void;
  setLyricsWeight: (value: number) => void;
  setLyricsAlign: (align: AppearanceValues["lyricsAlign"]) => void;
  setLyricsGlow: (value: number) => void;
  setLyricsFog: (top: number, bottom: number) => void;
  setCustomBackground: (dataUrl: string) => void;
  setCustomBackgroundBlur: (value: number) => void;
  setGlyphEnabled: (enabled: boolean) => void;
  setLinerOldUi: (enabled: boolean) => void;
  applyValues: (values: AppearanceValues, presetId: string | null) => void;
  resetAll: () => void;
}

/**
 * Accent from before the Glyph mode was switched on, so turning it off
 * restores it. Session-only: after a restart with the mode still on
 * there is nothing to restore to.
 */
let glyphSnapshotAccent: string | null = null;

const freshDefaults = (): AppearanceValues => ({
  ...DEFAULT_APPEARANCE_VALUES,
  colors: { ...DEFAULT_APPEARANCE_VALUES.colors },
  homeSectionOrder: [...DEFAULT_APPEARANCE_VALUES.homeSectionOrder],
  homeHiddenSections: [...DEFAULT_APPEARANCE_VALUES.homeHiddenSections],
});

export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      ...freshDefaults(),
      presetId: null,
      setColor: (key, value) =>
        set((state) => ({
          presetId: null,
          colors: { ...state.colors, [key]: normalizeHexColor(value) ?? "" },
        })),
      setFont: (fontId) => set({ presetId: null, fontId }),
      setCustomFont: (name) =>
        set({ presetId: null, customFont: sanitizeFontName(name) }),
      setUiScale: (value) =>
        set({
          presetId: null,
          uiScale: Math.round(clampNumber(value, 0.8, 1.3, 1) * 100) / 100,
        }),
      setRadiusScale: (value) =>
        set({
          presetId: null,
          radiusScale: Math.round(clampNumber(value, 0, 2, 1) * 100) / 100,
        }),
      setGlassBlur: (value) =>
        set({
          presetId: null,
          glassBlur: Math.round(clampNumber(value, 0, 40, 20)),
        }),
      setMotion: (motion) => set({ presetId: null, motion }),
      setCustomCss: (css) =>
        set({ presetId: null, customCss: sanitizeCustomCss(css) }),
      setIntroEnabled: (enabled) =>
        set({ presetId: null, introEnabled: enabled }),
      setGamingMode: (enabled) =>
        set({ presetId: null, gamingMode: enabled }),
      setSidebarWidth: (value) =>
        set({
          presetId: null,
          sidebarWidth: Math.round(clampNumber(value, 56, 260, 56)),
        }),
      setSidebarPosition: (sidebarPosition) =>
        set({ presetId: null, sidebarPosition }),
      setPlayerBarPosition: (playerBarPosition) =>
        set({ presetId: null, playerBarPosition }),
      setPlayerBarStyle: (playerBarStyle) =>
        set({ presetId: null, playerBarStyle }),
      setWindowControlsSide: (windowControlsSide) =>
        set({ presetId: null, windowControlsSide }),
      setHomeSectionVisible: (id, visible) =>
        set((state) => ({
          presetId: null,
          homeHiddenSections: visible
            ? state.homeHiddenSections.filter((hidden) => hidden !== id)
            : state.homeHiddenSections.includes(id)
              ? state.homeHiddenSections
              : [...state.homeHiddenSections, id],
        })),
      moveHomeSection: (id, direction) =>
        set((state) => {
          const order = [...state.homeSectionOrder];
          const index = order.indexOf(id);
          const target = direction === "up" ? index - 1 : index + 1;
          if (index < 0 || target < 0 || target >= order.length) return state;
          [order[index], order[target]] = [order[target], order[index]];
          return { presetId: null, homeSectionOrder: order };
        }),
      setLyricsFontScale: (value) =>
        set({
          presetId: null,
          lyricsFontScale:
            Math.round(clampNumber(value, 0.8, 1.6, 1) * 100) / 100,
        }),
      setLyricsInactiveOpacity: (value) =>
        set({
          presetId: null,
          lyricsInactiveOpacity:
            Math.round(clampNumber(value, 0.05, 0.9, 0.35) * 100) / 100,
        }),
      setLyricsInactiveBlur: (value) =>
        set({
          presetId: null,
          lyricsInactiveBlur:
            Math.round(clampNumber(value, 0, 4, 0.4) * 10) / 10,
        }),
      setLyricsFont: (fontId) => set({ presetId: null, lyricsFontId: fontId }),
      setLyricsCustomFont: (name) =>
        set({ presetId: null, lyricsCustomFont: sanitizeFontName(name) }),
      setLyricsWeight: (value) =>
        set({
          presetId: null,
          lyricsWeight:
            Math.round(clampNumber(value, 400, 900, 600) / 100) * 100,
        }),
      setLyricsAlign: (lyricsAlign) => set({ presetId: null, lyricsAlign }),
      setLyricsGlow: (value) =>
        set({
          presetId: null,
          lyricsGlow: Math.round(clampNumber(value, 0, 2, 1) * 100) / 100,
        }),
      setLyricsFog: (top, bottom) =>
        set({
          presetId: null,
          lyricsFogTop: Math.round(clampNumber(top, 0, 40, 22)),
          lyricsFogBottom: Math.round(clampNumber(bottom, 0, 40, 26)),
        }),
      setCustomBackground: (dataUrl) =>
        set({
          presetId: null,
          customBackground: normalizeCustomBackground(dataUrl),
        }),
      setCustomBackgroundBlur: (value) =>
        set({
          presetId: null,
          customBackgroundBlur: Math.round(clampNumber(value, 0, 100, 32)),
        }),
      setGlyphEnabled: (enabled) => {
        if (enabled) {
          // the real glyph-ui replaces the shell and themes itself;
          // only mirror its accent for the window chrome, remembering
          // the user's accent to put back on the way out
          glyphSnapshotAccent = useAccentStore.getState().accent;
          set({ glyphEnabled: true, linerOldUi: false });
          useAccentStore.getState().setAccent(GLYPH_THEME_ACCENT);
        } else {
          const accent = glyphSnapshotAccent;
          glyphSnapshotAccent = null;
          set({ glyphEnabled: false });
          if (accent) useAccentStore.getState().setAccent(accent);
        }
      },
      setLinerOldUi: (enabled) => {
        if (enabled) {
          // Old UI replaces the Glyph mode outright.
          const accent = glyphSnapshotAccent;
          glyphSnapshotAccent = null;
          set({ linerOldUi: true, glyphEnabled: false });
          if (accent) useAccentStore.getState().setAccent(accent);
        } else {
          set({ linerOldUi: false });
        }
      },
      applyValues: (values, presetId) =>
        set({ ...normalizeAppearanceValues(values), presetId }),
      resetAll: () => set({ ...freshDefaults(), presetId: "default" }),
    }),
    {
      name: "liner_appearance_v1",
      storage: createJSONStorage(() => debouncedStorage),
      partialize: (state) => ({
        presetId: state.presetId,
        colors: state.colors,
        fontId: state.fontId,
        customFont: state.customFont,
        uiScale: state.uiScale,
        radiusScale: state.radiusScale,
        glassBlur: state.glassBlur,
        motion: state.motion,
        customCss: state.customCss,
        introEnabled: state.introEnabled,
        gamingMode: state.gamingMode,
        sidebarWidth: state.sidebarWidth,
        sidebarPosition: state.sidebarPosition,
        playerBarPosition: state.playerBarPosition,
        playerBarStyle: state.playerBarStyle,
        windowControlsSide: state.windowControlsSide,
        homeSectionOrder: state.homeSectionOrder,
        homeHiddenSections: state.homeHiddenSections,
        lyricsFontScale: state.lyricsFontScale,
        lyricsInactiveOpacity: state.lyricsInactiveOpacity,
        lyricsInactiveBlur: state.lyricsInactiveBlur,
        lyricsFontId: state.lyricsFontId,
        lyricsCustomFont: state.lyricsCustomFont,
        lyricsWeight: state.lyricsWeight,
        lyricsAlign: state.lyricsAlign,
        lyricsGlow: state.lyricsGlow,
        lyricsFogTop: state.lyricsFogTop,
        lyricsFogBottom: state.lyricsFogBottom,
        customBackground: state.customBackground,
        customBackgroundBlur: state.customBackgroundBlur,
        glyphEnabled: state.glyphEnabled,
        linerOldUi: state.linerOldUi,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as { presetId?: unknown };
        return {
          ...current,
          ...normalizeAppearanceValues(persisted),
          presetId: typeof saved.presetId === "string" ? saved.presetId : null,
        };
      },
    },
  ),
);
