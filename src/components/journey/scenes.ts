import { BORN, clamp, ease, type ChapterId, type Clock, type Stop } from "../../journey/foodOrder";
import { withAlpha } from "../../lib/theme";
import { DIM, GOLD, GREEN, NIGHT, PLATE, RED, SOFT, WHITE, at, disc, glow, pizza, plate, ring, tick, write, type Pen } from "./pen";
import type { Shape } from "./world";

/** One moment of the journey. `since`: seconds since a chapter began, below zero before it. */
export interface Moment {
  g: Pen;
  t: number;
  since: (id: ChapterId) => number;
}

export const momentOf = (g: Pen, clock: Clock, t: number): Moment => ({ g, t, since: (id) => t - clock.startOf(id) });

/** 0 before `from`, 1 after `to`, smooth in between. */
const between = (s: number, from: number, to: number) => ease((s - from) / (to - from));
/** Rises, stays, and falls again. */
const during = (s: number, from: number, to: number, soft = 0.4) => Math.min(between(s, from, from + soft), 1 - between(s, to - soft, to));
/** Jumps a little too far and comes back, like something that lands. */
const pop = (p: number) => {
  const t = clamp(p) - 1;
  return 1 + 2.7 * t ** 3 + 1.7 * t ** 2;
};
const wave = (t: number, speed: number, shift = 0) => Math.sin(t * speed + shift);

export const COLOR: Record<Stop, string> = { phone: "#4cc9f0", gate: "#a78bfa", service: "#60a5fa", db: "#2dd4bf", queue: "#f472b6", kitchen: "#fb923c", live: "#22d3ee" };
export const NAME: Record<Stop, string> = { phone: "Your phone", gate: "API gateway", service: "Order service", db: "Database", queue: "Queue", kitchen: "Kitchen", live: "Live updates" };
/** Where each part's name goes, seen from its middle. Not in the way of a line that comes from above. */
export const NAME_AT: Record<Shape, Record<Stop, [x: number, y: number]>> = {
  wide: { phone: [0, -256], gate: [0, -186], service: [0, -190], db: [0, -190], queue: [-128, -114], kitchen: [0, -184], live: [0, -176] },
  tall: { phone: [0, -256], gate: [0, -186], service: [-150, -190], db: [0, -190], queue: [-128, -114], kitchen: [0, -184], live: [-60, -176] },
};

