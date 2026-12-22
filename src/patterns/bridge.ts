import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DEVICES = ["tv", "radio"] as const;
const REMOTES = ["basic", "advanced"] as const;
type DeviceId = (typeof DEVICES)[number];

const DEV: Record<DeviceId, { title: string; label: string }> = {
  tv: { title: "Tv", label: "TV" },
  radio: { title: "Radio", label: "Radio" },
};

function build(config: PatternConfig): SimStep[] {
  const device = readString(config, "device", DEVICES, "tv");
  const kind = readString(config, "remote", REMOTES, "advanced");
  const advanced = kind === "advanced";
  const held = advanced ? "advanced" : "remote";
  const remoteClass = advanced ? "AdvancedRemote" : "Remote";
  const D = DEV[device];
  const s = new Scene();

  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "client",
    icon: "globe",
    note: "on the sofa",
    props: [{ key: "holding", value: "—" }],
    methods: ["press()"],
  });
  s.uml("remote", 0, 0, {
    title: "Remote",
    stereotype: "class",
    icon: "zap",
    note: "basic: power button",
    props: [{ key: "device", value: "—" }],
    methods: ["power()"],
  });
  s.uml("advanced", 0, 0, {
    title: "AdvancedRemote",
    stereotype: "class",
    icon: "sparkles",
    note: "adds a mute button",
    tone: advanced ? undefined : "neutral",
    methods: ["mute()"],
  });
  s.uml("device", 0, 0, {
    title: "Device",
    stereotype: "interface",
    icon: "layers",
    note: "what every device can do",
    methods: ["turnOn()", "setVolume()"],
  });
  for (const d of DEVICES) {
    s.uml(d, 0, 0, {
      title: DEV[d].title,
      stereotype: "class",
      icon: d === "tv" ? "dashboard" : "radio",
      tone: d === device ? undefined : "neutral",
      props: [{ key: "power", value: "off" }, { key: "volume", value: "30" }],
      methods: ["turnOn()", "setVolume()"],
    });
  }
  s.edge("e-adv", "advanced", "remote", { variant: "inherit", label: "extends" });
  s.edge("e-bridge", "remote", "device", { variant: "compose", label: "device (the bridge)" });
  s.edge("e-tv", "tv", "device", { variant: "inherit", label: "is a" });
  s.edge("e-radio", "radio", "device", { variant: "inherit", label: "is a" });

  s.step({
    title: "Devices share one simple interface",
    narrative: "`Tv` and `Radio` both promise the same two things: `turnOn()` and `setVolume()`.",
    insight: "One family: things that can be controlled.",
    code: "device-iface",
    active: ["device", "tv", "radio"],
  });

  s.step({
    title: "Every remote holds a device",
    narrative: "`Remote` has a `device` field. That field is the **bridge**: the remote doesn't care which device is on the other end.",
    insight: "The second family: remotes. They grow on their own, separately from devices.",
    code: "bridge",
    active: ["remote", "advanced", "device"],
  });

  s.edge("e-you", "you", held, { label: "press" });
  s.prop("you", "holding", `${remoteClass} → ${D.label}`);
  s.prop("remote", "device", D.title, "success");
  s.mem("remote", `${remoteClass}(${D.title})`, "new");
  s.step({
    title: `Pair a ${advanced ? "advanced" : "basic"} remote with the ${D.label}`,
    narrative: `\`new ${remoteClass}(new ${D.title}())\`. Any remote can be paired with any device at runtime.`,
    insight: "You pick the combination; nobody wrote a special class for it.",
    code: "connect",
    active: ["you", held, device],
  });

  s.step({
    title: "Press the power button",
    narrative: "You press **power**. The remote's `power()` runs.",
    insight: "You only deal with the remote, never with the device's insides.",
    code: "power",
    active: ["you", held],
    packet: { edge: "e-you", label: "power()" },
    calls: { you: "press()", remote: "power()" },
  });

  s.step({
    title: "The call crosses the bridge",
    narrative: "`power()` just calls `device.turnOn()` on whatever device it holds.",
    insight: "The remote says *what* to do; the device knows *how*.",
    code: "forward",
    active: ["remote", "device"],
    packet: { edge: "e-bridge", label: "turnOn()" },
    calls: { remote: "power()" },
  });

  s.prop(device, "power", "on", "success");
  s.mem(`${D.label}.power`, "on", "new");
  s.step({
    title: `The ${D.label} turns on`,
    narrative: `\`${D.title}.turnOn()\` does the real work. The ${D.label} is now **on**.`,
    insight: "Each device handles its own details.",
    code: "turn-on",
    active: ["device", device],
    packet: { edge: `e-${device}`, label: "turnOn()", reverse: true },
    calls: { [device]: "turnOn()" },
  });

  if (advanced) {
    s.prop(device, "volume", "0", "success");
    s.mem(`${D.label}.volume`, "0", "new");
    s.step({
      title: "Mute: an extra button",
      narrative: "`AdvancedRemote.mute()` calls `device.setVolume(0)`. It works on the TV *and* the radio, written once.",
      insight: "New remote features work with every device for free.",
      code: "mute",
      active: ["you", "advanced", "device", device],
      packet: { edge: "e-you", label: "mute()" },
      calls: { advanced: "mute()", [device]: "setVolume()" },
    });
  } else {
    s.step({
      title: "No mute on the basic remote",
      narrative: "The basic `Remote` only has a power button. Switch to *Advanced* to get `mute()`, still with the same devices.",
      insight: "Remote features and devices change independently.",
      code: "basic",
      active: ["remote", device],
    });
  }

  s.step({
    title: "2 remotes + 2 devices = 4 classes",
    narrative: "Four classes cover all four pairs. A new **Speaker** is one class; a new **VoiceRemote** is one class.",
    insight: "Two families that grow side by side, instead of multiplying.",
    code: "connect",
    active: ["remote", "advanced", "device", "tv", "radio"],
  });
  return s.steps;
}

