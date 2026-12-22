import { beforeEach, describe, expect, it } from "vitest";
import { useGlyphBackgroundsStore } from "./backgrounds-store";

describe("useGlyphBackgroundsStore", () => {
  beforeEach(() => {
    useGlyphBackgroundsStore.setState({
      items: [],
      selected: "",
      dim: 0.35,
      blur: 0.4,
      contrast: "",
    });
  });

  it("adds, selects and removes pictures", () => {
    const store = useGlyphBackgroundsStore.getState();
    const id = store.addItem("data:image/png;base64,AAAA", "image");
    expect(id).toBeTruthy();
    expect(useGlyphBackgroundsStore.getState().items).toHaveLength(1);

    store.setSelected(id as string);
    expect(useGlyphBackgroundsStore.getState().selected).toBe(id);

    store.setSelected("missing");
    expect(useGlyphBackgroundsStore.getState().selected).toBe(id);

    store.removeItem(id as string);
    const after = useGlyphBackgroundsStore.getState();
    expect(after.items).toHaveLength(0);
    expect(after.selected).toBe("");
  });

  it("clamps dim, blur and contrast", () => {
    const store = useGlyphBackgroundsStore.getState();
    store.setDim(5);
    store.setBlur(-1);
    store.setContrast("dark");
    const s = useGlyphBackgroundsStore.getState();
    expect(s.dim).toBe(0.9);
    expect(s.blur).toBe(0);
    expect(s.contrast).toBe("dark");
    store.setContrast("sepia");
    expect(useGlyphBackgroundsStore.getState().contrast).toBe("");
  });
});
