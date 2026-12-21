import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  triggerClose: vi.fn(),
  triggerMinimize: vi.fn(),
  toggleMaximize: vi.fn().mockResolvedValue(undefined),
  setLinerOldUi: vi.fn(),
}));

vi.mock("@/features/player", () => ({
  usePlayerStore: {
    getState: () => ({
      status: "paused",
      currentTrack: null,
      positionMs: 0,
      durationMs: 0,
      volume: 1,
      shuffle: false,
      repeat: "off",
      playbackRate: 1,
      pitchSemitones: 0,
    }),
    subscribe: () => () => undefined,
  },
  playerEngine: {
    playTrack: vi.fn(),
    togglePlayPause: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    skipNext: vi.fn(),
    skipPrevious: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    setShuffle: vi.fn(),
    setRepeat: vi.fn(),
    setPlaybackRate: vi.fn(),
    setPitchSemitones: vi.fn(),
  },
}));

vi.mock("@/shared/ui/WindowAnimationContainer", () => ({
  useWindowAnimationStore: {
    getState: () => ({
      triggerClose: mocks.triggerClose,
      triggerMinimize: mocks.triggerMinimize,
    }),
  },
}));

vi.mock("@/shared/api", () => ({
  getAuthSession: () => null,
}));

vi.mock("@/features/settings/store/appearanceStore", () => ({
  useAppearanceStore: {
    getState: () => ({ setLinerOldUi: mocks.setLinerOldUi }),
  },
}));

import { attachOldLinerBridge, OLD_BRIDGE_CHANNEL } from "./oldBridge";

function sendCommand(cmd: string) {
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { channel: OLD_BRIDGE_CHANNEL, kind: "command", cmd, args: {} },
    }),
  );
}

describe("attachOldLinerBridge window commands", () => {
  afterEach(() => {
    vi.clearAllMocks();
    delete (window as any).linerElectron;
  });

  it("forwards guest window-close to the host close animation", () => {
    const detach = attachOldLinerBridge(() => null);
    sendCommand("window-close");
    expect(mocks.triggerClose).toHaveBeenCalledTimes(1);
    detach();
  });

  it("forwards guest window-minimize to the host", () => {
    const detach = attachOldLinerBridge(() => null);
    sendCommand("window-minimize");
    expect(mocks.triggerMinimize).toHaveBeenCalledTimes(1);
    detach();
  });

  it("forwards guest window-toggle-maximize to the host bridge", () => {
    (window as any).linerElectron = {
      toggleMaximize: mocks.toggleMaximize,
    };
    const detach = attachOldLinerBridge(() => null);
    sendCommand("window-toggle-maximize");
    expect(mocks.toggleMaximize).toHaveBeenCalledTimes(1);
    detach();
  });
});