const COMBO: Record<string, { title: string; dev: DeviceId; adv: boolean }> = {
  tvBasic: { title: "TvBasicRemote", dev: "tv", adv: false },
  tvAdv: { title: "TvAdvancedRemote", dev: "tv", adv: true },
  radioBasic: { title: "RadioBasicRemote", dev: "radio", adv: false },
  radioAdv: { title: "RadioAdvancedRemote", dev: "radio", adv: true },
};

function buildAnti(config: PatternConfig): SimStep[] {
  const device = readString(config, "device", DEVICES, "tv");
  const kind = readString(config, "remote", REMOTES, "advanced");
  const pick = Object.keys(COMBO).find((k) => COMBO[k].dev === device && COMBO[k].adv === (kind === "advanced")) ?? "tvAdv";
  const s = new Scene();
  for (const [id, c] of Object.entries(COMBO)) {
    s.uml(id, 0, 0, {
      title: c.title,
      stereotype: "god",
      icon: c.dev === "tv" ? "dashboard" : "radio",
      tone: "danger",
      props: [{ key: "knows", value: `${DEV[c.dev].label} wiring` }],
      methods: c.adv ? ["power()", "mute()"] : ["power()"],
    });
  }
  s.edge("i-tv", "tvAdv", "tvBasic", { variant: "inherit", label: "extends" });
  s.edge("i-radio", "radioAdv", "radioBasic", { variant: "inherit", label: "extends" });
  s.mem("classes", "4", "error");
  s.step({
    title: "One remote class per device",
    narrative: "A beginner writes `TvBasicRemote`, `TvAdvancedRemote`, `RadioBasicRemote`, `RadioAdvancedRemote`.",
    insight: "2 remote types × 2 devices = 4 classes already.",
    code: "explode",
    active: Object.keys(COMBO),
  });

  s.step({
    title: `You need ${COMBO[pick].title}`,
    narrative: `Your choice maps to exactly one hand-written class: \`${COMBO[pick].title}\`. You can't swap the device later.`,
    insight: "The pairing is frozen into the class name.",
    code: "pick",
    active: [pick],
  });

  s.edge("dup", "tvAdv", "radioAdv", { variant: "chaos", label: "copied mute()" });
  s.prop("tvAdv", "mute()", "fixed ✓", "success").prop("radioAdv", "mute()", "still buggy", "danger");
  s.step({
    title: "The mute code is copied",
    narrative: "`mute()` is written twice. Someone fixes a bug in the TV version and forgets the Radio one.",
    insight: "Copies drift apart, and the bug hides in the one you forgot.",
    code: "copy",
    active: ["tvAdv", "radioAdv"],
    packet: { edge: "dup", label: "forgot me", tone: "danger" },
  });

  s.uml("speaker", 0, 0, {
    title: "+ Speaker remotes",
    stereotype: "god",
    icon: "radio",
    ghost: true,
    tone: "danger",
    props: [{ key: "new classes", value: "2", tone: "danger" }, { key: "with VoiceRemote", value: "9 total", tone: "danger" }],
    methods: ["power()", "mute()"],
  });
  s.edge("grow", "radioAdv", "speaker", { variant: "chaos", label: "+2 more" });
  s.mem("classes", "6 → 9", "error");
  s.step({
    title: "Add a Speaker → more classes",
    narrative: "A new Speaker needs its own basic and advanced remote. Add a voice remote too and you're at **9** classes.",
    insight: "Classes multiply: devices × remote types.",
    code: "new-device",
    active: ["speaker", "radioAdv"],
    packet: { edge: "grow", label: "×", tone: "danger" },
  });
  return s.steps;
}

