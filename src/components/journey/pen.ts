import { clamp } from "../../journey/foodOrder";
import { NIGHT, NIGHT_PLATE } from "../../lib/night";
import { withAlpha } from "../../lib/theme";

/** Small drawing tools for the night canvas. Glows are ready-made pictures and wide soft lines, because real blur is slow. */
export type Pen = CanvasRenderingContext2D;
export interface Point {
  x: number;
  y: number;
}

export { NIGHT };
export const PLATE = NIGHT_PLATE;
export const WHITE = "#f1f6ff";
export const SOFT = "#9fb2d4";
export const DIM = "#2a3a5c";
export const GOLD = "#ffb648";
export const GREEN = "#34d399";
export const RED = "#ff5d73";

const TAU = Math.PI * 2;

const glows = new Map<string, HTMLCanvasElement>();
function glowOf(color: string) {
  const made = glows.get(color);
  if (made) return made;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d")!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, alpha] of [[0, 1], [0.2, 0.55], [0.5, 0.16], [1, 0]]) fade.addColorStop(stop, withAlpha(color, alpha));
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  glows.set(color, canvas);
  return canvas;
}

/** Light that adds to what is behind it. */
export function glow(g: Pen, x: number, y: number, r: number, color: string, alpha = 1) {
  if (alpha <= 0.004) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.globalAlpha *= clamp(alpha);
  g.drawImage(glowOf(color), x - r, y - r, r * 2, r * 2);
  g.restore();
}

const rest = (n: number, by: number) => ((n % by) + by) % by;

/** Dust in three depths. Near dust moves more than far dust, and stretches when the camera flies: `before` is where it was a moment ago. */
export function dust(g: Pen, width: number, height: number, camera: Point, before: Point, t = 0) {
  g.lineCap = "round";
  for (let i = 0; i < 130; i++) {
    const depth = 0.12 + ((i * 7) % 10) / 14;
    const [a, b] = [Math.sin(i * 127.1) * 43758.5, Math.sin(i * 311.7) * 24634.6];
    const x = rest(rest(a, 1) * (width + 80) - camera.x * depth, width + 80) - 40;
    const y = rest(rest(b, 1) * (height + 80) - camera.y * depth, height + 80) - 40;
    const [dx, dy] = [(camera.x - before.x) * depth * 1.6, (camera.y - before.y) * depth * 1.6];
    g.strokeStyle = `rgb(190 212 255 / ${(0.16 + 0.5 * depth) * (0.7 + 0.3 * Math.sin(t * 1.3 + i))})`;
    g.lineWidth = 0.7 + depth * 1.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx + 0.01, y + dy);
    g.stroke();
  }
}

export function disc(g: Pen, x: number, y: number, r: number, fill: string) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  g.fillStyle = fill;
  g.fill();
}

/** A ring, or a part of one: `from` and `to` in turns, starting at the top. */
export function ring(g: Pen, x: number, y: number, r: number, color: string, width = 2, from = 0, to = 1) {
  if (to <= from || r <= 0) return;
  g.beginPath();
  g.arc(x, y, r, (from - 0.25) * TAU, (to - 0.25) * TAU);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

/** A bright line with light around it. */
export function beam(g: Pen, points: readonly Point[], color: string, width = 3, alpha = 1) {
  if (points.length < 2 || alpha <= 0) return;
  g.beginPath();
  points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  for (const [w, a] of [[width * 6, 0.07], [width * 3, 0.14], [width, 0.95]]) {
    g.strokeStyle = withAlpha(color, a * alpha);
    g.lineWidth = w;
    g.stroke();
  }
}

/** A glass plate. `power` (0 to 1) lights its edge. */
export function plate(g: Pen, x: number, y: number, w: number, h: number, r: number, color: string, power = 0) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = PLATE;
  g.fill();
  const sheen = g.createLinearGradient(0, y, 0, y + h);
  sheen.addColorStop(0, withAlpha(color, 0.1 + 0.16 * power));
  sheen.addColorStop(0.6, withAlpha(color, 0.02));
  g.fillStyle = sheen;
  g.fill();
  if (power > 0) {
    for (const [width, alpha] of [[16, 0.06], [8, 0.12]]) {
      g.strokeStyle = withAlpha(color, alpha * power);
      g.lineWidth = width;
      g.stroke();
    }
  }
  g.strokeStyle = withAlpha(color, 0.4 + 0.6 * power);
  g.lineWidth = 1.6;
  g.stroke();
}