function phone({ g, t, since }: Moment) {
  const color = COLOR.phone;
  const tapped = since("tap") - 3.2;
  const answered = since("answer") - 2.8;
  const cooking = since("news") - 4.8;
  const ping = Math.max(during(answered, 0, 1.6, 0.3), during(cooking, 0, 1.6, 0.3));

  plate(g, -112, -226, 224, 452, 36, color, 0.35 + 0.65 * Math.max(ping, during(tapped, 0, 1.4)));
  g.beginPath();
  g.roundRect(-102, -216, 204, 432, 28);
  g.fillStyle = "#0a1222";
  g.fill();
  g.beginPath();
  g.roundRect(-30, -204, 60, 14, 7);
  g.fillStyle = "#1b2947";
  g.fill();

  // The menu, until the pizza becomes a light.
  const menu = 1 - between(tapped, 0.5, 1.1);
  at(g, 0, 0, 1, menu, () => {
    write(g, "Margherita", 0, 48, 22);
    write(g, "₹299", 0, 76, 17, SOFT, 500);
    const pressed = 1 - 0.07 * during(tapped, -0.1, 0.35, 0.14);
    at(g, 0, 142, pressed, 1, () => {
      glow(g, 0, 0, 120, GOLD, 0.18 + 0.1 * wave(t, 3));
      g.beginPath();
      g.roundRect(-78, -26, 156, 52, 26);
      g.fillStyle = GOLD;
      g.fill();
      write(g, "Order", 0, 1, 20, "#1c1304", 700);
    });
  });
  // The finger.
  const finger = during(since("tap"), 2.2, 3.9, 0.7);
  at(g, 34, 150 + 34 * (1 - finger), 1, finger, () => {
    disc(g, 0, 0, 19, "rgb(255 255 255 / 0.28)");
    ring(g, 0, 0, 19, "rgb(255 255 255 / 0.75)", 2);
  });
  if (tapped > 0 && tapped < 0.8) ring(g, 0, 142, 40 + tapped * 110, withAlpha(GOLD, 0.8 - tapped), 3);

  const shrink = ease((tapped - 0.3) / (BORN - 3.5));
  if (shrink < 1) {
    glow(g, 0, -66 * (1 - shrink), 130, GOLD, 0.22 + 0.7 * shrink);
    pizza(g, 0, -66 * (1 - shrink), 68 * (1 - shrink), 1, t * 0.02 + shrink * 0.6);
  }

  // After that: one ring, and one line about where the order is.
  const news: Array<[from: number, to: number, words: string, more: string]> = [
    [tapped - 1.2, answered, "Sending…", "Order 52"],
    [answered, cooking, "Order received", "Order 52"],
    [cooking, -1, "In the oven", "Ready in 12 min"],
  ];
  for (const [i, [s, next, words, more]] of news.entries()) {
    const alpha = Math.min(between(s, 0, 0.45), 1 - between(next, -0.05, 0.3));
    at(g, 0, 12 * (1 - between(s, 0, 0.5)), 1, alpha, () => {
      const tint = i === 0 ? color : i === 1 ? GREEN : GOLD;
      glow(g, 0, -50, 120, tint, 0.22);
      ring(g, 0, -50, 52, withAlpha(tint, 0.2), 5);
      if (i === 0) ring(g, 0, -50, 52, tint, 5, t * 0.8, t * 0.8 + 0.25);
      if (i === 1) {
        ring(g, 0, -50, 52, tint, 5, 0, between(s, 0, 0.7));
        tick(g, 0, -50, 42, tint, clamp((s - 0.4) / 0.5));
      }
      if (i === 2) {
        ring(g, 0, -50, 52, tint, 5, 0, 0.35 * between(s, 0.2, 1.4));
        pizza(g, 0, -50, 36, 1, t * 0.03);
      }
      write(g, words, 0, 42, 22);
      write(g, more, 0, 72, 16, SOFT, 500);
    });
  }
}

function gate({ g, t, since }: Moment) {
  const color = COLOR.gate;
  const s = since("gate");
  const check = during(s, 1.7, 4.2);
  const passed = during(s, 3.9, 5.2);
  const tint = passed > 0.5 ? GREEN : color;
  glow(g, 0, 0, 230, tint, 0.16 + 0.25 * check + 0.3 * passed);
  disc(g, 0, 0, 122, withAlpha(NIGHT, 0.55));
  ring(g, 0, 0, 128, withAlpha(tint, 0.28), 2);
  // Rings that turn against each other, faster while they check.
  for (const [i, r] of [128, 112, 96].entries()) {
    const spin = (i % 2 ? -1 : 1) * (t * 0.05 + ease((s - 1.5) / 3) * 0.6) + i * 0.17;
    for (let k = 0; k < 3; k++) ring(g, 0, 0, r, withAlpha(tint, 0.95 - i * 0.22), 5 - i, spin + k / 3, spin + k / 3 + 0.2 - i * 0.03);
  }
  // The scan goes up and down over the light.
  if (check > 0) {
    const y = wave(s, 4.2) * 72;
    g.save();
    g.beginPath();
    g.arc(0, 0, 90, 0, Math.PI * 2);
    g.clip();
    g.globalAlpha *= check;
    const band = g.createLinearGradient(0, y - 34, 0, y + 34);
    band.addColorStop(0, withAlpha(tint, 0));
    band.addColorStop(0.5, withAlpha(tint, 0.4));
    band.addColorStop(1, withAlpha(tint, 0));
    g.fillStyle = band;
    g.fillRect(-90, y - 34, 180, 68);
    g.fillStyle = WHITE;
    g.fillRect(-90, y - 1, 180, 2);
    g.restore();
  }
  // Someone sends far too many: they burst at the door.
  for (let k = 0; k < 7; k++) {
    const go = s - 4.9 - k * 0.26;
    if (go < 0 || go > 1.1) continue;
    const angle = 0.6 + (k % 3) * 0.035;
    const far = 128 + 190 * (1 - clamp(go / 0.55));
    const [x, y] = [Math.cos(angle * Math.PI * 2) * far, Math.sin(angle * Math.PI * 2) * far];
    if (go < 0.55) {
      glow(g, x, y, 30, RED, 0.9);
      disc(g, x, y, 6, RED);
    } else {
      ring(g, x, y, 8 + (go - 0.55) * 60, withAlpha(RED, 1.1 - go), 3);
      glow(g, x, y, 60, RED, 1.1 - go);
    }
  }
  const checks: Array<[string, number]> = [["We know you", 2.6], ["Not too many", 3.4]];
  for (const [i, [words, when]] of checks.entries()) {
    at(g, i ? 118 : -118, 184, pop((s - when + 0.4) / 0.5), clamp((s - when + 0.4) * 4) * (1 - between(since("service"), 0.6, 1.4)), () => {
      plate(g, -106, -23, 212, 46, 23, GREEN, 0.3);
      tick(g, -78, 0, 20, GREEN, clamp((s - when) / 0.4));
      write(g, words, 12, 1, 19, WHITE, 500);
    });
  }
}

