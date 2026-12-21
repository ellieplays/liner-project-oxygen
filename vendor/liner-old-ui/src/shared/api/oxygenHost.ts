// Oxygen host shim: this v0.2.11 build is embedded in current Oxygen as
// public/old (see features/glyph/oldBridge.ts on the host side). The host
// owns playback/audio and the session; this shim only mirrors state in
// and sends commands out over postMessage. No old server is involved:
// API calls go to the same api.tryliner.fun as the original build.
import { setAuthSession } from "./auth-session";
import { usePlayerStore } from "@/features/player/store/playerStore";

const CHANNEL = "oxygen-old-liner-bridge-v1" as const;

function isOxygenHost(): boolean {
  try {
    return new URLSearchParams(location.search).get("host") === "oxygen";
  } catch {
    return false;
  }
}

function post(message: Record<string, unknown>) {
  window.parent.postMessage(message, "*");
}

export function command(cmd: string, args: Record<string, unknown> = {}) {
  if (!isOxygenHost()) return;
  post({ channel: CHANNEL, kind: "command", cmd, args });
}

/** Exits old-UI mode. Only offered from Settings (Appearance tab). */
export function exitOldUi() {
  if (!isOxygenHost()) return;
  post({ channel: CHANNEL, kind: "exit" });
}

export function isOxygenEmbedded(): boolean {
  return isOxygenHost();
}

/** The host owns the real window: forward window controls to it. */
export function requestWindowClose() {
  command("window-close");
}

export function requestWindowMinimize() {
  command("window-minimize");
}

export function requestWindowToggleMaximize() {
  command("window-toggle-maximize");
}

let installed = false;

export function installOxygenHostShim(): void {
  if (installed || typeof window === "undefined" || !isOxygenHost()) return;
  installed = true;

  window.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as Record<string, any> | undefined;
    if (!data || data.channel !== CHANNEL) return;

    if (data.kind === "session") {
      const session = data.payload ?? null;
      try {
        setAuthSession(session);
      } catch {
        /* session shape mismatch: ignore, stay signed out in guest */
      }
      return;
    }

    if (data.kind === "player" && data.payload) {
      const p = data.payload as Record<string, any>;
      const store = usePlayerStore.getState() as any;
      // Mirror host playback state into the guest store so the old UI
      // renders the same song/position. Audio itself stays in the host.
      // Only write values that actually changed: unconditional sets
      // re-render subscribers every tick and can loop with the host.
      const setIfChanged = (fn: unknown, current: unknown, next: unknown) => {
        if (typeof fn === "function" && current !== next) {
          (fn as (v: any) => void)(next);
        }
      };
      setIfChanged(store.setStatus, store.status, p.status);
      setIfChanged(store.setPosition, store.positionMs, p.positionMs);
      setIfChanged(store.setDuration, store.durationMs, p.durationMs);
      setIfChanged(store.setVolume, store.volume, p.volume);
      setIfChanged(store.setShuffle, store.shuffle, p.shuffle);
      setIfChanged(store.setRepeat, store.repeat, p.repeat);
      return;
    }

    if (data.kind === "position" && typeof data.payload?.positionMs === "number") {
      (usePlayerStore.getState() as any).setPosition?.(data.payload.positionMs);
    }
  });

  post({ channel: CHANNEL, kind: "ready" });
  post({ channel: CHANNEL, kind: "session-request" });
}
