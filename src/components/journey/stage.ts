import { BORN, NEWS_LEGS, ORDER, REPLY, STOPS, clamp, clockOf, lightAt, litAt, type Clock, type EdgeId, type Leg } from "../../journey/foodOrder";
import { withAlpha } from "../../lib/theme";
import { GOLD, GREEN, NIGHT, beam, disc, glow, ripple, write, type Pen, type Point } from "./pen";
import { COLOR, NAME, NAME_AT, SCENES, momentOf } from "./scenes";
import { WORLDS, along, cameraAt, upTo, type Camera, type Shape } from "./world";

const COLOR_OF: Record<EdgeId, string> = {
  "phone-gate": COLOR.phone,
  "gate-service": COLOR.gate,
  "service-db": COLOR.service,
  "service-queue": COLOR.service,
  "queue-kitchen": COLOR.queue,
  "kitchen-live": COLOR.kitchen,
  "live-phone": COLOR.live,
};
const EDGES = Object.keys(COLOR_OF) as EdgeId[];
const LIGHTS: Array<[Leg[], string]> = [
  [ORDER, GOLD],
  [REPLY, GREEN],
  [NEWS_LEGS, GOLD],
];

/** The part of the canvas that no words cover, in CSS pixels. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Frame {
  clock: Clock;
  t: number;
  width: number;
  height: number;
  free: Area;
  camera: Camera;
  /** Where the camera was a moment ago: fast flights stretch the stars. */
  before: Camera;
}

const shapeOf = (free: Area): Shape => (free.w > free.h ? "wide" : "tall");
const rest = (n: number, by: number) => ((n % by) + by) % by;