const COPIES = [0.86, 0.22, 0.64];
function service({ g, t, since }: Moment) {
  const color = COLOR.service;
  const s = since("service");
  glow(g, 0, 0, 280, color, 0.14);
  const compare = during(s, 1.4, 3.1);
  const chosen = between(s, 2.9, 3.3);
  COPIES.forEach((usual, i) => {
    const mine = i === 1;
    const looked = during(s, 1.4 + i * 0.4, 2.1 + i * 0.4, 0.2);
    const load = clamp(usual + 0.03 * wave(t, 1.7, i * 2) + (mine ? 0.16 * between(s, 3.8, 4.8) : 0));
    const busy = load > 0.75 ? RED : load > 0.5 ? GOLD : GREEN;
    const power = mine ? Math.max(looked * 0.6, chosen * (0.75 + 0.25 * wave(t, 3))) : looked * 0.6;
    // A line runs behind the cards, so a pale card still needs a solid back.
    g.beginPath();
    g.roundRect(-136, (i - 1) * 108 - 44, 272, 88, 18);
    g.fillStyle = NIGHT;
    g.fill();
    at(g, 0, (i - 1) * 108, mine ? 1 + 0.05 * chosen : 1, 1 - (mine ? 0 : 0.45 * chosen), () => {
      plate(g, -136, -44, 272, 88, 18, mine && chosen > 0 ? GOLD : color, power);
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.roundRect(-116, -22 + k * 16, 38, 11, 4);
        g.fillStyle = withAlpha(color, 0.3);
        g.fill();
        disc(g, -109, -16.5 + k * 16, 2.6, (t * 3 + k + i) % 3 < 1.6 ? busy : DIM);
      }
      write(g, `Copy ${i + 1}`, -62, -14, 19, WHITE, 600, "left");
      write(g, load > 0.75 ? "very busy" : load > 0.5 ? "busy" : "free", 116, -14, 17, busy, 500, "right");
      g.beginPath();
      g.roundRect(-62, 10, 178, 10, 5);
      g.fillStyle = DIM;
      g.fill();
      g.beginPath();
      g.roundRect(-62, 10, 178 * load * (0.7 + 0.3 * Math.max(looked, 1 - compare)), 10, 5);
      g.fillStyle = busy;
      g.fill();
    });
  });
}

