import { useEffect, useRef } from "react";
import { useAppearanceStore } from "../store/appearanceStore";
import {
  MANAGED_CSS_VARS,
  appearanceCssVars,
  sanitizeCustomCss,
  type AppearanceValues,
} from "../lib/appearance";

const CUSTOM_CSS_STYLE_ID = "liner-custom-css";
const BLUR_STYLE_ID = "liner-ui-blur";

function ensureStyleElement(id: string): HTMLStyleElement {
  const existing = document.getElementById(id);
  if (existing instanceof HTMLStyleElement) return existing;
  const style = document.createElement("style");
  style.id = id;
  document.head.appendChild(style);
  return style;
}

/**
 * Writes the Appearance-studio preferences to the document: CSS variables
 * on <html>, UI zoom on #root, the reduced-motion flag, the user's custom
 * CSS and the glass-blur override for backdrop-blur utilities.
 */
export function useAppearanceSync() {
  const colors = useAppearanceStore((state) => state.colors);
  const fontId = useAppearanceStore((state) => state.fontId);
  const customFont = useAppearanceStore((state) => state.customFont);
  const uiScale = useAppearanceStore((state) => state.uiScale);
  const radiusScale = useAppearanceStore((state) => state.radiusScale);
  const glassBlur = useAppearanceStore((state) => state.glassBlur);
  const motion = useAppearanceStore((state) => state.motion);
  const customCss = useAppearanceStore((state) => state.customCss);
  const introEnabled = useAppearanceStore((state) => state.introEnabled);
  const gamingMode = useAppearanceStore((state) => state.gamingMode);
  const sidebarWidth = useAppearanceStore((state) => state.sidebarWidth);
  const sidebarPosition = useAppearanceStore((state) => state.sidebarPosition);
  const playerBarPosition = useAppearanceStore(
    (state) => state.playerBarPosition,
  );
  const playerBarStyle = useAppearanceStore((state) => state.playerBarStyle);
  const windowControlsSide = useAppearanceStore(
    (state) => state.windowControlsSide,
  );
  const homeSectionOrder = useAppearanceStore(
    (state) => state.homeSectionOrder,
  );
  const homeHiddenSections = useAppearanceStore(
    (state) => state.homeHiddenSections,
  );
  const lyricsFontScale = useAppearanceStore((state) => state.lyricsFontScale);
  const lyricsInactiveOpacity = useAppearanceStore(
    (state) => state.lyricsInactiveOpacity,
  );
  const lyricsInactiveBlur = useAppearanceStore(
    (state) => state.lyricsInactiveBlur,
  );
  const lyricsFontId = useAppearanceStore((state) => state.lyricsFontId);
  const lyricsCustomFont = useAppearanceStore(
    (state) => state.lyricsCustomFont,
  );
  const lyricsWeight = useAppearanceStore((state) => state.lyricsWeight);
  const lyricsAlign = useAppearanceStore((state) => state.lyricsAlign);
  const lyricsGlow = useAppearanceStore((state) => state.lyricsGlow);
  const lyricsFogTop = useAppearanceStore((state) => state.lyricsFogTop);
  const lyricsFogBottom = useAppearanceStore((state) => state.lyricsFogBottom);
  const customBackground = useAppearanceStore(
    (state) => state.customBackground,
  );
  const customBackgroundBlur = useAppearanceStore(
    (state) => state.customBackgroundBlur,
  );
  const glyphEnabled = useAppearanceStore((state) => state.glyphEnabled);
  const linerOldUi = useAppearanceStore((state) => state.linerOldUi);
  const lastGamingSent = useRef<boolean | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const style = root.style;
    for (const name of MANAGED_CSS_VARS) style.removeProperty(name);
    const values: AppearanceValues = {
      colors,
      fontId,
      customFont,
      uiScale,
      radiusScale,
      glassBlur,
      motion,
      customCss,
      introEnabled,
      gamingMode,
      sidebarWidth,
      sidebarPosition,
      playerBarPosition,
      playerBarStyle,
      windowControlsSide,
      homeSectionOrder,
      homeHiddenSections,
      lyricsFontScale,
      lyricsInactiveOpacity,
      lyricsInactiveBlur,
      lyricsFontId,
      lyricsCustomFont,
      lyricsWeight,
      lyricsAlign,
      lyricsGlow,
      lyricsFogTop,
      lyricsFogBottom,
      customBackground,
      customBackgroundBlur,
      glyphEnabled,
      linerOldUi,
    };
    const vars = appearanceCssVars(values);
    for (const [name, value] of Object.entries(vars)) {
      style.setProperty(name, value);
    }

    const zoomTarget = document.getElementById("root");
    if (zoomTarget) {
      zoomTarget.style.setProperty(
        "zoom",
        uiScale !== 1 ? String(uiScale) : "",
      );
    }

    if (motion === "reduced") {
      root.dataset.uiMotion = "reduced";
    } else {
      delete root.dataset.uiMotion;
    }

    if (gamingMode) {
      root.dataset.gaming = "on";
    } else {
      delete root.dataset.gaming;
    }
    if (lastGamingSent.current !== gamingMode) {
      lastGamingSent.current = gamingMode;
      const electron = (
        window as unknown as {
          linerElectron?: {
            setGamingMode?: (enabled: boolean) => Promise<boolean>;
          };
        }
      ).linerElectron;
      void electron?.setGamingMode?.(gamingMode);
    }

    ensureStyleElement(CUSTOM_CSS_STYLE_ID).textContent =
      sanitizeCustomCss(customCss);

    const blurRule =
      glassBlur === 20
        ? ""
        : [
            ".backdrop-blur,.backdrop-blur-sm,.backdrop-blur-md,.backdrop-blur-lg,.backdrop-blur-xl,.backdrop-blur-2xl,.backdrop-blur-3xl{",
            `backdrop-filter:blur(${glassBlur}px) saturate(150%);`,
            `-webkit-backdrop-filter:blur(${glassBlur}px) saturate(150%);}`,
          ].join("");
    ensureStyleElement(BLUR_STYLE_ID).textContent = blurRule;
  }, [
    colors,
    fontId,
    customFont,
    uiScale,
    radiusScale,
    glassBlur,
    motion,
    customCss,
    introEnabled,
    gamingMode,
    sidebarWidth,
    sidebarPosition,
    playerBarPosition,
    playerBarStyle,
    windowControlsSide,
    homeSectionOrder,
    homeHiddenSections,
    lyricsFontScale,
    lyricsInactiveOpacity,
    lyricsInactiveBlur,
    lyricsFontId,
    lyricsCustomFont,
    lyricsWeight,
    lyricsAlign,
    lyricsGlow,
    lyricsFogTop,
    lyricsFogBottom,
    customBackground,
    customBackgroundBlur,
    glyphEnabled,
    linerOldUi,
  ]);
}
