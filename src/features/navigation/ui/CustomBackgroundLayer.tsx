import { useAppearanceStore } from "@/features/settings/store/appearanceStore";

/**
 * Full-window user-picked background image (Appearance studio). Mounted
 * at the shell root, behind the sidebar, header, main panel and player
 * bar, so it is the app background rather than the main panel's. The
 * page cover backdrop still renders on top of it. The blur slider maps
 * straight to a CSS filter, so 0px is the sharp image and larger values
 * frost it more.
 */
export function CustomBackgroundLayer() {
  const src = useAppearanceStore((state) => state.customBackground);
  const blur = useAppearanceStore((state) => state.customBackgroundBlur);
  const gamingMode = useAppearanceStore((state) => state.gamingMode);
  if (!src || gamingMode) return null;

  const scaled = blur > 0;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      <img
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover select-none"
        style={
          scaled
            ? {
                filter: `blur(${blur}px) saturate(1.15)`,
                transform: "scale(1.12)",
              }
            : undefined
        }
      />
      {/* keeps foreground text readable over a busy image */}
      <div className="absolute inset-0 bg-black/25 dark:bg-black/35" />
    </div>
  );
}

export default CustomBackgroundLayer;
