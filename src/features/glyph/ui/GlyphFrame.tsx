import { useEffect, useRef, useState } from "react";
import { attachGlyphBridge } from "../bridge";
import { useAppearanceStore } from "@/features/settings/store/appearanceStore";
import WindowControls from "@/features/navigation/ui/WindowControls";

/**
 * The real Glyph UI (vendored glyph-ui, built to public/glyph) running
 * full-window. The Oxygen host bridge serves its backend calls over
 * postMessage; see features/glyph/bridge.ts. Falls back to a short
 * notice when the build is missing (run the glyph build script).
 */
export function GlyphFrame() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const setGlyphEnabled = useAppearanceStore((s) => s.setGlyphEnabled);
  const [bootTimedOut, setBootTimedOut] = useState(false);

  useEffect(() => {
    const detach = attachGlyphBridge(
      () => frameRef.current?.contentWindow ?? null,
    );
    return detach;
  }, []);

  // Watchdog: if the guest never paints (#app stays empty), surface a
  // retry instead of a permanent blank/white box.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const doc = frameRef.current?.contentDocument;
        const root = doc?.getElementById("app");
        if (!root || root.childElementCount === 0) setBootTimedOut(true);
      } catch {
        /* cross-document races: leave the frame alone */
      }
    }, 8000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="absolute inset-0 bg-[#030303]" data-window-drag>
      <iframe
        ref={frameRef}
        title="Glyph"
        src="./glyph/index.html?host=oxygen"
        className="absolute inset-0 h-full w-full border-0 bg-[#030303]"
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      {/* Window controls (minimize / maximize / close) sit at
          bottom-right, clear of Glyph's own top bar. */}
      <div
        className="absolute right-[6px] bottom-[6px] z-[62]"
        data-no-window-drag
      >
        <WindowControls />
      </div>
      {/* The Oxygen settings toggle is unreachable while Glyph replaces
          the shell, so the way out lives here at bottom-left, clear of
          the window controls. Also bound to Escape in the bridge. */}
      <button
        type="button"
        aria-label="Exit Glyph UI"
        title="Exit Glyph UI (back to Oxygen)"
        onClick={() => setGlyphEnabled(false)}
        className="absolute bottom-3 left-3 z-50 inline-flex h-9 items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 text-[13px] text-white/80 backdrop-blur transition-colors hover:bg-black/80 hover:text-white"
      >
        <span aria-hidden="true" className="text-[16px] leading-none">
          ×
        </span>
        <span>Exit Glyph</span>
      </button>
      {bootTimedOut ? (
        <div className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-3 bg-[#030303]/90 px-6 text-center">
          <p className="m-0 text-[15px] font-[500] text-white">
            Glyph didn’t start.
          </p>
          <p className="m-0 max-w-[440px] text-[13px] leading-[19px] text-white/60">
            It may still be loading, or the guest failed to boot. Try
            reloading it, or exit back to Oxygen with the button above.
          </p>
          <button
            type="button"
            onClick={() => {
              setBootTimedOut(false);
              const frame = frameRef.current;
              if (frame) frame.src = "./glyph/index.html?host=oxygen";
            }}
            className="mt-1 inline-flex h-9 cursor-pointer items-center rounded-full border border-white/20 bg-white/10 px-4 text-[13px] font-[500] text-white transition-colors hover:bg-white/20"
          >
            Reload Glyph
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default GlyphFrame;
