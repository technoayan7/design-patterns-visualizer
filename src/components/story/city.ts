import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { PRICE, type Beat, type Spot } from "../../story/chargedTwice";

/** The labels are normal HTML on top of the picture, so they stay sharp and readable. */
export type LabelId = Spot | "check" | "take";

export interface CityState {
  /** Rupees at the bank, shown as coins. */
  taken: number;
  /** The payment service is open, and the camera is close. */
  open: boolean;
  /** The missing check is in place. */
  fixed: boolean;
  mood: "calm" | "alarm" | "bright";
}

export interface City {
  set(state: CityState): void;
  /** Sends one message. `onArrive` is called when it gets there. */
  play(beat: Beat, onArrive: () => void): Promise<void>;
  /** Finishes everything that moves, at once, until `stop`. */
  hurry(): void;
  /** Takes messages off the road, and a coin that is still falling. Their promises stay open. */
  stop(): void;
  turn(by: number): void;
  destroy(): void;
}

const NIGHT = 0x0a1020;
const COLOR = { ground: 0x0c1426, road: 0x35609c, edge: 0x4cc9f0, phone: 0x1b2a4a, service: 0x14345a, bank: 0x2f2660, inner: 0x2b6199, coin: 0xffc857, ask: 0x7cc4ff, ok: 0x4ade9b, bad: 0xff5d73, town: 0x111c34 };
const FAR = { r: 11.4, h: 6.6, y: 0.35 };
const NEAR = { r: 7.6, h: 5, y: 0.45 };
const LID_Y = 0.16;

const smooth = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Goes a little too far and comes back, like something that lands. */
const bounce = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The same "random" number from 0 to 1 every time, so the town never changes. */
const chance = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

function paint(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A wall with rows of windows. Some people are asleep. */
const windows = (columns: number, rows: number, lit: number) =>
  paint(columns * 16, rows * 16, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, columns * 16, rows * 16);
    for (let i = 0; i < columns * rows; i++) {
      g.fillStyle = chance(i + columns * 31) < lit ? "#ffd98a" : "#1d3558";
      g.fillRect((i % columns) * 16 + 5, Math.floor(i / columns) * 16 + 4, 6, 8);
    }
  });

