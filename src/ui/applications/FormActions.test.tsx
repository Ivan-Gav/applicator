import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FormActions } from "./FormActions";

type VisibleArea = { height: number; offsetTop?: number; scale?: number };

const LAYOUT_HEIGHT_PX = 800;

function stubVisualViewport({ height, offsetTop = 0, scale = 1 }: VisibleArea) {
  const viewport = Object.assign(new EventTarget(), { height, offsetTop, scale });
  vi.stubGlobal("innerHeight", LAYOUT_HEIGHT_PX);
  vi.stubGlobal("visualViewport", viewport);
  return viewport;
}

// The element that sticks: the outermost one, around the surface that holds the buttons.
function renderActions() {
  const { container } = render(
    <FormActions>
      <button type="submit">Save</button>
    </FormActions>,
  );
  return container.firstElementChild;
}

describe("FormActions", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sticks to the bottom of the viewport where the browser reports no visible area", () => {
    vi.stubGlobal("visualViewport", null);

    expect(renderActions()).toHaveStyle({ bottom: "0px" });
  });

  it("rises above a keyboard that covers the page, and returns when it closes", () => {
    const viewport = stubVisualViewport({ height: LAYOUT_HEIGHT_PX });
    const view = renderActions();
    expect(view).toHaveStyle({ bottom: "0px" });

    act(() => {
      viewport.height = 500;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(view).toHaveStyle({ bottom: "300px" });

    act(() => {
      viewport.offsetTop = 100;
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(view).toHaveStyle({ bottom: "200px" });

    act(() => {
      Object.assign(viewport, { height: LAYOUT_HEIGHT_PX, offsetTop: 0 });
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(view).toHaveStyle({ bottom: "0px" });
  });

  it("stays in place when a browser toolbar takes some of the height", () => {
    stubVisualViewport({ height: LAYOUT_HEIGHT_PX - 80 });

    expect(renderActions()).toHaveStyle({ bottom: "0px" });
  });

  it("stays in place when the page is pinch-zoomed", () => {
    stubVisualViewport({ height: LAYOUT_HEIGHT_PX / 2, scale: 2 });

    expect(renderActions()).toHaveStyle({ bottom: "0px" });
  });
});