function db({ g, t, since }: Moment) {
  const color = COLOR.db;
  const s = since("save");
  const land = between(s, 1.6, 2.5);
  const saved = s - 2.5;
  glow(g, 0, 20, 260, color, 0.16 + 0.3 * during(saved, -0.1, 1.4));
  const slab = (y: number, text: string, tint: string, power: number) => {
    const [rx, ry, h] = [142, 34, 52];
    g.beginPath();
    g.ellipse(0, y, rx, ry, 0, Math.PI, 0, true);
    g.lineTo(rx, y - h);
    g.ellipse(0, y - h, rx, ry, 0, 0, Math.PI);
    g.closePath();
    const side = g.createLinearGradient(-rx, 0, rx, 0);
    side.addColorStop(0, withAlpha(tint, 0.34));
    side.addColorStop(0.35, withAlpha(tint, 0.12));
    side.addColorStop(1, withAlpha(tint, 0.3));
    g.fillStyle = PLATE;
    g.fill();
    g.fillStyle = side;
    g.fill();
    g.strokeStyle = withAlpha(tint, 0.5 + 0.5 * power);
    g.lineWidth = 1.8;
    g.stroke();
    g.beginPath();
    g.ellipse(0, y - h, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = "#12203a";
    g.fill();
    g.fillStyle = withAlpha(tint, 0.14 + 0.3 * power);
    g.fill();
    g.stroke();
    write(g, text, 0, y - 1, 19, WHITE, 600);
  };
  slab(138, "Order 50", color, 0);
  slab(80, "Order 51", color, 0);
  // Yours comes down and becomes part of the stack.
  if (land > 0) {
    const y = 22 - 120 * (1 - land) - 5 * Math.abs(wave(clamp(saved / 0.5), Math.PI)) * (saved < 0.5 ? 1 : 0);
    at(g, 0, 0, 1, clamp(land * 3), () => slab(y, "Order 52", GOLD, 0.4 + 0.6 * during(saved, 0, 2)));
  }
  if (saved > 0 && saved < 1.2) {
    for (const wait of [0, 0.25]) {
      const p = clamp((saved - wait) / 0.9);
      g.beginPath();
      g.ellipse(0, 30, 142 + 90 * p, 34 + 26 * p, 0, 0, Math.PI * 2);
      g.strokeStyle = withAlpha(color, (1 - p) * 0.8);
      g.lineWidth = 3;
      g.stroke();
    }
  }
  at(g, 0, -108 + 3 * wave(t, 2), pop((saved - 0.3) / 0.5), clamp((saved - 0.3) * 4), () => {
    plate(g, -72, -23, 144, 46, 23, GREEN, 0.4);
    tick(g, -42, 0, 20, GREEN, clamp((saved - 0.5) / 0.4));
    write(g, "Saved", 14, 1, 19, WHITE, 500);
  });
}

function ticket(g: Pen, x: number, y: number, name: number, scale = 1, alpha = 1) {
  const mine = name === 52;
  const tint = mine ? GOLD : COLOR.queue;
  at(g, x, y, scale, alpha, () => {
    if (mine) glow(g, 0, 0, 90, GOLD, 0.35);
    plate(g, -35, -44, 70, 88, 12, tint, mine ? 0.9 : 0.15);
    pizza(g, 0, -14, 17, 1, name * 0.13);
    write(g, `${name}`, 0, 23, 19, mine ? WHITE : SOFT);
  });
}

/** Where a ticket is on the belt: 0 is next to go. */
const slot = (place: number) => 118 - place * 86;

function queue({ g, t, since }: Moment) {
  const color = COLOR.queue;
  const [note, answer, dark, cook, news] = (["note", "answer", "dark", "cook", "news"] as const).map(since);
  const off = dark > 0;
  glow(g, 0, 0, 280, color, 0.15);
  plate(g, -196, -86, 392, 172, 30, color, 0.15 + 0.5 * during(note, 2.6, 4.4));
  // The belt runs while tickets can move.
  const stopped = off && cook < 1;
  g.save();
  g.beginPath();
  g.roundRect(-196, -86, 392, 172, 30);
  g.clip();
  g.strokeStyle = withAlpha(color, stopped ? 0.18 : 0.4);
  g.lineWidth = 3;
  const run = stopped ? 0 : (t * 26) % 26;
  for (let x = -210 + run; x < 210; x += 26) {
    g.beginPath();
    g.moveTo(x, 58);
    g.lineTo(x + 7, 65);
    g.lineTo(x, 72);
    g.stroke();
  }
  // 50 and 51 leave while the camera is away; new ones only pile up when the kitchen is dark.
  const left = between(answer, 1.2, 1.9) + between(answer, 2.6, 3.3);
  const gone = between(cook, 1.7, 2.3);
  const spots: Array<[number, number, number]> = [
    [50, 0 - left, 1],
    [51, 1 - left, 1],
    [52, 2 - left - gone, between(note, 2.5, 3)],
    ...(off ? [53, 54, 55].map((name, i): [number, number, number] => [name, 1 + i - gone - between(cook, 5, 5.6) - between(news, 0, 0.8), between(dark, 5.3 + i * 0.9, 5.8 + i * 0.9)]) : []),
  ];
  for (const [name, place, come] of spots) {
    if (place < -1.2 || come <= 0) continue;
    ticket(g, slot(place), -14 - 70 * (1 - come), name, 0.7 + 0.3 * pop(come), Math.min(clamp(come * 2), clamp(1 + place * 1.4)));
  }
  g.restore();
  const waiting = spots.filter(([, place, come]) => place > -0.5 && come > 0.5).length;
  write(g, waiting === 0 ? "Empty" : `${waiting} waiting`, 0, 118, 20, stopped && waiting > 1 ? GOLD : SOFT, 500);
}

function kitchen({ g, t, since }: Moment) {
  const color = COLOR.kitchen;
  const [dark, cook] = [since("dark"), since("cook")];
  // The light flickers before it goes out, and again when it comes back.
  const flicker = Math.sin(t * 47) * Math.sin(t * 31) > 0 ? 1 : 0.15;
  let power = 1;
  if (dark > 2.3) power = dark < 3.1 ? flicker : 0;
  if (cook > 0.9) power = dark > 0 && cook < 1.5 ? flicker : 1;
  const arrived = cook - 3.6;
  const made = clamp(arrived / 4);
  const heat = power * (0.35 + 0.65 * during(arrived, 0, 5.2) + 0.06 * wave(t, 6));

  glow(g, 0, 0, 300, color, 0.42 * heat);
  disc(g, 0, 0, 134, PLATE);
  const inside = g.createRadialGradient(0, 40, 10, 0, 0, 134);
  inside.addColorStop(0, withAlpha(color, 0.42 * heat));
  inside.addColorStop(1, withAlpha(color, 0.03));
  g.fillStyle = inside;
  g.beginPath();
  g.arc(0, 0, 134, 0, Math.PI * 2);
  g.fill();
  ring(g, 0, 0, 134, power > 0.5 ? withAlpha(color, 0.55) : DIM, 3);
  for (let k = 0; k < 36; k++) ring(g, 0, 0, 148, power > 0.5 && (k / 36 + t * 0.12) % 1 < 0.55 ? withAlpha(color, 0.65) : DIM, 4, k / 36, k / 36 + 0.011);
  // Sparks go up while it bakes.
  if (power > 0.5) {
    for (let k = 0; k < 16; k++) {
      const p = (t * (0.28 + (k % 5) * 0.05) + k * 0.37) % 1;
      const x = Math.sin(k * 12.9) * 84 + wave(t, 2, k) * 8;
      glow(g, x, 92 - p * 200, 9, k % 3 ? color : GOLD, Math.sin(p * Math.PI) * heat * 0.8);
    }
  }
  if (arrived > 0) {
    ring(g, 0, 0, 114, withAlpha(GOLD, 0.16), 8);
    ring(g, 0, 0, 114, GOLD, 8, 0, made);
    glow(g, Math.cos((made - 0.25) * Math.PI * 2) * 114, Math.sin((made - 0.25) * Math.PI * 2) * 114, 34, GOLD, made < 1 ? 1 : 0);
    pizza(g, 0, 0, 84, made, t * 0.025);
  } else {
    write(g, power > 0.5 ? "Waiting for" : "No power", 0, power > 0.5 ? -13 : 0, 21, power > 0.5 ? SOFT : RED, 600);
    if (power > 0.5) write(g, "the next ticket", 0, 15, 21, SOFT, 600);
  }
}

function live({ g, t, since }: Moment) {
  const color = COLOR.live;
  const s = since("news");
  const busy = during(s, 1.8, 4.6);
  glow(g, 0, 0, 240, color, 0.18 + 0.3 * busy);
  for (let k = 0; k < 4; k++) {
    const p = (t * 0.32 + k / 4) % 1;
    ring(g, 0, 0, 56 + p * 96, withAlpha(color, (1 - p) * (0.35 + 0.6 * busy)), 2.5);
  }
  disc(g, 0, 0, 58, PLATE);
  ring(g, 0, 0, 58, color, 2);
  // A heartbeat: the line is open.
  g.beginPath();
  for (let x = -36; x <= 36; x += 1.5) {
    const beat = Math.exp(-(((x + 60 - ((t * 60) % 120)) / 9) ** 2));
    const y = -beat * 26 * Math.sin(x * 0.55);
    if (x === -36) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.strokeStyle = WHITE;
  g.lineWidth = 3;
  g.stroke();
  write(g, "Line is open", 0, 186, 20, SOFT, 500);
}

export const SCENES: Record<Stop, (moment: Moment) => void> = { phone, gate, service, db, queue, kitchen, live };