export function write(g: Pen, text: string, x: number, y: number, size: number, color = WHITE, weight = 600, align: CanvasTextAlign = "center") {
  g.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** A check mark that draws itself, `p` from 0 to 1. */
export function tick(g: Pen, x: number, y: number, size: number, color: string, p = 1) {
  if (p <= 0) return;
  const [a, b, c] = [{ x: x - size * 0.45, y }, { x: x - size * 0.1, y: y + size * 0.35 }, { x: x + size * 0.5, y: y - size * 0.38 }];
  const [one, two] = [clamp(p * 3), clamp(p * 1.5 - 0.5)];
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(a.x + (b.x - a.x) * one, a.y + (b.y - a.y) * one);
  if (two > 0) g.lineTo(b.x + (c.x - b.x) * two, b.y + (c.y - b.y) * two);
  g.strokeStyle = color;
  g.lineWidth = size * 0.2;
  g.stroke();
}

/** Draws in its own place: moved, sized and faded, without changing anything after it. */
export function at(g: Pen, x: number, y: number, scale: number, alpha: number, draw: () => void) {
  if (alpha <= 0.004 || scale <= 0.004) return;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.globalAlpha *= clamp(alpha);
  draw();
  g.restore();
}

/** A circle that opens and fades where a light arrives. */
export function ripple(g: Pen, x: number, y: number, r: number, color: string, seconds: number) {
  if (seconds < 0 || seconds > 0.9) return;
  const p = seconds / 0.9;
  ring(g, x, y, r * (0.2 + 0.8 * (1 - (1 - p) ** 3)), withAlpha(color, 1 - p), 5 * (1 - p) + 0.5);
  glow(g, x, y, r * 0.9, color, 0.5 * (1 - p));
}

const TOPPINGS = [[0.42, 0.05], [0.5, 0.27], [0.4, 0.45], [0.52, 0.62], [0.42, 0.8], [0.12, 0.35], [0.6, 0.93]] as const;

/** A pizza that is made step by step, `made` from 0 to 1. */
export function pizza(g: Pen, x: number, y: number, r: number, made = 1, turn = 0) {
  const step = (from: number, to: number) => {
    const p = clamp((made - from) / (to - from));
    return 1 - (1 - p) ** 3;
  };
  g.save();
  g.translate(x, y);
  g.rotate(turn * TAU);
  disc(g, 0, 0, r * step(0, 0.2), "#c77f35");
  disc(g, 0, 0, r * 0.93 * step(0, 0.22), "#eab067");
  disc(g, 0, 0, r * 0.82 * step(0.2, 0.42), "#d9482f");
  disc(g, 0, 0, r * 0.76 * step(0.42, 0.62), "#ffd57a");
  TOPPINGS.forEach(([far, angle], i) => {
    const p = step(0.6 + i * 0.05, 0.7 + i * 0.05);
    const [px, py] = [Math.cos(angle * TAU) * far * r, Math.sin(angle * TAU) * far * r];
    disc(g, px, py, r * 0.15 * p, "#c93a2a");
    disc(g, px, py, r * 0.105 * p, "#e8604b");
    const leaf = (angle + 0.09) * TAU;
    g.save();
    g.translate(Math.cos(leaf) * r * 0.58, Math.sin(leaf) * r * 0.58);
    g.rotate(leaf + i);
    g.beginPath();
    g.ellipse(0, 0, r * 0.1 * p, r * 0.05 * p, 0, 0, TAU);
    g.fillStyle = "#3f9b4f";
    g.fill();
    g.restore();
  });
  g.restore();
}