/** Dust in three depths. Near dust moves more than far dust. */
function drawSpace(g: Pen, { t, width, height, free, camera, before }: Frame, color: string) {
  g.fillStyle = NIGHT;
  g.fillRect(0, 0, width, height);
  const size = Math.max(free.w, free.h);
  glow(g, free.x + free.w / 2, free.y + free.h / 2, size * 0.85, color, 0.2);
  glow(g, free.x + free.w * 0.1, free.y + free.h * 1.05, size * 0.6, "#3b5bff", 0.13);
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

/** A light with a tail. The tail is where it was a moment ago, so it grows with its speed. */
function drawLight(g: Pen, where: (t: number) => Point | null, t: number, color: string) {
  const now = where(t);
  if (!now) return;
  const tail: Point[] = [now];
  for (let k = 1; k <= 26; k++) {
    const p = where(t - k * 0.016);
    if (!p) break;
    tail.push(p);
  }
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "butt";
  for (let i = tail.length - 1; i > 0; i--) {
    const p = 1 - i / tail.length;
    g.beginPath();
    g.moveTo(tail[i].x, tail[i].y);
    g.lineTo(tail[i - 1].x, tail[i - 1].y);
    g.strokeStyle = withAlpha(color, 0.7 * p * p);
    g.lineWidth = 2 + 15 * p;
    g.stroke();
  }
  g.restore();
  glow(g, now.x, now.y, 92 + 8 * Math.sin(t * 5), color, 0.85);
  disc(g, now.x, now.y, 12, color);
  disc(g, now.x, now.y, 7, "#fffaf0");
}

/** Parts that fly past disappear into the dark before they reach the words, which are left of the free part or below it. */
function shadeWords(g: Pen, { clock, t, width, height, free }: Frame) {
  // At the end all parts are in view, right up to the edge of the free part.
  const back = 90 * clamp((t - clock.startOf("end")) / 2);
  const fade = (x1: number, y1: number, x2: number, y2: number) => {
    const shade = g.createLinearGradient(x1, y1, x2, y2);
    shade.addColorStop(0, withAlpha(NIGHT, 0.97));
    shade.addColorStop(1, withAlpha(NIGHT, 0));
    g.fillStyle = shade;
    g.fillRect(0, 0, width, height);
  };
  if (free.x > 200) fade(free.x - 20 - back, 0, free.x + 100 - back, 0);
  const below = free.y + free.h;
  if (height - below > 200) fade(0, below + 16, 0, below - 70 + back * 0.6);
}

export function drawFrame(g: Pen, frame: Frame) {
  const { clock, t, free, camera } = frame;
  const shape = shapeOf(free);
  const world = WORLDS[shape];
  const zoom = Math.exp(-camera.far);
  const near = STOPS.reduce((a, b) => (Math.hypot(world.at[a].x - camera.x, world.at[a].y - camera.y) < Math.hypot(world.at[b].x - camera.x, world.at[b].y - camera.y) ? a : b));
  drawSpace(g, frame, COLOR[near]);

  g.save();
  g.translate(free.x + free.w / 2, free.y + free.h / 2);
  g.scale(zoom, zoom);
  g.translate(-camera.x, -camera.y);
  g.lineJoin = "round";
  const ended = t - clock.startOf("end");

  for (const edge of EDGES) {
    const line = world.lines[edge];
    beam(g, line, "#5f7bb5", 2, 0.28);
    const lit = litAt(edge, clock, t);
    if (lit > 0) beam(g, upTo(line, lit), COLOR_OF[edge], 3, 0.9);
    // Small lights keep every lit line alive; at the end, everybody orders.
    const crowd = clamp(ended / 2.5);
    for (let k = 0; k < 5; k++) {
      const p = rest(t * 0.16 + k / 5 + edge.length * 0.13, 1);
      if (p > lit) continue;
      const { x, y } = along(line, p);
      glow(g, x, y, 14 + 26 * crowd, crowd > 0 ? GOLD : COLOR_OF[edge], 0.5 + 0.5 * crowd);
      if (crowd > 0) disc(g, x, y, 6 * crowd, "#fff3d6");
    }
  }

  const [halfW, halfH] = [frame.width / zoom / 2 + free.w / zoom, frame.height / zoom / 2 + free.h / zoom];
  const moment = momentOf(g, clock, t);
  for (const stop of STOPS) {
    const { x, y } = world.at[stop];
    if (Math.abs(x - camera.x) > halfW + 320 || Math.abs(y - camera.y) > halfH + 320) continue;
    g.save();
    g.translate(x, y);
    SCENES[stop](moment);
    // Names never get smaller than 13 pixels on the screen.
    write(g, NAME[stop], ...NAME_AT[shape][stop], Math.max(21, 13 / zoom), COLOR[stop], 600);
    g.restore();
  }

  for (const [legs, color] of LIGHTS) {
    drawLight(
      g,
      (when) => {
        if (legs === ORDER && when >= BORN && when < clock.startOf("gate")) return world.at.phone;
        const spot = lightAt(legs, clock, when);
        return spot && along(world.lines[spot.edge], spot.at);
      },
      t,
      color,
    );
    for (const leg of legs) {
      if (leg.stays && leg.part) continue;
      const { x, y } = along(world.lines[leg.edge], leg.part?.[1] ?? 1);
      ripple(g, x, y, 130, color, t - clock.startOf(leg.in) - leg.to);
    }
  }
  g.restore();
  shadeWords(g, frame);
}

export interface Stage {
  play: (on: boolean) => void;
  /** Goes to a moment. The camera flies there, unless `still`. */
  seek: (t: number, still?: boolean) => void;
  setClock: (clock: Clock) => void;
  destroy: () => void;
}

/** Runs the journey on a canvas. It draws only while something moves. */
export function createStage(canvas: HTMLCanvasElement, area: HTMLElement, onTime: (t: number) => void, onEnd: () => void): Stage {
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) throw new Error("This browser can't draw on a canvas");
  let clock = clockOf(false);
  let t = 0;
  let playing = false;
  let raf = 0;
  let last = 0;
  let size = { width: 1, height: 1, free: { x: 0, y: 0, w: 1, h: 1 } };
  /** After a jump: how far the camera still is from where it should be. It melts away. */
  const drift: Camera = { x: 0, y: 0, far: 0 };

  const look = (when: number): Camera => cameraAt(clock, when, shapeOf(size.free), size.free);
  const drifting = () => Math.abs(drift.x) + Math.abs(drift.y) > 0.5 || Math.abs(drift.far) > 0.002;

  function draw(stretch: number) {
    const camera = look(t);
    const before = look(Math.max(0, t - stretch));
    const far = 1 - Math.exp(-stretch * 4.5);
    drawFrame(g!, {
      clock,
      t,
      ...size,
      camera: { x: camera.x + drift.x, y: camera.y + drift.y, far: camera.far + drift.far },
      before: { x: before.x + drift.x * (1 + far), y: before.y + drift.y * (1 + far), far: before.far },
    });
  }
  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (playing) {
      t = Math.min(clock.total, t + dt);
      if (t === clock.total) {
        playing = false;
        onEnd();
      }
      onTime(t);
    }
    const melt = Math.exp(-dt * 4.5);
    drift.x *= melt;
    drift.y *= melt;
    drift.far *= melt;
    if (!drifting()) drift.x = drift.y = drift.far = 0;
    draw(playing || drifting() ? 0.03 : 0);
    if (playing || drifting()) wake();
  }
  const wake = () => {
    raf ||= requestAnimationFrame(frame);
  };
  const start = () => {
    if (!raf) last = 0;
    wake();
  };

  function resize() {
    const all = canvas.getBoundingClientRect();
    const box = area.getBoundingClientRect();
    if (!all.width || !box.width || !box.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    size = { width: all.width, height: all.height, free: { x: box.x - all.x, y: box.y - all.y, w: box.width, h: box.height } };
    canvas.width = Math.round(all.width * dpr);
    canvas.height = Math.round(all.height * dpr);
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(0); // at once, or the canvas is blank for one frame
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  watcher.observe(area);
  void document.fonts?.ready.then(start);

  return {
    play(on) {
      playing = on;
      start();
    },
    seek(next, still = false) {
      const was = look(t);
      t = clamp(next, 0, clock.total);
      const now = look(t);
      if (still) drift.x = drift.y = drift.far = 0;
      else {
        drift.x += was.x - now.x;
        drift.y += was.y - now.y;
        drift.far += was.far - now.far;
      }
      onTime(t);
      start();
    },
    setClock(next) {
      clock = next;
    },
    destroy() {
      cancelAnimationFrame(raf);
      raf = -1; // nothing may wake it again
      watcher.disconnect();
    },
  };
}

/** The last picture of the journey, moving on its own time: for the card on the home page. */
export function drawPostcard(canvas: HTMLCanvasElement, seconds: number) {
  const g = canvas.getContext("2d", { alpha: false });
  const { width, height } = canvas.getBoundingClientRect();
  if (!g || !width) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const clock = clockOf(false);
  const free = { x: 0, y: 0, w: width, h: height };
  const t = clock.startOf("end") + 4 + seconds;
  const camera = cameraAt(clock, t, shapeOf(free), free);
  drawFrame(g, { clock, t, width, height, free, camera, before: camera });
}
