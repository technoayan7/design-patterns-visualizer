import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const MODES = ["start", "end"] as const;

function addDevices(s: Scene, playing: boolean): void {
  s.uml("lights", 0, 0, {
    title: "Lights",
    stereotype: "class",
    icon: "zap",
    props: [{ key: "brightness", value: playing ? "20%" : "100%" }],
    methods: ["dim()", "on()"],
  });
  s.uml("tv", 0, 0, {
    title: "TV",
    stereotype: "class",
    icon: "dashboard",
    props: [{ key: "power", value: playing ? "on" : "off" }],
    methods: ["on()", "off()"],
  });
  s.uml("sound", 0, 0, {
    title: "SoundSystem",
    stereotype: "class",
    icon: "radio",
    props: [{ key: "volume", value: playing ? "30" : "0" }],
    methods: ["volume()"],
  });
  s.uml("popcorn", 0, 0, {
    title: "PopcornMaker",
    stereotype: "class",
    icon: "package",
    props: [{ key: "status", value: "idle" }],
    methods: ["pop()"],
  });
}

function build(config: PatternConfig): SimStep[] {
  const mode = readString(config, "mode", MODES, "start");
  const withPopcorn = readBool(config, "popcorn", true);
  const ending = mode === "end";
  const s = new Scene();

  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "buttons pressed", value: "0" }],
    methods: ["relax()"],
  });
  s.uml("movieNight", 0, 0, {
    title: "MovieNight",
    stereotype: "class",
    icon: "sparkles",
    note: "the one-button facade",
    props: [{ key: "state", value: ending ? "movie playing" : "ready" }],
    methods: ["start()", "end()"],
  });
  addDevices(s, ending);
  s.edge("you-mn", "you", "movieNight", { label: ending ? "end()" : "start()" });
  s.edge("mn-lights", "movieNight", "lights");
  s.edge("mn-tv", "movieNight", "tv");
  s.edge("mn-sound", "movieNight", "sound");
  s.edge("mn-popcorn", "movieNight", "popcorn");

  s.mem("movieNight", "MovieNight (owns 4 devices)", "new");
  s.step({
    title: "One button for the whole room",
    narrative: "`new MovieNight()` sets up the lights, TV, sound system and popcorn maker. You only keep hold of **MovieNight**.",
    insight: "A facade is a simple front door to a bunch of parts you'd rather not handle one by one.",
    code: "create",
    active: ["you", "movieNight"],
  });

  s.prop("you", "buttons pressed", "1", "success");
  if (ending) {
    s.step({
      title: "You press end()",
      narrative: "The film is over. You call `movieNight.end()`: one call, nothing else to remember.",
      insight: "Turning things *off* in the right order is just as easy as turning them on.",
      code: "end",
      active: ["you", "movieNight"],
      packet: { edge: "you-mn", label: "end()" },
      calls: { you: "relax()", movieNight: "end()" },
    });
    s.prop("tv", "power", "off", "success");
    s.step({
      title: "TV goes off",
      narrative: "MovieNight calls `tv.off()` first, so the screen is dark before the lights come up.",
      insight: "The facade knows the right order; you don't have to.",
      code: "end-tv",
      active: ["movieNight", "tv"],
      packet: { edge: "mn-tv", label: "off()" },
      calls: { movieNight: "end()", tv: "off()" },
    });
    s.prop("lights", "brightness", "100%", "success");
    s.step({
      title: "Lights back on",
      narrative: "`lights.on()`: the room is bright again.",
      insight: "Each device still does its own small job, unchanged.",
      code: "end-lights",
      active: ["movieNight", "lights"],
      packet: { edge: "mn-lights", label: "on()" },
      calls: { movieNight: "end()", lights: "on()" },
    });
    s.prop("movieNight", "state", "ready", "success");
    s.step({
      title: "Movie night is over",
      narrative: "You pressed **one** button. Two devices did the work in the right order.",
      insight: "Switch *Action* to start to watch the full setup.",
      code: "end",
      active: ["you", "movieNight"],
      packet: { edge: "you-mn", label: "done", tone: "success", reverse: true },
      calls: { you: "relax()" },
    });
    return s.steps;
  }

  s.step({
    title: "You press start()",
    narrative: `\`movieNight.start(${withPopcorn})\`: that is the only thing you do tonight.`,
    insight: "You talk to one object instead of four remotes.",
    code: "start",
    active: ["you", "movieNight"],
    packet: { edge: "you-mn", label: "start()" },
    calls: { you: "relax()", movieNight: "start()" },
  });

  if (withPopcorn) {
    s.prop("popcorn", "status", "popping", "success");
    s.step({
      title: "Popcorn starts popping",
      narrative: "MovieNight calls `popcorn.pop()` first, so it's ready by the opening scene.",
      insight: "Steps you'd forget are written once, inside the facade.",
      code: "popcorn",
      active: ["movieNight", "popcorn"],
      packet: { edge: "mn-popcorn", label: "pop()" },
      calls: { movieNight: "start()", popcorn: "pop()" },
    });
  } else {
    s.patch("popcorn", { ghost: true });
    s.step({
      title: "No popcorn tonight",
      narrative: "You passed `start(false)`, so MovieNight skips the popcorn maker.",
      insight: "A facade can take simple options and still hide the details. Toggle *Popcorn* back on.",
      code: "popcorn",
      active: ["movieNight"],
      calls: { movieNight: "start()" },
    });
  }

  s.prop("lights", "brightness", "20%", "success");
  s.step({
    title: "Lights dim",
    narrative: "`lights.dim()`: brightness drops from 100% to 20%.",
    insight: "You never touch the Lights class directly.",
    code: "lights",
    active: ["movieNight", "lights"],
    packet: { edge: "mn-lights", label: "dim()" },
    calls: { movieNight: "start()", lights: "dim()" },
  });

  s.prop("tv", "power", "on", "success");
  s.step({
    title: "TV turns on",
    narrative: "`tv.on()`: the screen wakes up.",
    insight: "If you get a new TV, only MovieNight changes, not you.",
    code: "tv",
    active: ["movieNight", "tv"],
    packet: { edge: "mn-tv", label: "on()" },
    calls: { movieNight: "start()", tv: "on()" },
  });

  s.prop("sound", "volume", "30", "success");
  s.step({
    title: "Sound set to 30",
    narrative: "`sound.volume(30)`: loud enough for the film, not enough to wake the neighbours.",
    insight: "The facade remembers the good settings so you don't have to.",
    code: "sound",
    active: ["movieNight", "sound"],
    packet: { edge: "mn-sound", label: "volume(30)" },
    calls: { movieNight: "start()", sound: "volume()" },
  });

  s.prop("movieNight", "state", "movie playing", "success");
  s.mem("devices used", withPopcorn ? "4" : "3", "value");
  s.step({
    title: "Movie night is ready",
    narrative: `You pressed **one** button; ${withPopcorn ? "four" : "three"} devices did their part in the right order.`,
    insight: "One simple call in front, many small parts behind: that's a facade.",
    code: "start",
    active: ["you", "movieNight"],
    packet: { edge: "you-mn", label: "ready", tone: "success", reverse: true },
    calls: { you: "relax()" },
  });

  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "juggling every remote",
    props: [{ key: "buttons pressed", value: "0" }],
    methods: ["startMovie()"],
  });
  addDevices(s, false);
  s.edge("a-you-lights", "you", "lights", { variant: "chaos", label: "dim()" });
  s.edge("a-you-tv", "you", "tv", { variant: "chaos", label: "on()" });
  s.edge("a-you-sound", "you", "sound", { variant: "chaos", label: "volume()" });
  s.edge("a-you-popcorn", "you", "popcorn", { variant: "chaos", label: "pop()" });

  s.mem("remotes in hand", "3", "value");
  s.step({
    title: "You grab every remote",
    narrative: "No MovieNight button. You create the lights, TV and sound system yourself and drive them one by one.",
    insight: "You now need to know every device and the right order to use them.",
    code: "a-devices",
    active: ["you", "lights", "tv", "sound"],
  });

  s.prop("you", "buttons pressed", "1");
  s.prop("lights", "brightness", "20%");
  s.step({
    title: "Dim the lights",
    narrative: "`lights.dim()`. One down.",
    insight: "Fine once. But you'll repeat this every single movie night.",
    code: "a-lights",
    active: ["you", "lights"],
    packet: { edge: "a-you-lights", label: "dim()", tone: "warning" },
    calls: { lights: "dim()" },
  });

  s.prop("you", "buttons pressed", "2");
  s.prop("tv", "power", "on");
  s.step({
    title: "Turn on the TV",
    narrative: "`tv.on()`. Two down.",
    insight: "Every caller is tied to every device.",
    code: "a-tv",
    active: ["you", "tv"],
    packet: { edge: "a-you-tv", label: "on()", tone: "warning" },
    calls: { tv: "on()" },
  });

  s.prop("you", "buttons pressed", "3");
  s.prop("sound", "volume", "30");
  s.step({
    title: "Set the sound",
    narrative: "`sound.volume(30)`. Three down. Is that everything?",
    insight: "The checklist lives in your head, not in the code.",
    code: "a-sound",
    active: ["you", "sound"],
    packet: { edge: "a-you-sound", label: "volume(30)", tone: "warning" },
    calls: { sound: "volume()" },
  });

  s.prop("popcorn", "status", "never started", "danger");
  s.mem("popcorn", "forgotten", "error");
  s.step({
    title: "You forgot the popcorn",
    narrative: "Nobody called `popcorn.pop()`. The movie starts and the bowl is empty.",
    insight: "When every caller repeats the steps, someone always misses one.",
    code: "forgot",
    active: ["you", "popcorn"],
    packet: { edge: "a-you-popcorn", label: "never called", tone: "danger" },
  });

  s.mem("friend's turn", "must learn 4 remotes", "error");
  s.step({
    title: "Movie started… with no popcorn",
    narrative: "Next week your friend hosts. They have to learn all four devices too, and they'll forget a different one.",
    insight: "Without a facade, the same steps are copied everywhere and each copy can go wrong.",
    code: "broken",
    active: ["you", "lights", "tv", "sound", "popcorn"],
  });
  return s.steps;
}