export const bridge: PatternDefinition = {
  id: "bridge",
  name: "Bridge",
  category: "structural",
  tagline: "Any remote works with any device",
  intent: "Split one big idea into two families that can change on their own, and connect them with a field. Like remotes and devices: any remote can control any TV or radio.",
  defaultConfig: { device: "tv", remote: "advanced" },
  controls: [
    {
      type: "select",
      key: "device",
      label: "Device",
      options: [
        { value: "tv", label: "TV", icon: "dashboard" },
        { value: "radio", label: "Radio", icon: "radio" },
      ],
    },
    {
      type: "select",
      key: "remote",
      label: "Remote",
      options: [
        { value: "basic", label: "Basic", icon: "zap" },
        { value: "advanced", label: "Advanced", icon: "sparkles" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 30], [38, 18], [38, 46], [66, 30], [92, 14], [92, 46]],
    edges: [[0, 1], [2, 1], [1, 3], [4, 3], [5, 3]],
  },
  snippets: () => import("./snippets/bridge"),
  anti: {
    title: "a remote class for every device",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Two things vary independently (remote types and devices) and a class per pair would multiply.",
      "You want to pick the pairing at runtime, or swap one side without touching the other.",
    ],
    avoidWhen: [
      "There is only one real variation: plain inheritance is simpler.",
      "The two sides are tightly linked and never mix: splitting them just adds indirection.",
    ],
    related: [
      { id: "adapter", note: "Adapter fixes things that already don't fit; bridge is planned up front so they always fit." },
      { id: "strategy", note: "Strategy swaps one behaviour; bridge splits a whole class family into two." },
      { id: "abstractFactory", note: "A factory can build matching remote + device pairs for you." },
    ],
  },
  interview: {
    pitch:
      "Bridge splits one big idea into **two families that can change on their own** and links them with a field. Remotes are one family and devices are the other. A `Remote` holds a `device`, so any remote works with a TV or a radio. Without it you need a class for every pair, and the number of classes **multiplies**.",
    followUps: [
      {
        level: "beginner",
        q: "What problem do you see before using Bridge?",
        a: "Class names that are pairs: `TvBasicRemote`, `TvAdvancedRemote`, `RadioBasicRemote`, `RadioAdvancedRemote`. Add a speaker and a voice remote and you need nine classes. `mute()` is also written again and again.",
      },
      {
        level: "beginner",
        q: "What exactly is the \"bridge\"?",
        a: "It's the `device` field inside `Remote`. The remote calls `device.turnOn()` and doesn't care which device answers.",
      },
      {
        level: "experienced",
        q: "Bridge vs Adapter?",
        a: "**Adapter** is a fix *after* the fact: two things already exist and don't fit. **Bridge** is planned *before*: you split the two sides on purpose so they can grow apart. The code can look alike. The reason is different.",
      },
      {
        level: "experienced",
        q: "Bridge vs Strategy?",
        a: "**Strategy** swaps **one behaviour**, such as how to work out a route. **Bridge** splits a whole family in two, and **both sides** can have their own subclasses. If only one side ever changes, you just have a Strategy.",
      },
      {
        level: "senior",
        q: "Where does this appear in real systems?",
        a: "Database drivers are a good example. Your code uses one standard API (JDBC in Java), and each database ships its own driver behind it. The API and the drivers are released on their own schedules. Logging libraries and graphics drivers work the same way.",
      },
      {
        level: "senior",
        q: "What is the hard part of designing the split?",
        a: "Choosing the `Device` interface. If it's too small, remotes can't use special features. If it's too big, a simple radio must pretend to support things it can't do. Start with what **every** device can do, and add an optional interface for extras.",
      },
    ],
    tradeoffs: [
      "You add classes instead of multiplying them: 2 + 2 now, and 3 + 3 instead of 9 later.",
      "There's one more jump to follow when reading the code.",
      "If only one side changes, plain inheritance or a Strategy is simpler.",
    ],
  },
  refactor: [
    {
      title: "Pull devices into their own family",
      narrative: "Create a `Device` interface and give `Tv` and `Radio` their own small classes. The Speaker combo classes are no longer needed.",
      insight: "Device details now live in device classes only.",
      code: "device-iface",
      cut: ["speaker"],
      add: ["device", "tv", "radio"],
      wire: ["e-tv", "e-radio"],
    },
    {
      title: "One `Remote` that holds a device",
      narrative: "`TvBasicRemote` and `RadioBasicRemote` become one `Remote` with a `device` field: the bridge.",
      insight: "The power button is written once and works for every device.",
      code: "bridge",
      cut: ["tvBasic", "radioBasic"],
      add: ["remote"],
      wire: ["e-bridge"],
    },
    {
      title: "One `AdvancedRemote` with mute",
      narrative: "The two advanced remotes collapse into `AdvancedRemote extends Remote`. `mute()` exists once.",
      insight: "No more copied mute code to forget.",
      code: "mute",
      cut: ["tvAdv", "radioAdv"],
      add: ["advanced"],
      wire: ["e-adv"],
    },
    {
      title: "Pair them at runtime",
      narrative: "You build `new AdvancedRemote(new Tv())`, or any other pair, when you need it.",
      insight: "4 classes cover every pair; a new device or remote adds just one.",
      code: "connect",
      add: ["you"],
      wire: ["e-you"],
    },
  ],
};
