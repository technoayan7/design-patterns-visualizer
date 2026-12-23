import { describe, expect, it } from "vitest";
import { READABLE_ZOOM, alreadyInView, fitsReadably, frameView, leanView, pickFocus, shows, type Box, type View } from "./camera";

const area: Box = { x: 40, y: 80, width: 640, height: 500 };
const wide: Box = { x: 0, y: 0, width: 2000, height: 400 };
const small: Box = { x: 0, y: 0, width: 400, height: 300 };

const onScreen = (view: View, box: Box) => ({
  left: box.x * view.zoom + view.x,
  top: box.y * view.zoom + view.y,
  right: (box.x + box.width) * view.zoom + view.x,
  bottom: (box.y + box.height) * view.zoom + view.y,
});

function expectInside(view: View, box: Box) {
  const r = onScreen(view, box);
  expect(r.left).toBeGreaterThanOrEqual(area.x - 1);
  expect(r.top).toBeGreaterThanOrEqual(area.y - 1);
  expect(r.right).toBeLessThanOrEqual(area.x + area.width + 1);
  expect(r.bottom).toBeLessThanOrEqual(area.y + area.height + 1);
}

describe("camera", () => {
  it("shows a small diagram whole, whatever the focus", () => {
    expect(fitsReadably(small, area)).toBe(true);
    expect(frameView(small, area, { x: 0, y: 0, width: 100, height: 100 })).toEqual(frameView(small, area));
  });

  it("leans towards the focus of a small diagram, and keeps all of it on screen", () => {
    const right = { x: 300, y: 100, width: 100, height: 100 };
    const view = leanView(small, area, right);
    expect(view.x).toBeLessThan(frameView(small, area).x);
    expectInside(view, small);
    // No free space beside it, so no lean to that side.
    const full = { x: 0, y: 0, width: area.width, height: 200 };
    expect(leanView(full, area, right).x).toBeCloseTo(frameView(full, area).x);
  });

  it("zooms a wide diagram in on the focus at a readable size", () => {
    for (const x of [0, 800, 1500]) {
      const focus = { x, y: 100, width: 500, height: 120 };
      const view = frameView(wide, area, focus);
      expect(view.zoom).toBeGreaterThanOrEqual(READABLE_ZOOM);
      expectInside(view, focus);
    }
  });

  it("doesn't leave empty space beside a focus at the edge", () => {
    const view = frameView(wide, area, { x: 0, y: 0, width: 200, height: 100 });
    expect(onScreen(view, wide).left).toBeCloseTo(area.x);
  });

  it("narrows the focus until it is readable", () => {
    const spread = { x: 0, y: 0, width: 1800, height: 100 };
    const call = { x: 900, y: 0, width: 600, height: 100 };
    const receiver = { x: 1300, y: 0, width: 200, height: 100 };
    expect(pickFocus(area, [call, receiver])).toBe(call);
    expect(pickFocus(area, [spread, call, receiver])).toBe(call);
    expect(pickFocus(area, [spread])).toBe(spread);
    expect(pickFocus(area, [])).toBeUndefined();
  });

  it("shows everything without a focus", () => {
    expectInside(frameView(wide, area), wide);
  });

  it("stays still while the focus is visible, and moves once it isn't", () => {
    const view = frameView(wide, area, { x: 0, y: 0, width: 500, height: 100 });
    expect(alreadyInView(view, area, { x: 50, y: 50, width: 200, height: 100 })).toBe(true);
    expect(alreadyInView(view, area, { x: 1500, y: 0, width: 200, height: 100 })).toBe(false);
    expect(alreadyInView(frameView(wide, area), area, { x: 50, y: 50, width: 200, height: 100 })).toBe(false);
  });

  it("knows when a far-away box is cut off", () => {
    const view = frameView(wide, area, { x: 0, y: 0, width: 500, height: 100 });
    expect(shows(view, area, { x: 0, y: 0, width: 500, height: 100 })).toBe(true);
    expect(shows(view, area, wide)).toBe(false);
    expect(shows(frameView(wide, area), area, wide)).toBe(true);
  });
});
