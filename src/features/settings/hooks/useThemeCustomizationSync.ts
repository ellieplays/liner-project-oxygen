import { useEffect } from "react";
import { useEffectiveCoverGlow } from "../store/customizationStore";
import { useAccentSync } from "./useAccentSync";
import { useAppearanceSync } from "./useAppearanceSync";

export function useThemeCustomizationSync() {
  const coverGlow = useEffectiveCoverGlow();
  useAccentSync();
  useAppearanceSync();

  useEffect(() => {
    document.documentElement.dataset.coverGlow = coverGlow ? "on" : "off";
  }, [coverGlow]);
}