/** Builds the scene inside `host`. Throws when the browser can't draw 3D. */
export function createCity(host: HTMLElement, labels: Record<LabelId, HTMLElement | null>, onPick: (spot: Spot) => void): City {
  const renderer = new WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  canvas.className = "block size-full cursor-grab touch-pan-y";
  canvas.setAttribute("aria-hidden", "true"); // the labels and the text say the same
  host.prepend(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  scene.background = new Color(NIGHT);
  const fog = new Fog(NIGHT);
  scene.fog = fog;
  const camera = new PerspectiveCamera(30, 1, 0.1, 80);
  scene.add(new HemisphereLight(0x9fc0ff, COLOR.ground, 2.6));
  const moon = new DirectionalLight(0xdbe8ff, 2.4);
  moon.position.set(-4, 10, 5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  moon.shadow.normalBias = 0.03;
  scene.add(moon);

  // ——— Things ———
  const solid = (color: number, more = {}) => new MeshStandardMaterial({ color, roughness: 0.85, ...more });
  const lines = (geometry: BoxGeometry, color: number) => new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({ color, transparent: true, opacity: 0.8 }));

  function block(size: [number, number, number], color: number, parent: Group, at: [number, number, number], wall?: CanvasTexture) {
    const geometry = new BoxGeometry(...size).translate(0, size[1] / 2, 0);
    const roof = solid(color, { transparent: true });
    const side = wall ? solid(color, { transparent: true, emissive: 0xffffff, emissiveMap: wall }) : roof;
    const mesh = new Mesh(geometry, [side, side, roof, roof, side, side]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(...at);
    const edges = lines(geometry, COLOR.edge);
    mesh.add(edges);
    parent.add(mesh);
    return { mesh, edges: edges.material, faces: [side, roof] };
  }

  const ground = new Mesh(new PlaneGeometry(90, 90).rotateX(-Math.PI / 2), solid(COLOR.ground, { roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  const spots: Record<Spot, Group> = { phone: new Group(), service: new Group(), bank: new Group() };
  scene.add(spots.phone, spots.service, spots.bank);
  block([1.05, 0.18, 1.8], COLOR.phone, spots.phone, [0, 0, 0]);
  const screen = new Mesh(new BoxGeometry(0.86, 0.04, 1.5), solid(0x7cc4ff, { emissive: 0x2b6fae }));
  screen.position.y = 0.2;
  spots.phone.add(screen);
  block([2.2, LID_Y, 2.2], COLOR.service, spots.service, [0, 0, 0]);
  const [serviceWall, bankWall] = [windows(5, 3, 0.75), windows(5, 2, 0.8)];
  const lid = block([2.2, 1.35, 2.2], COLOR.service, spots.service, [0, LID_Y, 0], serviceWall);
  block([0.72, 0.5, 0.95], COLOR.inner, spots.service, [0.5, LID_Y, 0]);
  const check = block([0.72, 0.5, 0.95], COLOR.ok, spots.service, [-0.5, LID_Y, 0]);
  check.mesh.visible = false;
  const hole = lines(new BoxGeometry(0.72, 0.5, 0.95), COLOR.bad);
  hole.position.set(-0.5, LID_Y + 0.25, 0);
  hole.visible = false;
  spots.service.add(hole);
  const vault = block([1.9, 0.8, 1.9], COLOR.bank, spots.bank, [0, 0, 0], bankWall);

  const roads = [0, 1].map(() => {
    const road = new Mesh(new BoxGeometry(0.1, 0.02, 1), solid(COLOR.road, { emissive: COLOR.road, emissiveIntensity: 0.8 }));
    scene.add(road);
    return road;
  });

  // ——— The town around it ———
  const PLOTS = 15;
  function houses(rows: number) {
    const wall = windows(4, rows, 0.42);
    wall.magFilter = NearestFilter;
    const side = solid(COLOR.town, { emissive: 0xffffff, emissiveMap: wall, emissiveIntensity: 0.3 });
    const roof = solid(COLOR.town);
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [side, side, roof, roof, side, side], PLOTS * PLOTS);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, side, wall };
  }
  const tall = houses(5);
  const low = houses(1);

  const view = { yaw: 0.5, ...FAR };

  /** Puts everything in place: side by side on a wide stage, one behind the other on a narrow one. */
  function place(narrow: boolean) {
    const [x, z] = narrow ? [1.8, -3.2] : [3.8, -1.35];
    spots.phone.position.set(-x, 0, -z);
    spots.bank.position.set(x, 0, z);
    const length = Math.hypot(x, z);
    roads.forEach((road, i) => {
      road.position.set((i ? x : -x) / 2, 0.01, (i ? z : -z) / 2);
      road.rotation.y = Math.atan2(x, z);
      road.scale.z = length;
    });
    tall.mesh.count = low.mesh.count = 0;
    for (let i = 0; i < PLOTS * PLOTS; i++) {
      const px = ((i % PLOTS) - (PLOTS - 1) / 2) * 2.3 + chance(i) * 0.5;
      const pz = (Math.floor(i / PLOTS) - (PLOTS - 1) / 2) * 2.3 + chance(i + 500) * 0.5;
      const along = Math.min(1, Math.max(-1, (px * x + pz * z) / length ** 2));
      if (Math.hypot(px - along * x, pz - along * z) < 2.9) continue; // keep the street free
      // Low houses in front, so nothing hides the story. Tall ones behind it.
      const behind = -(px * Math.sin(0.5) + pz * Math.cos(0.5));
      const { mesh } = behind > 0 ? tall : low;
      const height = behind > 0 ? 0.9 + chance(i + 900) * Math.min(2.6, behind * 0.4) : 0.32 + chance(i + 900) * 0.12;
      const width = 1.1 + chance(i + 300) * 0.6;
      mesh.setMatrixAt(mesh.count++, new Matrix4().compose(new Vector3(px, 0, pz), new Quaternion(), new Vector3(width, height, width)));
    }
    tall.mesh.instanceMatrix.needsUpdate = low.mesh.instanceMatrix.needsUpdate = true;
  }

  // ——— Movement ———
  let state: CityState = { taken: 0, open: false, fixed: false, mood: "calm" };
  interface Tween { start: number | null; ms: number; step: (t: number) => void; done: () => void; message: boolean }
  const tweens = new Set<Tween>();
  let fast = false;
  let raf = 0;
  /** Draws only when something changes, which saves battery. */
  const wake = () => (raf ||= requestAnimationFrame(frame));
  const move = (ms: number, step: (t: number) => void, message = false) =>
    new Promise<void>((done) => {
      wake();
      if (fast) {
        step(1);
        done();
      } else tweens.add({ start: null, ms, step, done, message });
    });

  const toScreen = new Vector3();
  const LABEL_AT: Record<LabelId, [Spot, number, number, number, below?: boolean]> = {
    phone: ["phone", 0, 0.3, 0],
    service: ["service", 0, 1.6, 0],
    bank: ["bank", 0, 0.9, 0],
    check: ["service", -0.75, 0.9, -0.3],
    take: ["service", 0.75, 0.1, 0.75, true],
  };
  const coins: Mesh[] = [];

  function frame(now: number) {
    raf = 0;
    for (const tween of tweens) {
      tween.start ??= now;
      const t = Math.min(1, (now - tween.start) / tween.ms);
      tween.step(t);
      if (t < 1) continue;
      tweens.delete(tween);
      tween.done();
    }
    const fit = camera.aspect < 1.15 ? Math.max(1.4, 1.55 / camera.aspect) : Math.max(1, 1.65 / camera.aspect);
    camera.position.set(Math.sin(view.yaw) * view.r * fit, view.h * fit, Math.cos(view.yaw) * view.r * fit);
    camera.lookAt(0, view.y - 0.1, 0);
    [fog.near, fog.far] = [13 * fit, 30 * fit];
    renderer.render(scene, camera);

    const { clientWidth: width, clientHeight: height } = host;
    const placed: Array<{ left: number; top: number; right: number }> = [];
    for (const [id, [spot, x, y, z, below]] of Object.entries(LABEL_AT)) {
      const el = labels[id as LabelId];
      if (!el) continue;
      const rise = id === "bank" ? coins.length * 0.22 : 0;
      toScreen.set(x, y + rise, z).add(spots[spot].position).project(camera);
      const left = Math.min(width - el.offsetWidth - 8, Math.max(8, ((toScreen.x + 1) / 2) * width - el.offsetWidth / 2));
      let top = ((1 - toScreen.y) / 2) * height + (below ? 8 : -el.offsetHeight - 6);
      if ((id === "check" || id === "take") === state.open) {
        // On a small screen, a label moves up when another one is in its place.
        const right = left + el.offsetWidth;
        for (const other of placed) {
          if (left < other.right + 4 && other.left < right + 4 && Math.abs(top - other.top) < el.offsetHeight + 4) top = other.top - el.offsetHeight - 4;
        }
        placed.push({ left, top, right });
      }
      el.style.transform = `translate(${left}px, ${Math.max(8, top)}px)`;
    }
    if (tweens.size > 0) wake();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    place(camera.aspect < 1.15);
    wake();
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  canvas.addEventListener("webglcontextrestored", wake);

  // ——— Messages and money ———
  const glow = paint(64, 64, (g) => {
    const light = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    light.addColorStop(0, "rgba(255,255,255,.9)");
    light.addColorStop(0.35, "rgba(255,255,255,.28)");
    light.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = light;
    g.fillRect(0, 0, 64, 64);
  });
  const ball = new SphereGeometry(0.2, 24, 16);
  const coinShape = new CylinderGeometry(0.5, 0.5, 0.2, 48);
  const coinMetal = solid(COLOR.coin, { roughness: 0.4, emissive: 0x6b4a10 });
  let onRoad: Group | null = null;

  const coinY = (i: number) => 0.92 + i * 0.22;
  function addCoin() {
    const coin = new Mesh(coinShape, coinMetal);
    coin.castShadow = coin.receiveShadow = true;
    coin.position.y = coinY(coins.length);
    coins.push(coin);
    spots.bank.add(coin);
    return coin;
  }

  const TRAIL = 6;
  async function play(beat: Beat, onArrive: () => void) {
    const color = COLOR[beat.tone];
    const message = new Group();
    const balls = Array.from({ length: TRAIL }, (_, i) => {
      const mesh = new Mesh(ball, solid(color, { emissive: color, emissiveIntensity: 0.8, transparent: true, opacity: 1 - i * 0.16 }));
      mesh.scale.setScalar(1 - i * 0.13);
      return mesh;
    });
    const halo = new Sprite(new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(1.8);
    message.add(...balls, halo);
    onRoad = message;
    scene.add(message);

    const [from, to] = [spots[beat.from].position, spots[beat.to].position];
    const end = beat.lost ? 0.5 : 1;
    await move(1100 * end, (t) => {
      balls.forEach((mesh, i) => {
        const way = smooth(Math.max(0, t - i * 0.035)) * end;
        mesh.position.lerpVectors(from, to, way).setY(0.5 + Math.sin(way * Math.PI) * 1.6);
      });
      halo.position.copy(balls[0].position);
    }, true);
    if (beat.lost) {
      await move(500, (t) => {
        message.position.y = -t * 0.9;
        balls.forEach((mesh, i) => (mesh.material.opacity = (1 - i * 0.16) * (1 - t)));
        halo.material.opacity = 1 - t;
      }, true);
    }
    clearRoad();
    if (beat.taken > coins.length * PRICE) {
      const coin = addCoin();
      const y = coin.position.y;
      await move(420, (t) => (coin.position.y = y + (1 - bounce(t)) * 1.1), true);
    }
    onArrive();
    wake();
  }

  function clearRoad() {
    onRoad?.traverse((part) => {
      if (part instanceof Mesh || part instanceof Sprite) part.material.dispose();
    });
    onRoad?.removeFromParent();
    onRoad = null;
  }

  // ——— State ———
  let first = true;
  function set(next: CityState) {
    const before = state;
    state = next;
    const wasFast = fast;
    fast ||= first; // the first picture is simply there
    first = false;
    while (coins.length * PRICE > next.taken) coins.pop()!.removeFromParent();
    while (coins.length * PRICE < next.taken) addCoin();
    if (next.open !== before.open) {
      const [from, y, opacity] = [{ ...view }, lid.mesh.position.y, lid.edges.opacity / 0.8];
      const goal = next.open ? NEAR : FAR;
      lid.mesh.visible = true;
      lid.mesh.castShadow = !next.open;
      void move(1200, (t) => {
        const s = smooth(t);
        for (const key of ["r", "h", "y"] as const) view[key] = mix(from[key], goal[key], s);
        lid.mesh.position.y = mix(y, next.open ? 3.2 : LID_Y, s);
        const seen = mix(opacity, next.open ? 0 : 1, s);
        lid.faces.forEach((face) => (face.opacity = seen));
        lid.edges.opacity = seen * 0.8;
        if (t === 1) lid.mesh.visible = !next.open;
      });
    }
    if (next.fixed && !before.fixed) {
      void move(700, (t) => (check.mesh.position.y = LID_Y + (1 - bounce(t)) * 1.8));
    }
    check.mesh.visible = next.fixed;
    hole.visible = next.open && !next.fixed;
    vault.edges.color.set(next.mood === "alarm" ? COLOR.bad : COLOR.edge);
    if (next.mood !== before.mood) {
      // When all is well, the whole town switches on its lights.
      const from = tall.side.emissiveIntensity;
      void move(1600, (t) => (tall.side.emissiveIntensity = low.side.emissiveIntensity = mix(from, next.mood === "bright" ? 1.1 : 0.3, t)));
    }
    fast = wasFast;
    wake();
  }

  // ——— Turning the scene, and picking a building ———
  const turnTo = (yaw: number) => Math.min(1.1, Math.max(-0.4, yaw));
  let drag: { x: number; yaw: number; moved: boolean } | null = null;
  const down = (e: PointerEvent) => {
    drag = { x: e.clientX, yaw: view.yaw, moved: false };
    canvas.setPointerCapture(e.pointerId);
  };
  const dragged = (e: PointerEvent) => {
    if (!drag) return;
    drag.moved ||= Math.abs(e.clientX - drag.x) > 5;
    if (!drag.moved) return;
    view.yaw = turnTo(drag.yaw - (e.clientX - drag.x) * 0.005);
    wake();
  };
  const up = (e: PointerEvent) => {
    if (drag && !drag.moved) {
      const box = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      const spot = (Object.keys(spots) as Spot[]).find((s) => ray.intersectObject(spots[s]).length > 0);
      if (spot) onPick(spot);
    }
    drag = null;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", dragged);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", () => (drag = null));

  return {
    set,
    play,
    hurry() {
      fast = true;
      const waiting = [...tweens];
      tweens.clear();
      for (const tween of waiting) {
        tween.step(1);
        tween.done();
      }
      wake();
    },
    stop() {
      fast = false;
      for (const tween of tweens) if (tween.message) tweens.delete(tween);
      clearRoad();
      while (coins.length * PRICE > state.taken) coins.pop()!.removeFromParent();
      wake();
    },
    turn(by) {
      const from = view.yaw;
      void move(400, (t) => (view.yaw = mix(from, turnTo(from + by), smooth(t))));
    },
    destroy() {
      cancelAnimationFrame(raf);
      raf = -1; // nothing may start the drawing again
      watcher.disconnect();
      clearRoad();
      scene.traverse((part) => {
        if (!(part instanceof Mesh || part instanceof LineSegments)) return;
        part.geometry.dispose();
        for (const material of [part.material].flat()) material.dispose();
      });
      for (const texture of [glow, tall.wall, low.wall, serviceWall, bankWall]) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
