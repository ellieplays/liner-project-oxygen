import { useEffect, useMemo } from "react";
import {
  applyOldAppearance,
  useOldAppearanceStore,
} from "../store/oldAppearanceStore";

const STYLE_ID = "liner-old-custom-css";
const BG_ID = "liner-old-bg";

/** Live-applies the old-appearance store (guest-local) to this document. */
export function useOldAppearanceSync() {
  // Per-field selectors only. Subscribing to the whole store object (or a
  // fresh object literal) re-renders on identity churn and caused the
  // React #185 loop in the embedded guest.
  const colors = useOldAppearanceStore((s) => s.colors);
  const fontId = useOldAppearanceStore((s) => s.fontId);
  const customFont = useOldAppearanceStore((s) => s.customFont);
  const uiScale = useOldAppearanceStore((s) => s.uiScale);
  const radiusScale = useOldAppearanceStore((s) => s.radiusScale);
  const glassBlur = useOldAppearanceStore((s) => s.glassBlur);
  const motion = useOldAppearanceStore((s) => s.motion);
  const customCss = useOldAppearanceStore((s) => s.customCss);
  const introEnabled = useOldAppearanceStore((s) => s.introEnabled);
  const gamingMode = useOldAppearanceStore((s) => s.gamingMode);
  const sidebarWidth = useOldAppearanceStore((s) => s.sidebarWidth);
  const sidebarPosition = useOldAppearanceStore((s) => s.sidebarPosition);
  const playerBarPosition = useOldAppearanceStore((s) => s.playerBarPosition);
  const playerBarStyle = useOldAppearanceStore((s) => s.playerBarStyle);
  const windowControlsSide = useOldAppearanceStore(
    (s) => s.windowControlsSide,
  );
  const lyricsFontScale = useOldAppearanceStore((s) => s.lyricsFontScale);
  const lyricsInactiveOpacity = useOldAppearanceStore(
    (s) => s.lyricsInactiveOpacity,
  );
  const lyricsInactiveBlur = useOldAppearanceStore(
    (s) => s.lyricsInactiveBlur,
  );
  const lyricsGlow = useOldAppearanceStore((s) => s.lyricsGlow);
  const customBackground = useOldAppearanceStore((s) => s.customBackground);
  const customBackgroundBlur = useOldAppearanceStore(
    (s) => s.customBackgroundBlur,
  );
  // Memoize on the primitive/color fields so the effect only re-runs
  // when a customization value actually changes.
  const colorsKey = JSON.stringify(colors);
  const values = useMemo(
    () => ({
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
      lyricsFontScale,
      lyricsInactiveOpacity,
      lyricsInactiveBlur,
      lyricsGlow,
      customBackground,
      customBackgroundBlur,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      colorsKey,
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
      lyricsFontScale,
      lyricsInactiveOpacity,
      lyricsInactiveBlur,
      lyricsGlow,
      customBackground,
      customBackgroundBlur,
    ],
  );

  useEffect(() => {
    applyOldAppearance(values);

    const rootEl = document.getElementById("root");
    if (rootEl) {
      rootEl.style.setProperty(
        "zoom",
        values.uiScale !== 1 ? String(values.uiScale) : "",
      );
    }

    let styleEl = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = values.customCss
      .replace(/<\/style/gi, "")
      .replace(/@import[^;{]*;?/gi, "");

    let bgEl = document.getElementById(BG_ID) as HTMLDivElement | null;
    if (!bgEl) {
      bgEl = document.createElement("div");
      bgEl.id = BG_ID;
      bgEl.setAttribute("aria-hidden", "true");
      bgEl.style.cssText =
        "position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;";
      document.body.prepend(bgEl);
    }
    if (values.customBackground && !values.gamingMode) {
      const blur = values.customBackgroundBlur;
      bgEl.innerHTML = `<img src="${values.customBackground}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;${blur > 0 ? `filter:blur(${blur}px) saturate(1.15);transform:scale(1.12);` : ""}" /><div style="position:absolute;inset:0;background:rgba(0,0,0,0.25);"></div>`;
      bgEl.style.display = "";
    } else {
      bgEl.innerHTML = "";
      bgEl.style.display = "none";
    }
  }, [values]);
}
