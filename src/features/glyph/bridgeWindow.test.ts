import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  triggerClose: vi.fn(),
  triggerMinimize: vi.fn(),
  toggleMaximize: vi.fn().mockResolvedValue(undefined),
  isMaximized: vi.fn().mockResolvedValue(true),
  dragStart: vi.fn(),
  dragMove: vi.fn(),
  dragEnd: vi.fn(),
}));

vi.mock("@/features/player", () => ({
  usePlayerStore: {
    getState: () => ({}),
    subscribe: () => () => undefined,
  },
  playerEngine: {},
}));

vi.mock("@/features/lyrics", () => ({
  useLyricsStore: {
    getState: () => ({}),
    subscribe: () => () => undefined,
  },
}));

vi.mock("@/features/settings/store/appearanceStore", () => ({
  useAppearanceStore: {
    getState: () => ({ setGlyphEnabled: vi.fn() }),
    subscribe: () => () => undefined,
  },
}));

vi.mock("@/shared/api", () => ({
  api: {},
  toClientTrack: (t: unknown) => t,
}));

vi.mock("@/features/library/hooks/useLikedTracks", () => ({
  likedTracksSnapshot: () => ({ tracks: [] }),
  subscribeLikedTracks: () => () => undefined,
  loadLikedTracks: vi.fn().mockResolvedValue(undefined),
  setTrackLiked: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/shared/ui/WindowAnimationContainer", () => ({
  useWindowAnimationStore: {
    getState: () => ({
      triggerClose: mocks.triggerClose,
      triggerMinimize: mocks.triggerMinimize,
    }),
  },
}));

import { handleGlyphCall } from "./bridge";

describe("handleGlyphCall window commands", () => {
  afterEach(() => {
    vi.clearAllMocks();
    delete (window as any).linerElectron;
  });

  it("window_close runs the host close animation", async () => {
    await handleGlyphCall("window_close", {});
    expect(mocks.triggerClose).toHaveBeenCalledTimes(1);
  });

  it("window_minimize runs the host minimize", async () => {
    await handleGlyphCall("window_minimize", {});
    expect(mocks.triggerMinimize).toHaveBeenCalledTimes(1);
  });

  it("window_toggle_maximize toggles and returns the new state", async () => {
    (window as any).linerElectron = {
      toggleMaximize: mocks.toggleMaximize,
      isMaximized: mocks.isMaximized,
    };
    const result = await handleGlyphCall("window_toggle_maximize", {});
    expect(mocks.toggleMaximize).toHaveBeenCalledTimes(1);
    expect(result).toBe(true);
  });

  it("window drag commands forward to the host drag IPC", async () => {
    (window as any).linerElectron = {
      dragStart: mocks.dragStart,
      dragMove: mocks.dragMove,
      dragEnd: mocks.dragEnd,
    };
    await handleGlyphCall("window_drag_start", {});
    await handleGlyphCall("window_drag_move", { deltaX: 3, deltaY: 4 });
    await handleGlyphCall("window_drag_move", {});
    await handleGlyphCall("window_drag_end", {});
    expect(mocks.dragStart).toHaveBeenCalledTimes(1);
    expect(mocks.dragMove).toHaveBeenCalledWith(3, 4);
    expect(mocks.dragMove).toHaveBeenCalledWith(0, 0);
    expect(mocks.dragEnd).toHaveBeenCalledTimes(1);
  });
});
