import { useEffect, useRef } from "react";
import { useReactFlowStoreApi } from "@xyflow/react";
import { clamp } from "../../journey/foodOrder";
import { NIGHT } from "../../lib/night";
import { withAlpha } from "../../lib/theme";
import { dust, glow, type Point } from "../journey/pen";

interface Props {
  /** Boxes at work: the light behind them follows. */
  lit: readonly string[];
  color: string;
}

interface Light extends Point {
  color: string;
  power: number;
}

/**
 * The night behind a diagram: star dust that moves with the camera, and a soft light behind the boxes at work.
 * It lives inside <ReactFlow> and draws only while something moves.
 */
export function Stars({ lit, color }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { viewportStore, nodesStore } = useReactFlowStoreApi();
  const wanted = useRef<{ lit: readonly string[]; color: string }>({ lit, color });
  const wake = useRef(() => {});

  useEffect(() => {
    wanted.current = { lit, color };
    wake.current();
  }, [lit, color]);

  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext("2d", { alpha: false });
    if (!g) return;
    let raf = 0;
    let last = 0;
    let size = { w: 0, h: 0 };
    let before: Point | null = null;
    const speed = { x: 0, y: 0 };
    /** One light per colour, so a change of colour is one light going down while another comes up. */
    const lights: Light[] = [];

    /** The middle of the boxes at work, in the diagram's own units. */
    const target = (): Point | null => {
      const boxes = wanted.current.lit.flatMap((id) => nodesStore.getState().nodeLookup.get(id) ?? []).filter((n) => n.measured.width);
      if (boxes.length === 0) return null;
      const mean = (of: (n: (typeof boxes)[number]) => number) => boxes.reduce((sum, n) => sum + of(n), 0) / boxes.length;
      return {
        x: mean((n) => n.internals.positionAbsolute.x + n.measured.width! / 2),
        y: mean((n) => n.internals.positionAbsolute.y + (n.measured.height ?? 0) / 2),
      };
    };

    function frame(now: number) {
      raf = 0;
      const { w, h } = size;
      if (!w || !g) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      const [tx, ty, zoom] = viewportStore.getState().transform;
      const camera = { x: (w / 2 - tx) / zoom, y: (h / 2 - ty) / zoom };

      // The stars stretch with the speed of the camera, and calm down after it stops.
      const calm = 1 - Math.exp(-dt * 14);
      speed.x += (clamp(camera.x - (before?.x ?? camera.x), -90, 90) - speed.x) * calm;
      speed.y += (clamp(camera.y - (before?.y ?? camera.y), -90, 90) - speed.y) * calm;
      before = camera;

      const spot = target() ?? camera;
      const current = wanted.current.color;
      if (!lights.some((l) => l.color === current)) lights.push({ ...spot, color: current, power: 0 });
      let moving = Math.abs(speed.x) + Math.abs(speed.y) > 0.05;
      const follow = 1 - Math.exp(-dt * 3.2);
      for (const light of lights) {
        const goal = light.color === current ? 1 : 0;
        light.power += (goal - light.power) * follow;
        light.x += (spot.x - light.x) * follow;
        light.y += (spot.y - light.y) * follow;
        if (Math.abs(goal - light.power) > 0.01 || Math.hypot(spot.x - light.x, spot.y - light.y) * zoom > 1) moving = true;
      }
      lights.splice(0, lights.length, ...lights.filter((l) => l.color === current || l.power > 0.01));

      g.fillStyle = NIGHT;
      g.fillRect(0, 0, w, h);
      const reach = Math.max(w, h);
      glow(g, w * 0.08, h * 1.08, reach * 0.62, "#3b5bff", 0.15);
      for (const light of lights) glow(g, light.x * zoom + tx, light.y * zoom + ty, reach * 0.6, light.color, 0.27 * light.power);
      dust(g, w, h, camera, { x: camera.x - speed.x, y: camera.y - speed.y });
      // The edges are darker, so the eye stays in the middle.
      const shade = g.createRadialGradient(w / 2, h / 2, reach * 0.35, w / 2, h / 2, reach * 0.75);
      shade.addColorStop(0, withAlpha(NIGHT, 0));
      shade.addColorStop(1, withAlpha(NIGHT, 0.7));
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
      if (moving) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    const start = () => {
      if (raf >= 0) raf ||= requestAnimationFrame(frame);
    };
    wake.current = start;

    const watcher = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = { w, h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      cancelAnimationFrame(raf);
      frame(performance.now()); // at once, or the canvas is blank for one frame
    });
    watcher.observe(canvas);
    const leaveCamera = viewportStore.subscribe((state, old) => state.transform !== old.transform && start());
    const leaveNodes = nodesStore.subscribe(start);
    return () => {
      cancelAnimationFrame(raf);
      raf = -1; // nothing may wake it again
      watcher.disconnect();
      leaveCamera();
      leaveNodes();
    };
  }, [viewportStore, nodesStore]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 -z-10 size-full" />;
}
