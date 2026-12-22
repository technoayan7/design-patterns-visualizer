export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface View {
  x: number;
  y: number;
  zoom: number;
}

/** Below this zoom the text inside the boxes gets hard to read. */
export const READABLE_ZOOM = 0.95;
const MAX_ZOOM = 1.15;
/** Boxes that only fit below this zoom are too spread out to show together. Phones accept a little less. */
const SPREAD_ZOOM = { wide: 0.75, phone: 0.66 };

function fitZoom(box: Box, area: Box): number {
  return Math.min(MAX_ZOOM, area.width / Math.max(box.width, 1), area.height / Math.max(box.height, 1));
}

/** Centre of the view along one axis: near the target, but never drifting into empty space. */
function centre(targetStart: number, targetSize: number, wholeStart: number, wholeSize: number, visible: number): number {
  if (wholeSize <= visible) return wholeStart + wholeSize / 2;
  const wanted = targetStart + targetSize / 2;
  return Math.min(Math.max(wanted, wholeStart + visible / 2), wholeStart + wholeSize - visible / 2);
}

/** True when the whole diagram already fits at a readable size, so the camera can stay still. */
export function fitsReadably(whole: Box, area: Box): boolean {
  return fitZoom(whole, area) >= READABLE_ZOOM;
}

/**
 * Picks what to zoom in on. `choices` go from everything the step touches down to a single box;
 * the first one that fits at a readable size wins, else the last.
 */
export function pickFocus(area: Box, choices: Box[]): Box | undefined {
  const spread = area.width < 500 ? SPREAD_ZOOM.phone : SPREAD_ZOOM.wide;
  return choices.find((box) => fitZoom(box, area) >= spread) ?? choices.at(-1);
}

/**
 * Where the camera should look. `area` is the part of the stage not covered by panels, in
 * screen pixels. With a `focus` box it zooms in on that part of a large diagram; without one
 * it shows everything.
 */
export function frameView(whole: Box, area: Box, focus?: Box): View {
  const target = focus && !fitsReadably(whole, area) ? focus : whole;
  const zoom = fitZoom(target, area);
  const cx = centre(target.x, target.width, whole.x, whole.width, area.width / zoom);
  const cy = centre(target.y, target.height, whole.y, whole.height, area.height / zoom);
  return { x: area.x + area.width / 2 - cx * zoom, y: area.y + area.height / 2 - cy * zoom, zoom };
}

/** True when all of `box` is on screen, at any size. */
export function shows(view: View, area: Box, box: Box): boolean {
  const left = box.x * view.zoom + view.x;
  const top = box.y * view.zoom + view.y;
  return (
    left >= area.x - 1 &&
    top >= area.y - 1 &&
    left + box.width * view.zoom <= area.x + area.width + 1 &&
    top + box.height * view.zoom <= area.y + area.height + 1
  );
}

/** True when `focus` is already on screen at a readable size: moving would only distract. */
export function alreadyInView(view: View, area: Box, focus: Box): boolean {
  return view.zoom >= Math.min(READABLE_ZOOM, fitZoom(focus, area)) - 0.01 && shows(view, area, focus);
}
