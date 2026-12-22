// Window actions. Tauri: the frameless window's own controls; browser
// preview: nothing to do.
import type { Window as TauriWindow } from "@tauri-apps/api/window";
import { backend, isTauri, isWeb } from "./api/backend";
import { isOxygenHost } from "./api/oxygen";

let cached: TauriWindow | null = null;
let loading: Promise<TauriWindow | null> | null = null;

function win(): Promise<TauriWindow | null> {
  if (!isTauri()) return Promise.resolve(null);
  if (cached) return Promise.resolve(cached);
  return (loading ??= import("@tauri-apps/api/window").then((m) => (cached = m.getCurrentWindow())));
}
if (isTauri()) void win();

// Oxygen host (the Electron app embedding this UI): there is no Tauri
// window here, so window actions go to the host over the Oxygen bridge
// and the host drives its real window. Maximize state is tracked locally
// and refreshed from the host's answer on every toggle.
let oxygenMaximized = false;
const oxygenMaxListeners = new Set<(v: boolean) => void>();
let oxygenPostSeq = 0;

function setOxygenMaximized(v: boolean) {
  oxygenMaximized = v;
  for (const cb of oxygenMaxListeners) cb(v);
}

function oxygenPost(cmd: string, args: Record<string, unknown> = {}) {
  oxygenPostSeq += 1;
  window.parent.postMessage(
    {
      channel: "oxygen-glyph-bridge-v1",
      kind: "call",
      id: `window-${Date.now()}-${oxygenPostSeq}`,
      cmd,
      args,
    },
    "*",
  );
}

async function oxygenCall<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T | undefined> {
  try {
    return await backend().call<T>(cmd, args);
  } catch {
    oxygenPost(cmd, args);
    return undefined;
  }
}

export const minimize = async () => {
  if (isOxygenHost()) return oxygenCall("window_minimize");
  await (await win())?.minimize();
};
export const toggleMaximize = async () => {
  if (isOxygenHost()) {
    const v = await oxygenCall<boolean>("window_toggle_maximize");
    setOxygenMaximized(typeof v === "boolean" ? v : !oxygenMaximized);
    return;
  }
  const cw = await win();
  if (!cw) return;
  await cw.toggleMaximize();
  // Windows can desync WebView focus/pointer capture across SW_RESTORE + SWP_NOACTIVATE.
  if (!(await cw.isMaximized())) await cw.setFocus();
};
export const isMaximized = async () => {
  if (isOxygenHost()) return oxygenMaximized;
  return (await win())?.isMaximized() ?? false;
};
export const close = async () => {
  if (isOxygenHost()) return oxygenCall("window_close");
  await (await win())?.close();
};

/** Tracks whether the current window is maximized (button click, double-click, snap). */
export function watchMaximized(cb: (maximized: boolean) => void): () => void {
  if (isOxygenHost()) {
    oxygenMaxListeners.add(cb);
    cb(oxygenMaximized);
    return () => {
      oxygenMaxListeners.delete(cb);
    };
  }
  let dead = false;
  let off: (() => void) | null = null;
  win().then(async (cw) => {
    if (!cw || dead) return;
    const sync = async () => {
      const m = await cw.isMaximized();
      if (!dead) cb(m);
    };
    await sync();
    const u = await cw.onResized(sync);
    if (dead) u();
    else off = u;
  });
  return () => { dead = true; off?.(); };
}
let oxygenDragActive = false;

export function startDrag() {
  if (isOxygenHost()) {
    if (oxygenDragActive) return;
    oxygenDragActive = true;
    oxygenPost("window_drag_start");
    const onMove = (e: MouseEvent) =>
      oxygenPost("window_drag_move", { deltaX: e.movementX, deltaY: e.movementY });
    const onUp = () => {
      oxygenDragActive = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      oxygenPost("window_drag_end");
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return;
  }
  if (cached) return cached.startDragging();
  return win().then((cw) => cw?.startDragging());
}
export const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
export const shortcut = () => (isMac() ? "⌘K" : "Ctrl K");

/** Titlebar mouse down: drag, double click maximises. */
export function titlebarDown(e: MouseEvent) {
  if (!isTauri() && !isOxygenHost()) return;
  if (e.button !== 0) return;
  if ((e.target as HTMLElement).closest("button, input, a, [data-no-drag]")) return;
  e.preventDefault();
  if (e.detail === 2) void toggleMaximize();
  else void startDrag();
}

/** This webview or popup is the mini player window (Tauri opens `#mini`, Web opens `/web/#mini`). */
export const inMiniWindow = () => (isTauri() || isWeb()) && typeof location !== "undefined" && location.hash === "#mini";
/** Android: the share sheet over another app (ShareActivity loads `#share`). */
export const inShareSheet = () => typeof location !== "undefined" && location.hash === "#share";
/** A window that shows one thing only (mini player, share sheet): no Home, profile, plugins. */
export const inSideWindow = () => inMiniWindow() || inShareSheet();
/** Mini player window: new size in CSS pixels. */
export async function setWindowSize(w: number, h: number) {
  if (isWeb() && typeof window !== "undefined") {
    try {
      const diffW = window.outerWidth > window.innerWidth ? window.outerWidth - window.innerWidth : 0;
      const diffH = window.outerHeight > window.innerHeight ? window.outerHeight - window.innerHeight : 0;
      window.resizeTo(Math.round(w + diffW), Math.round(h + diffH));
    } catch {
      window.resizeTo(Math.round(w), Math.round(h));
    }
    return;
  }
  const cw = await win();
  if (!cw) return;
  const { LogicalSize } = await import("@tauri-apps/api/dpi");
  await cw.setSize(new LogicalSize(Math.round(w), Math.round(h)));
}
/** Mini player window: switch between slim bar and resizable card without fighting live corner drags. */
export async function syncMiniWindowMode(big: boolean, w: number, h: number) {
  if (isWeb()) {
    await setWindowSize(w, h);
    return;
  }
  const cw = await win();
  if (!cw) return;
  const { LogicalSize } = await import("@tauri-apps/api/dpi");
  await cw.setMinSize(new LogicalSize(240, big ? 220 : 52));
  await cw.setResizable(big);
  await cw.setSize(new LogicalSize(Math.round(w), Math.round(h)));
}
/** Mini player window: resize from the bottom right corner. */
export const startResize = async () => (await win())?.startResizeDragging("SouthEast");
