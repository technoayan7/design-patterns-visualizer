import { Scene, readBool, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const DEVICES = ["laptop", "phone"] as const;

function stage(s: Scene, useAdapter: boolean) {
  s.uml("socket", 0, 0, {
    title: "IndianSocket",
    stereotype: "client",
    icon: "plug",
    note: "round holes only",
    props: [{ key: "plugged in", value: "nothing" }, { key: "power", value: "off" }],
    methods: ["plugIn()"],
  });
  s.uml("roundPlug", 0, 0, {
    title: "RoundPlug",
    stereotype: "interface",
    icon: "cable",
    note: "the shape the wall expects",
    methods: ["power()"],
  });
  s.uml("phone", 0, 0, {
    title: "PhoneCharger",
    stereotype: "class",
    icon: "phone",
    note: "already has round pins",
    props: [{ key: "pins", value: "round" }],
    methods: ["power()"],
  });
  s.uml("laptop", 0, 0, {
    title: "UsLaptopCharger",
    stereotype: "external",
    icon: "unplug",
    note: "bought in the USA",
    props: [{ key: "pins", value: "flat", tone: "warning" }],
    methods: ["flatPinPower()"],
  });
  s.uml("adapter", 0, 0, {
    title: "PlugAdapter",
    stereotype: "class",
    icon: "plug",
    ghost: !useAdapter,
    note: "round outside, flat inside",
    props: [{ key: "holds", value: "—" }],
    methods: ["power()"],
  });
  s.edge("e-socket", "socket", "roundPlug", { label: "plugIn()" });
  s.edge("e-phone-impl", "phone", "roundPlug", { variant: "inherit", label: "is a" });
  if (useAdapter) s.edge("e-adapter-impl", "adapter", "roundPlug", { variant: "inherit", label: "is a" });
}

function build(config: PatternConfig): SimStep[] {
  const device = readString(config, "device", DEVICES, "laptop");
  const withAdapter = readBool(config, "adapter", true);
  const useAdapter = device === "laptop" && withAdapter;
  const s = new Scene();
  stage(s, useAdapter);

  s.step({
    title: "The wall takes round pins only",
    narrative: "An `IndianSocket` accepts anything that is a `RoundPlug`, meaning anything with a `power()` method.",
    insight: "The socket sets the rule. It will never change for one gadget.",
    code: "target",
    active: ["socket", "roundPlug"],
  });

  if (device === "phone") {
    s.step({
      title: "Your phone charger already fits",
      narrative: "`PhoneCharger` is a `RoundPlug`: it has round pins and a `power()` method.",
      insight: "Things that already match need no adapter.",
      code: "phone",
      active: ["phone", "roundPlug"],
    });
    s.prop("socket", "plugged in", "PhoneCharger");
    s.mem("plug", "PhoneCharger", "new");
    s.step({
      title: "Plug it straight in",
      narrative: "The socket calls `plug.power()`. No extra part in between.",
      insight: "Same `plugIn()` call as always.",
      code: "plug-in",
      active: ["socket", "roundPlug"],
      packet: { edge: "e-socket", label: "power()" },
      calls: { socket: "plugIn()" },
    });
    s.prop("socket", "power", "Phone charging", "success");
    s.mem("result", "Phone charging", "new");
    s.step({
      title: "Phone charging",
      narrative: "The phone charger answers **Phone charging**.",
      insight: "The interface is the contract both sides agree on.",
      code: "fits",
      active: ["phone", "socket"],
      packet: { edge: "e-phone-impl", label: "power()", reverse: true },
      calls: { phone: "power()" },
    });
    s.step({
      title: "The laptop would need help",
      narrative: "The US laptop charger has **flat** pins and a `flatPinPower()` method. Switch the device to *Laptop* to see the adapter at work.",
      insight: "An adapter is only for things that don't fit.",
      code: "wrap",
      active: ["laptop", "adapter"],
    });
    return s.steps;
  }

  s.step({
    title: "Your laptop charger has flat pins",
    narrative: "`UsLaptopCharger` works fine, but it offers `flatPinPower()`, not `power()`. It doesn't fit the wall.",
    insight: "Two good things, one wrong shape. You can't rebuild either of them.",
    code: "adaptee",
    active: ["laptop"],
  });

  if (!useAdapter) {
    s.edge("e-try", "socket", "laptop", { variant: "chaos", label: "✗ flat pins" });
    s.prop("socket", "plugged in", "UsLaptopCharger", "danger");
    s.mem("result", "doesn't fit", "error");
    s.step({
      title: "Push it in anyway",
      narrative: "Without an adapter the flat pins don't go into round holes. The socket has no `flatPinPower()` to call. **No power.**",
      insight: "Wrong shape = no connection, even if both sides work.",
      code: "plug-in",
      active: ["socket", "laptop"],
      packet: { edge: "e-try", label: "✗", tone: "danger" },
    });
    s.step({
      title: "What you actually need",
      narrative: "A small `PlugAdapter`: round pins outside, a flat-pin slot inside. Turn the *adapter* control on.",
      insight: "Don't change the wall or the charger; add a tiny translator between them.",
      code: "wrap",
      active: ["adapter"],
    });
    return s.steps;
  }

  s.edge("e-adapt", "adapter", "laptop", { variant: "compose", label: "holds" });
  s.prop("adapter", "holds", "UsLaptopCharger", "success");
  s.mem("adapter", "PlugAdapter(UsLaptopCharger)", "new");
  s.step({
    title: "Slip on the adapter",
    narrative: "`new PlugAdapter(new UsLaptopCharger())`. The adapter **is** a `RoundPlug` on the outside and **holds** the laptop charger inside.",
    insight: "The adapter is the only piece that knows about both shapes.",
    code: "wrap",
    active: ["adapter", "laptop"],
  });

  s.prop("socket", "plugged in", "PlugAdapter");
  s.step({
    title: "Plug into the wall",
    narrative: "The socket calls `plug.power()` exactly as it did for the phone. It has no idea a laptop is behind it.",
    insight: "The socket's code didn't change at all.",
    code: "plug-in",
    active: ["socket", "roundPlug", "adapter"],
    packet: { edge: "e-socket", label: "power()" },
    calls: { socket: "plugIn()", adapter: "power()" },
  });

  s.step({
    title: "The adapter translates",
    narrative: "Inside `power()`, the adapter simply calls `charger.flatPinPower()`.",
    insight: "Translate the call, nothing more. No new features.",
    code: "translate",
    active: ["adapter", "laptop"],
    packet: { edge: "e-adapt", label: "flatPinPower()" },
    calls: { adapter: "power()", laptop: "flatPinPower()" },
  });

  s.prop("laptop", "status", "charging", "success");
  s.prop("socket", "power", "Laptop charging", "success");
  s.mem("result", "Laptop charging", "new");
  s.step({
    title: "Laptop charging",
    narrative: "**Laptop charging** comes back through the adapter to the socket.",
    insight: "Old charger, same wall, one small adapter.",
    code: "translate",
    active: ["socket", "adapter", "laptop"],
    packet: { edge: "e-adapt", label: "Laptop charging", tone: "success", reverse: true },
  });

  s.step({
    title: "The phone still plugs straight in",
    narrative: "`PhoneCharger` already has round pins, so it needs no adapter. Both go through the same `plugIn()`.",
    insight: "Only the odd one out gets wrapped.",
    code: "fits",
    active: ["phone", "roundPlug", "socket"],
    packet: { edge: "e-phone-impl", label: "power()", reverse: true },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("socket", 0, 0, {
    title: "IndianSocket",
    stereotype: "god",
    icon: "plug",
    tone: "danger",
    note: "knows every plug in the world",
    props: [{ key: "if-branches", value: "1" }],
    methods: ["plugIn(Object)"],
  });
  s.uml("phone", 0, 0, {
    title: "PhoneCharger",
    stereotype: "class",
    icon: "phone",
    props: [{ key: "pins", value: "round" }],
    methods: ["power()"],
  });
  s.edge("a-phone", "socket", "phone", { label: "if phone" });
  s.step({
    title: "The socket checks: is it a phone?",
    narrative: "Instead of one rule, the socket asks *what are you?* and handles each answer itself.",
    insight: "Looks simple with one gadget.",
    code: "phone-case",
    active: ["socket", "phone"],
    packet: { edge: "a-phone", label: "power()" },
  });

  s.uml("laptop", 0, 0, {
    title: "UsLaptopCharger",
    stereotype: "external",
    icon: "unplug",
    props: [{ key: "pins", value: "flat" }],
    methods: ["flatPinPower()"],
  });
  s.edge("a-laptop", "socket", "laptop", { variant: "chaos", label: "else if laptop" });
  s.prop("socket", "if-branches", "2", "warning");
  s.step({
    title: "A US laptop arrives",
    narrative: "So the wall gets opened up and rewired with an `else if` for flat pins.",
    insight: "The socket now depends on a US gadget.",
    code: "special-case",
    active: ["socket", "laptop"],
    packet: { edge: "a-laptop", label: "flatPinPower()", tone: "warning" },
  });

  s.uml("kettle", 0, 0, {
    title: "UkKettle",
    stereotype: "external",
    icon: "zap",
    props: [{ key: "pins", value: "three, square" }],
    methods: ["threePinPower()"],
  });
  s.edge("a-kettle", "socket", "kettle", { variant: "chaos", label: "else if kettle" });
  s.prop("socket", "if-branches", "3", "danger");
  s.step({
    title: "Then a UK kettle",
    narrative: "Another trip, another `else if`. The socket keeps growing.",
    insight: "Every new gadget means editing the same old code.",
    code: "another-case",
    active: ["socket", "kettle"],
    packet: { edge: "a-kettle", label: "threePinPower()", tone: "danger" },
  });

  s.uml("camera", 0, 0, {
    title: "JapaneseCamera",
    stereotype: "external",
    icon: "unplug",
    ghost: true,
    tone: "danger",
    props: [{ key: "result", value: "Doesn't fit!", tone: "danger" }],
    methods: ["?"],
  });
  s.edge("a-camera", "socket", "camera", { variant: "chaos", label: "no branch" });
  s.mem("result", "Doesn't fit!", "error");
  s.step({
    title: "A camera from Japan: doesn't fit",
    narrative: "Nobody wrote a branch for it, so it lands in the final `else`: **Doesn't fit!** Time to rewire the wall again.",
    insight: "The socket should never have to know about every plug.",
    code: "broken",
    active: ["socket", "camera"],
    packet: { edge: "a-camera", label: "✗", tone: "danger" },
  });
  return s.steps;
}

export const adapter: PatternDefinition = {
  id: "adapter",
  name: "Adapter",
  category: "structural",
  tagline: "A travel plug adapter for your code",
  intent: "Make something with the wrong shape fit where it's needed, by putting a small translator in between. Like a travel adapter that lets a US laptop charger fit an Indian wall socket.",
  defaultConfig: { device: "laptop", adapter: true },
  controls: [
    {
      type: "select",
      key: "device",
      label: "Plug in",
      options: [
        { value: "laptop", label: "US laptop", icon: "unplug" },
        { value: "phone", label: "Phone", icon: "phone" },
      ],
    },
    { type: "toggle", key: "adapter", label: "Use adapter", icon: "plug" },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[10, 30], [50, 10], [50, 30], [90, 30]], edges: [[0, 2], [2, 1], [2, 3]] },
  snippets: () => import("./snippets/adapter"),
  anti: {
    title: "the socket checks every plug type",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "You have something useful whose methods have the *wrong names or shape* for your code.",
      "You can't (or shouldn't) change either side, like an old library or someone else's code.",
      "You want new gadgets to plug in without touching the code that uses them.",
    ],
    avoidWhen: [
      "You own both sides: just rename the method instead of adding a layer.",
      "The adapter starts adding new features. Then it is really a decorator or a facade.",
    ],
    related: [
      { id: "facade", note: "A facade makes a *simpler* front for many parts; an adapter makes *one* thing fit an existing shape." },
      { id: "decorator", note: "A decorator keeps the shape and adds features; an adapter changes the shape and adds nothing." },
      { id: "bridge", note: "Bridge is planned up front; adapter is a fix for things that already don't fit." },
    ],
  },
  interview: {
    pitch:
      "Adapter is a small translator between two things that **don't fit**. The wall socket wants a `RoundPlug` with `power()`, but the US charger only has `flatPinPower()`. `PlugAdapter` has round pins on the outside and holds the charger inside, so `power()` just calls `flatPinPower()`. Neither side has to change.",
    followUps: [
      {
        level: "beginner",
        q: "Can you explain it in one sentence?",
        a: "It makes something useful fit a place it wasn't made for, like a travel plug. It changes the **shape**, not what the thing does.",
      },
      {
        level: "beginner",
        q: "Why not just change the charger or the socket?",
        a: "Often you can't, because it's a library or another team's code. And if you change the socket for every new device, it fills up with `else if` branches. A small adapter keeps the change in one place.",
      },
      {
        level: "experienced",
        q: "Adapter vs Decorator vs Facade?",
        a: "**Adapter** changes the shape so that one thing fits. **Decorator** keeps the shape and adds a feature. **Facade** gives many parts one simple new front. Ask yourself: *am I changing the shape, adding to it, or hiding many things?*",
      },
      {
        level: "experienced",
        q: "Where would you use one in a real project?",
        a: "Around an outside service. Your code calls your own `PaymentGateway` interface, and a `StripeAdapter` turns that into Stripe's calls. It also turns their errors and data types into yours, so their names don't spread through your code.",
      },
      {
        level: "senior",
        q: "How do adapters help you move from one vendor to another?",
        a: "Write a second adapter for the new vendor behind the same interface. Send a small share of traffic to it, compare the results, then raise the share. If it goes wrong, switch back. This works only if your interface describes **your** needs and isn't a copy of the old vendor's API.",
      },
      {
        level: "senior",
        q: "What can an adapter not hide?",
        a: "Different **behaviour**. One vendor may answer at once and another may answer an hour later. Limits, costs, error types and \"is it safe to retry?\" can differ too. If you hide those, they come back as surprises in production. Put the important ones in the interface.",
      },
    ],
    tradeoffs: [
      "You leave both sides alone, but add one more layer to step through when debugging.",
      "It keeps vendor details out of your code, as long as you don't let their types leak through.",
      "If you own both sides, renaming the method is simpler.",
    ],
  },
  refactor: [
    {
      title: "Agree on one plug shape",
      narrative: "Create a `RoundPlug` interface with `power()`. The socket only talks to that, and the phone charger already matches it.",
      insight: "One rule replaces the first `if`.",
      code: "target",
      cut: ["a-phone"],
      add: ["roundPlug"],
      wire: ["e-socket", "e-phone-impl"],
    },
    {
      title: "Wrap the laptop charger in an adapter",
      narrative: "Remove the laptop `else if`. A `PlugAdapter` is a `RoundPlug` outside and holds the US charger inside.",
      insight: "The flat-pin knowledge now lives in one small class.",
      code: "wrap",
      cut: ["a-laptop"],
      add: ["adapter"],
      wire: ["e-adapter-impl", "e-adapt"],
    },
    {
      title: "Drop the other special cases",
      narrative: "The kettle and camera branches go. If they're needed later, each gets its own small adapter.",
      insight: "New gadgets get new adapters; the wall stays untouched.",
      code: "translate",
      cut: ["kettle", "camera"],
    },
    {
      title: "The socket becomes simple again",
      narrative: "`IndianSocket.plugIn(RoundPlug plug)` just calls `plug.power()`. No `if` at all.",
      insight: "The socket depends on a shape, not on a list of gadgets.",
      code: "plug-in",
      add: ["socket"],
    },
  ],
};
