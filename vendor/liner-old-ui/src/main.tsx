import React from "react";
import ReactDOM from "react-dom/client";
import { initGlobalErrorHandlers } from "@/shared/utils/globalErrorHandlers";
import { hydrateScreenCache } from "@/shared/cache/screenCache";
import { applyStoredTheme } from "@/shared/utils/storedTheme";
import { installOxygenHostShim } from "@/shared/api/oxygenHost";

initGlobalErrorHandlers();
// Embedded in current Oxygen: never let host-shim setup take the guest
// down. A throw here previously stranded the frame on a blank page.
try {
  installOxygenHostShim();
} catch (err) {
  console.error("[old-ui] oxygen host shim failed to install:", err);
}

const isOverlay = window.location.hash.startsWith("#/overlay");

if (!isOverlay) applyStoredTheme();

async function loadRoot(): Promise<React.ReactElement> {
  if (isOverlay) {
    const { default: OverlayApp } = await import("./app/OverlayApp");
    return <OverlayApp />;
  }
  const [{ default: App }, { default: RootErrorBoundary }] = await Promise.all(
    [import("./app/App"), import("@/shared/ui/RootErrorBoundary")],
  );
  // Render first, init services after: a slow/blocking service init must
  // never strand the embedded guest on a blank page. Cache hydration is
  // already timeout-bounded; run it in the background too.
  void hydrateScreenCache().catch(() => undefined);
  void import("./app/mainWindowServices")
    .then(({ initMainWindowServices }) => {
      try {
        initMainWindowServices();
      } catch (err) {
        console.error("[old-ui] main window services failed:", err);
      }
    })
    .catch((err) => {
      console.error("[old-ui] main window services chunk failed:", err);
    });
  return (
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  );
}

const rootElement = document.getElementById("root");

if (rootElement) {
  void loadRoot()
    .then((root) => {
      ReactDOM.createRoot(rootElement).render(
        <React.StrictMode>{root}</React.StrictMode>,
      );
    })
    .catch((err) => {
      console.error("[old-ui] failed to boot:", err);
      rootElement.innerHTML =
        '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:#f2f2f2;font-family:sans-serif;font-size:14px;text-align:center;padding:24px;">Liner (old UI) failed to start.<br/>Check the console for details, then turn old UI off in Settings.</div>';
    });
}
