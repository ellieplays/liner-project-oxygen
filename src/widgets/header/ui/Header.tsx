import { forwardRef, memo } from "react";
import WindowControls from "@/features/navigation/ui/WindowControls";
import { useWindowState } from "@/features/navigation";
import { cn } from "@/shared/lib";
import { HistoryNavIsland } from "./HistoryNavIsland";
import { useAppearanceStore } from "@/features/settings/store/appearanceStore";

export interface HeaderProps {
  searchOpen?: boolean;
  onSearchToggle?: () => void;
  className?: string;
}

export const Header = forwardRef<HTMLElement, HeaderProps>(function Header(
  { className },
  ref,
) {
  const { usesNativeControls } = useWindowState();
  const controlsOnLeft =
    useAppearanceStore((state) => state.windowControlsSide) === "left";
  return (
    <header
      ref={ref}
      data-window-drag
      className={cn(
        "relative z-45 w-full shrink-0 select-none bg-transparent h-[28px] flex items-center justify-between",
        controlsOnLeft && "flex-row-reverse",
        className,
      )}
    >
      <HistoryNavIsland
        className={controlsOnLeft ? "mr-[8px] gap-[8px]" : "ml-[8px] gap-[8px]"}
      />

      <div
        className={cn(
          "flex items-center gap-[8px] shrink-0",
          controlsOnLeft ? "ml-[6px]" : "mr-[6px]",
        )}
      >
        {!usesNativeControls && (
          <div
            data-no-window-drag
            data-window-controls
            data-no-tooltip="true"
            className="flex items-center gap-[10px] shrink-0 select-none pointer-events-auto"
          >
            {/* on the canvas: theme colors, like the history arrows (white vanished on light) */}
            <WindowControls bare />
          </div>
        )}
      </div>
    </header>
  );
});

export default memo(Header);
