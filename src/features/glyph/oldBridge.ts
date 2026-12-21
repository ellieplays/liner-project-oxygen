// Bridge between the vendored v0.2.11 Liner frontend (public/old) and the
// current Oxygen host. The old UI talks to the same API base
// (api.tryliner.fun) over fetch, so data comes from the live backend; this
// bridge only (a) shares the signed-in session and (b) mirrors playback
// state both ways, so audio always plays through the current engine.
// No old server is involved.

import { usePlayerStore, playerEngine } from "@/features/player";
import { useWindowAnimationStore } from "@/shared/ui/WindowAnimationContainer";
import { getAuthSession } from "@/shared/api";
import { useAppearanceStore } from "@/features/settings/store/appearanceStore";
import { fromGlyphTrack, glyphTrackList, toGlyphTrack } from "./mapping";

const AUTH_STORAGE_KEY = "liner_auth_session";
const OLD_BRIDGE_CHANNEL = "oxygen-old-liner-bridge-v1" as const;

function wire<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

export function attachOldLinerBridge(
  getTarget: () => Window | null,
): () => void {
  let disposed = false;

  const post = (msg: Record<string, unknown>) => {
    const target = getTarget();
    if (!target || disposed) return;
    target.postMessage(wire(msg), "*");
  };

  const emitPlayer = () => {
    const s = usePlayerStore.getState();
    post({
      channel: OLD_BRIDGE_CHANNEL,
      kind: "player",
      payload: {
        status: s.status,
        current: s.currentTrack ? toGlyphTrack(s.currentTrack) : null,
        currentId: s.currentTrack?.id ?? null,
        positionMs: s.positionMs,
        durationMs: s.durationMs,
        volume: s.volume,
        shuffle: s.shuffle,
        repeat: s.repeat,
        playbackRate: s.playbackRate,
        pitchSemitones: s.pitchSemitones,
      },
    });
  };

  const seedSession = () => {
    const session = getAuthSession();
    post({
      channel: OLD_BRIDGE_CHANNEL,
      kind: "session",
      payload: session ? wire(session) : null,
    });
  };

  const onMessage = (event: MessageEvent) => {
    const data = event.data as Record<string, any> | undefined;
    if (!data || data.channel !== OLD_BRIDGE_CHANNEL) return;

    if (data.kind === "ready") {
      seedSession();
      emitPlayer();
      return;
    }
    if (data.kind === "session-request") {
      seedSession();
      return;
    }
    if (data.kind === "exit") {
      useAppearanceStore.getState().setLinerOldUi(false);
      return;
    }
    if (data.kind !== "command") return;

    const cmd = String(data.cmd ?? "");
    const args = (data.args ?? {}) as Record<string, any>;
    switch (cmd) {
      case "play": {
        const track =
          (args.track
            ? fromGlyphTrack(args.track as Record<string, any>)
            : null) ??
          (typeof args.trackId === "string" && args.trackId
            ? fromGlyphTrack({ id: args.trackId, title: "", artist: "" })
            : null);
        if (!track) break;
        const queue = glyphTrackList(args.queue);
        const queueIndex =
          typeof args.queueIndex === "number" ? args.queueIndex : undefined;
        void playerEngine.playTrack(
          track,
          queue.length > 0 ? queue : undefined,
          typeof args.context === "string" ? args.context : null,
          undefined,
          queueIndex,
        );
        break;
      }
      case "toggle":
        playerEngine.togglePlayPause();
        break;
      case "pause":
        playerEngine.pause();
        break;
      case "resume":
        playerEngine.resume();
        break;
      case "next":
        void playerEngine.skipNext();
        break;
      case "previous":
        void playerEngine.skipPrevious();
        break;
      case "seek":
        if (typeof args.positionMs === "number")
          playerEngine.seek(args.positionMs);
        break;
      case "set-volume":
        if (typeof args.volume === "number")
          playerEngine.setVolume(args.volume);
        break;
      case "set-shuffle":
        if (typeof args.on === "boolean") playerEngine.setShuffle(args.on);
        break;
      case "set-repeat":
        if (args.mode === "off" || args.mode === "all" || args.mode === "one") {
          playerEngine.setRepeat(args.mode);
        }
        break;
      case "set-rate":
        if (typeof args.rate === "number")
          playerEngine.setPlaybackRate(args.rate);
        break;
      case "set-pitch":
        if (typeof args.semitones === "number")
          playerEngine.setPitchSemitones(args.semitones);
        break;
      // The guest window controls (top-right in the old UI) forward here:
      // the guest has no window of its own, so the host runs its normal
      // close animation and close IPC. Fading only the guest strands the
      // frame black because nothing ever closes or restores it.
      case "window-close":
        useWindowAnimationStore.getState().triggerClose();
        break;
      case "window-minimize":
        useWindowAnimationStore.getState().triggerMinimize();
        break;
      case "window-toggle-maximize":
        void window.linerElectron?.toggleMaximize?.();
        break;
      default:
        break;
    }
  };

  window.addEventListener("message", onMessage);

  let lastSig = "";
  const unsubPlayer = usePlayerStore.subscribe((state) => {
    const sig = JSON.stringify([
      state.status,
      state.currentTrack?.id ?? null,
      state.repeat,
      state.shuffle,
      state.volume,
      state.durationMs,
      state.playbackRate,
      state.pitchSemitones,
    ]);
    if (sig === lastSig) return;
    lastSig = sig;
    emitPlayer();
  });

  const posTimer = window.setInterval(() => {
    post({
      channel: OLD_BRIDGE_CHANNEL,
      kind: "position",
      payload: { positionMs: usePlayerStore.getState().positionMs },
    });
  }, 500);

  // Keep the guest session in sync if the host signs in/out.
  const onAuthChanged = () => seedSession();
  window.addEventListener("auth:changed", onAuthChanged);

  return () => {
    disposed = true;
    window.removeEventListener("message", onMessage);
    window.removeEventListener("auth:changed", onAuthChanged);
    unsubPlayer();
    window.clearInterval(posTimer);
  };
}

export { AUTH_STORAGE_KEY, OLD_BRIDGE_CHANNEL };
