import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { debouncedStorage } from "@/shared/utils/storage";
import { clampNumber } from "@/features/settings/lib/appearance";

/**
 * Own background pictures for the Glyph GUI, stored on the Oxygen host.
 * The guest sends prepared pictures as raw base64 (what the real Glyph
 * backend accepts in background_add); here they are kept as data
 * addresses so Background.svelte can draw them like picked pictures.
 */
export interface GlyphBgItem {
  id: string;
  url: string;
  plugin: null;
  kind: "image" | "video";
}

/** Total stored picture data, in data address characters. */
const MAX_TOTAL_CHARS = 9_000_000;

let seq = 0;

function sanitizeItems(value: unknown): GlyphBgItem[] {
  if (!Array.isArray(value)) return [];
  const out: GlyphBgItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as Record<string, unknown>;
    if (typeof it.id !== "string" || typeof it.url !== "string") continue;
    if (!it.url.startsWith("data:")) continue;
    out.push({
      id: it.id,
      url: it.url,
      plugin: null,
      kind: it.kind === "video" ? "video" : "image",
    });
  }
  return out;
}

interface GlyphBackgroundsState {
  items: GlyphBgItem[];
  selected: string;
  dim: number;
  blur: number;
  contrast: string;
  addItem: (url: string, kind: "image" | "video") => string | null;
  removeItem: (id: string) => void;
  setSelected: (id: string) => void;
  setDim: (value: number) => void;
  setBlur: (value: number) => void;
  setContrast: (value: string) => void;
}

export const useGlyphBackgroundsStore = create<GlyphBackgroundsState>()(
  persist(
    (set, get) => ({
      items: [],
      selected: "",
      dim: 0.35,
      blur: 0.4,
      contrast: "",
      addItem: (url, kind) => {
        const total = get().items.reduce((sum, it) => sum + it.url.length, 0);
        if (total + url.length > MAX_TOTAL_CHARS) return null;
        seq += 1;
        const id = `own-${Date.now()}-${seq}`;
        set((s) => ({ items: [...s.items, { id, url, plugin: null, kind }] }));
        return id;
      },
      removeItem: (id) =>
        set((s) => ({
          items: s.items.filter((it) => it.id !== id),
          selected: s.selected === id ? "" : s.selected,
        })),
      setSelected: (id) =>
        set((s) => ({
          selected:
            id === "" || s.items.some((it) => it.id === id) ? id : s.selected,
        })),
      setDim: (value) => set({ dim: clampNumber(value, 0, 0.9, 0.35) }),
      setBlur: (value) => set({ blur: clampNumber(value, 0, 1, 0.4) }),
      setContrast: (value) =>
        set({ contrast: value === "light" || value === "dark" ? value : "" }),
    }),
    {
      name: "liner_glyph_backgrounds_v1",
      storage: createJSONStorage(() => debouncedStorage),
      partialize: (state) => ({
        items: state.items,
        selected: state.selected,
        dim: state.dim,
        blur: state.blur,
        contrast: state.contrast,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as {
          items?: unknown;
          selected?: unknown;
          dim?: unknown;
          blur?: unknown;
          contrast?: unknown;
        };
        const items = sanitizeItems(saved.items);
        const selected =
          typeof saved.selected === "string" &&
          items.some((it) => it.id === saved.selected)
            ? saved.selected
            : "";
        return {
          ...current,
          items,
          selected,
          dim: clampNumber(saved.dim, 0, 0.9, 0.35),
          blur: clampNumber(saved.blur, 0, 1, 0.4),
          contrast:
            saved.contrast === "light" || saved.contrast === "dark"
              ? saved.contrast
              : "",
        };
      },
    },
  ),
);
