import type { IconName } from "../components/flow/icons";

/**
 * Every diagram is a window into the same night, whatever theme the page has: that way lights can glow.
 * The colours of text and panels inside it are the "night" block in index.css.
 */
export const NIGHT = "#070b16";
export const NIGHT_PLATE = "#0d1628";
/** A line that nothing has used yet. */
export const NIGHT_LINE = "#4a6196";

/** What a part does decides its colour, so a database looks the same in every lesson. Red and green are kept for bad and good. */
const FAMILIES: ReadonlyArray<readonly [color: string, icons: readonly IconName[]]> = [
  // people, and the screens they use
  ["#4cc9f0", ["phone", "users", "userPlus", "userMinus", "dashboard", "cart", "globe", "code", "user", "eye"]],
  // doors, guards and crossings
  ["#a78bfa", ["shield", "lock", "key", "split", "gauge", "network", "plug", "unplug", "cable", "upDown", "minimize", "badge", "signpost", "door", "scale"]],
  // where the work is done
  ["#60a5fa", ["server", "workflow", "settings", "box", "boxes", "factory", "activity", "brain", "bot", "tool", "cpu", "helm", "container", "cloud", "branch"]],
  // where things are kept
  ["#2dd4bf", ["database", "disk", "folder", "memory", "layers", "grid", "search", "json", "doc", "book", "bucket", "hash"]],
  // what is on its way to somebody
  ["#f472b6", ["partition", "mail", "message", "send", "bell", "radio", "link"]],
  // things you can hold, and money
  ["#fb923c", ["truck", "package", "card", "wallet", "bitcoin", "parking", "car", "bike"]],
  // speed, time and change
  ["#fde047", ["zap", "timer", "flame", "sparkles", "reset", "power", "trending", "chart", "temperature", "target", "flask", "bug"]],
];

const COLOR_OF = new Map(FAMILIES.flatMap(([color, icons]) => icons.map((icon) => [icon, color] as const)));

export const partColor = (icon: IconName): string => COLOR_OF.get(icon) ?? "#60a5fa";

/** How a part moves while it works. */
export type Motion = "blink" | "flow" | "spin" | "tick" | "swing" | "fly" | "drive" | "beat";
const MOTIONS: Partial<Record<IconName, Motion>> = {
  server: "blink",
  database: "blink",
  disk: "blink",
  memory: "blink",
  layers: "blink",
  boxes: "blink",
  grid: "blink",
  dashboard: "blink",
  partition: "blink",
  users: "blink",
  chart: "blink",
  factory: "blink",
  code: "blink",
  json: "blink",
  radio: "blink",
  split: "flow",
  network: "flow",
  workflow: "flow",
  cable: "flow",
  activity: "flow",
  trending: "flow",
  cpu: "blink",
  brain: "blink",
  bot: "blink",
  container: "blink",
  doc: "blink",
  book: "blink",
  bucket: "blink",
  branch: "flow",
  link: "flow",
  helm: "spin",
  settings: "spin",
  reset: "spin",
  sparkles: "spin",
  timer: "tick",
  bell: "swing",
  phone: "swing",
  key: "swing",
  signpost: "swing",
  scale: "swing",
  tool: "swing",
  mail: "fly",
  message: "fly",
  send: "fly",
  upDown: "fly",
  truck: "drive",
  cart: "drive",
  car: "drive",
  bike: "drive",
};
export const motionOf = (icon: IconName): Motion => MOTIONS[icon] ?? "beat";