export const facade: PatternDefinition = {
  id: "facade",
  name: "Facade",
  category: "structural",
  tagline: "One movie-night button instead of four remotes",
  intent: "Give a group of parts one simple front door, so callers press one button instead of driving every part themselves.",
  defaultConfig: { mode: "start", popcorn: true },
  controls: [
    {
      type: "select",
      key: "mode",
      label: "Action",
      options: [
        { value: "start", label: "Start movie", icon: "zap" },
        { value: "end", label: "End movie", icon: "reset" },
      ],
    },
    { type: "toggle", key: "popcorn", label: "Popcorn", icon: "package" },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 36], [40, 36], [76, 8], [76, 28], [76, 48], [76, 66]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5]],
  },
  snippets: () => import("./snippets/facade"),
  anti: {
    title: "You press every device yourself",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "A common task needs several parts used in the right order (lights, TV, sound, popcorn).",
      "You want callers to depend on one simple object instead of many detailed ones, like an app's one-tap *checkout* button.",
      "You want to swap or upgrade the parts behind the scenes without changing the callers.",
    ],
    avoidWhen: [
      "There's only one part: a facade would just add a pointless extra layer.",
      "Callers often need fine control over each part; keep the parts public alongside the facade, or skip it.",
      "The facade keeps growing until it does everything: split it into smaller facades.",
    ],
    related: [
      { id: "adapter", note: "Adapter makes one thing fit a shape you already expect; Facade makes many things easy to use with a new, simpler shape." },
      { id: "mediator", note: "Mediator lets parts talk to each other through it; in a Facade the parts don't know the facade exists." },
      { id: "singleton", note: "There's often only one facade per system, so it's sometimes made a Singleton." },
    ],
  },
  interview: {
    pitch:
      "Facade puts **one simple front** on a group of parts. For movie night, `movieNight.start()` makes popcorn, dims the lights, turns on the TV and sets the sound, in the right order. The caller presses one button. The parts still exist and don't know about the facade.",
    followUps: [
      {
        level: "beginner",
        q: "What does the caller gain?",
        a: "Less to learn and less to forget. Without the facade, everyone who hosts must know four devices and the right order, and someone always forgets the popcorn.",
      },
      {
        level: "beginner",
        q: "Can I still use the TV directly?",
        a: "Yes. A facade is a **shortcut**, not a wall. Most people use the simple button, and someone with a special need can still talk to the parts.",
      },
      {
        level: "experienced",
        q: "Facade vs Adapter vs Mediator?",
        a: "**Facade**: a new, simpler front for many parts. **Adapter**: makes one part fit a shape you already have. **Mediator**: the parts talk **to each other** through it. In a facade, the parts don't know it exists.",
      },
      {
        level: "experienced",
        q: "How do you stop a facade from getting too big?",
        a: "Give it one job. `MovieNight` starts and ends a movie. If it also handles parties and cleaning, split it into several facades. It should only **call** the parts in order, not hold the business rules.",
      },
      {
        level: "senior",
        q: "How is an API gateway or a BFF like a facade?",
        a: "It's the same idea across a network. The phone app makes one call, and the server behind it calls five services. But now parts can be slow or down. So you must decide: call them in parallel, set timeouts, and choose what to show when one part is missing.",
      },
      {
        level: "senior",
        q: "How can a facade help you replace an old system?",
        a: "Put a facade in front of the old code and move all callers to it. Then replace the parts behind it one by one. Callers don't notice. This is often called the **strangler fig** approach. Set an end date, or you'll keep both systems for years.",
      },
    ],
    tradeoffs: [
      "Simple for most callers, but it can hide options that some callers need.",
      "Callers depend on one thing instead of four, so that one thing must stay stable.",
      "If there's only one part behind it, it's just an extra layer.",
    ],
  },
  refactor: [
    {
      title: "Add a MovieNight button",
      narrative: "Create `MovieNight` with a `start()` method. For now You just call it, and it's empty.",
      insight: "Start with the new front door; move the steps in one at a time.",
      code: "start",
      add: ["movieNight"],
      wire: ["you-mn"],
    },
    {
      title: "Move lights and TV behind it",
      narrative: "`lights.dim()` and `tv.on()` move from your code into `MovieNight.start()`.",
      insight: "The order of steps is now written down once, in one place.",
      code: "lights",
      cut: ["a-you-lights", "a-you-tv"],
      wire: ["mn-lights", "mn-tv"],
    },
    {
      title: "Move the sound behind it",
      narrative: "`sound.volume(30)` moves in too. You no longer know the right volume, and don't need to.",
      insight: "Good settings live in the facade, not in every caller.",
      code: "sound",
      cut: ["a-you-sound"],
      wire: ["mn-sound"],
    },
    {
      title: "Popcorn can't be forgotten",
      narrative: "`popcorn.pop()` becomes the first line of `start()`. You hold only MovieNight now.",
      insight: "A step written inside the facade happens every time, for every caller.",
      code: "popcorn",
      cut: ["a-you-popcorn"],
      add: ["you"],
      wire: ["mn-popcorn"],
    },
  ],
};
