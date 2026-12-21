import { useEffect, useRef, useState } from "react";
import { attachOldLinerBridge } from "../oldBridge";
import WindowControls from "@/features/navigation/ui/WindowControls";

/**
 * The actual v0.2.11 Liner frontend (vendored build in public/old),
 * running full-window. There is no old server: its API/player calls
 * are bridged to the current Oxygen engine and APIs over postMessage
 * (see features/glyph/oldBridge.ts). Exiting old UI is done from
 * Settings (Appearance) only, so there is no floating exit control.
 */
export function OldLinerFrame() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [bootTimedOut, setBootTimedOut] = useState(false);

  useEffect(() => {
    const detach = attachOldLinerBridge(
      () => frameRef.current?.contentWindow ?? null,
    );
    return detach;
  }, []);

  // Watchdog: if the guest never paints (empty #root after load), surface
  // a retry instead of a permanent black box. Also capture the guest's
  // own boot-failure text when the guest rendered its fallback message.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const doc = frameRef.current?.contentDocument;
        const root = doc?.getElementById("root");
        if (!root || root.childElementCount === 0) {
          setBootTimedOut(true);
        } else {
          const text = root.textContent?.trim() ?? "";
          if (text.includes("failed to start")) setBootTimedOut(true);
        }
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
        title="Liner (old UI)"
        src="./old/index.html?host=oxygen"
        className="absolute inset-0 h-full w-full border-0 bg-[#030303]"
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        // The guest is a separate document: its top-level boot must never
        // take the frame down. Surface failures instead of a white box.
        onLoad={() => {
          try {
            const doc = frameRef.current?.contentDocument;
            if (doc) doc.documentElement.style.background = "#030303";
          } catch {
            /* cross-document access is fine same-origin; ignore races */
          }
        }}
      />
      <div
        className="absolute right-[6px] bottom-[6px] z-[62]"
        data-no-window-drag
      >
        <WindowControls />
      </div>
      {bootTimedOut ? (
        <div className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-3 bg-[#030303]/90 px-6 text-center">
          <p className="m-0 text-[15px] font-[500] text-white">
            The old UI didn’t start.
          </p>
          <p className="m-0 max-w-[420px] text-[13px] leading-[19px] text-white/60">
            It may still be loading, or the guest failed to boot. Open
            DevTools → Console inside the old UI frame for the exact
            error, then try reloading, or turn old UI off in Settings →
            Appearance.
          </p>
          <button
            type="button"
            onClick={() => {
              setBootTimedOut(false);
              const frame = frameRef.current;
              if (frame) frame.src = "./old/index.html?host=oxygen";
            }}
            className="mt-1 inline-flex h-9 cursor-pointer items-center rounded-full border border-white/20 bg-white/10 px-4 text-[13px] font-[500] text-white transition-colors hover:bg-white/20"
          >
            Reload old UI
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default OldLinerFrame;
