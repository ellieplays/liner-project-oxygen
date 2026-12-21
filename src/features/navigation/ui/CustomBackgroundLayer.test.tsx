import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { CustomBackgroundLayer } from "./CustomBackgroundLayer";
import { useAppearanceStore } from "@/features/settings/store/appearanceStore";

// @ts-expect-error - act support flag in vitest browserless DOM environment
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

describe("CustomBackgroundLayer", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      useAppearanceStore.setState({
        customBackground: "",
        customBackgroundBlur: 32,
      });
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    act(() => {
      useAppearanceStore.setState({
        customBackground: "",
        customBackgroundBlur: 32,
      });
    });
  });

  function render() {
    act(() => {
      root.render(<CustomBackgroundLayer />);
    });
  }

  it("renders nothing without a chosen background", () => {
    render();
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows the image with the chosen blur", () => {
    act(() => {
      useAppearanceStore.setState({
        customBackground: PNG,
        customBackgroundBlur: 24,
      });
    });
    render();
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe(PNG);
    expect(img?.style.filter).toContain("blur(24px)");
  });

  it("shows the sharp image at 0px blur", () => {
    act(() => {
      useAppearanceStore.setState({
        customBackground: PNG,
        customBackgroundBlur: 0,
      });
    });
    render();
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.style.filter).toBe("");
  });
});
