import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";
import type { IconName } from "../components/flow/icons";

const SCREENS = ["home", "profile", "chat"] as const;
type Screen = (typeof SCREENS)[number];

const SCREEN: Record<Screen, { title: string; icon: IconName; label: string }> = {
  home: { title: "HomeScreen", icon: "dashboard", label: "Home" },
  profile: { title: "ProfileScreen", icon: "card", label: "Profile" },
  chat: { title: "ChatScreen", icon: "message", label: "Chat" },
};

const ADDR = "0x1a2b";

function addScreens(s: Scene) {
  for (const w of SCREENS) {
    s.uml(w, 0, 0, {
      title: SCREEN[w].title,
      stereotype: "client",
      icon: SCREEN[w].icon,
      props: [{ key: "settings", value: "—", tone: "neutral" }, { key: "theme", value: "—" }],
      methods: ["open()"],
    });
  }
}

function build(config: PatternConfig): SimStep[] {
  const first = readString(config, "first", SCREENS, "home");
  const order: Screen[] = [first, ...SCREENS.filter((w) => w !== first)];
  const s = new Scene();
  addScreens(s);
  s.uml("getter", 0, 0, {
    title: "Settings.getInstance",
    stereotype: "class",
    icon: "key",
    note: "the only way in",
    props: [{ key: "instance", value: "null", tone: "warning" }, { key: "calls", value: "0" }],
    methods: ["getInstance()"],
  });
  s.uml("settings", 0, 0, {
    title: "Settings",
    stereotype: "singleton",
    icon: "settings",
    ghost: true,
    note: "private constructor",
    props: [{ key: "darkMode", value: "—" }],
    methods: ["darkMode"],
  });
  for (const w of SCREENS) s.edge(`e-${w}`, w, "getter", { label: "getInstance()" });
  s.edge("e-make", "getter", "settings", { variant: "compose", label: "creates once" });
  s.mem("Settings.instance", "null", "null");

  s.step({
    title: "No settings object yet",
    narrative: "The app has started but nobody has asked for `Settings`. The `instance` box is still **empty**.",
    insight: "Lazy: the object is only made when someone actually needs it.",
    code: "field",
    active: ["getter"],
  });

  const [a, b, c] = order;
  s.prop("getter", "calls", "1");
  s.step({
    title: `${SCREEN[a].label} opens first`,
    narrative: `${SCREEN[a].title} calls \`Settings.getInstance()\`. It cannot write \`new Settings()\` itself, because the constructor is private.`,
    insight: "One front door means nobody can make a second copy by accident.",
    code: "first-call",
    active: [a, "getter"],
    packet: { edge: `e-${a}`, label: "getInstance()" },
    calls: { [a]: "open()", getter: "getInstance()" },
  });

  s.patch("settings", { ghost: false, glow: true });
  s.prop("settings", "darkMode", "off");
  s.prop("getter", "instance", ADDR, "success");
  s.prop(a, "settings", ADDR, "success").prop(a, "theme", "light");
  s.mem("Settings.instance", ADDR, "new");
  s.step({
    title: "First call creates it",
    narrative: `The box was empty, so \`getInstance()\` builds the one and only \`Settings\` (dark mode **off**) and keeps it.`,
    insight: "This is the only `new Settings()` in the whole app.",
    code: "create",
    active: ["getter", "settings", a],
    packet: { edge: "e-make", label: "new Settings()", tone: "success" },
  });

  [b, c].forEach((w, i) => {
    s.prop("getter", "calls", String(i + 2));
    s.prop(w, "settings", ADDR, "success").prop(w, "theme", "light");
    s.mem("Settings.instance", ADDR, "ref");
    s.step({
      title: `${SCREEN[w].label} gets the same one`,
      narrative: `${SCREEN[w].title} asks too. The box is full, so it gets the **same** object at \`${ADDR}\`. Nothing new is made.`,
      insight: "Every screen holds a pointer to one shared object, not its own copy.",
      code: "reuse",
      active: [w, "getter", "settings"],
      packet: { edge: `e-${w}`, label: `→ ${ADDR}`, tone: "success", reverse: true },
      calls: { [w]: "open()", getter: "getInstance()" },
    });
  });

  s.prop("settings", "darkMode", "on", "success");
  s.prop("profile", "theme", "dark", "success");
  s.mem("darkMode", "on", "new");
  s.step({
    title: "Turn on dark mode in Profile",
    narrative: "On the Profile screen you flip the **dark mode** switch. It changes the one shared `Settings` object.",
    insight: "There is only one place to change, so there is only one truth.",
    code: "toggle",
    active: ["profile", "settings"],
    calls: { profile: "open()" },
  });

  for (const w of SCREENS) s.prop(w, "theme", "dark", "success");
  s.step({
    title: "Every screen is dark now",
    narrative: "Home and Chat read `settings.darkMode` and see **on** straight away. All three screens agree.",
    insight: "A Singleton fits things the whole app must share: settings, a logger, a cache.",
    code: "read",
    active: ["home", "profile", "chat", "settings"],
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const first = readString(config, "first", SCREENS, "home");
  const order: Screen[] = [first, ...SCREENS.filter((w) => w !== first)];
  const s = new Scene();
  addScreens(s);
  const copy = (w: Screen) => `copy-${w}`;
  const addCopy = (w: Screen, i: number) => {
    s.uml(copy(w), 0, 0, {
      title: `Settings #${i + 1}`,
      stereotype: "class",
      icon: "settings",
      tone: "danger",
      note: `made by ${SCREEN[w].label}`,
      props: [{ key: "darkMode", value: "off" }],
      methods: ["darkMode"],
    });
    s.edge(`own-${w}`, w, copy(w), { variant: "compose", label: "new Settings()" });
    s.prop(w, "settings", `copy #${i + 1}`, "warning").prop(w, "theme", "light");
    s.mem(`${SCREEN[w].label}.settings`, `Settings #${i + 1}`, "new");
  };

  addCopy(order[0], 0);
  s.step({
    title: `${SCREEN[order[0]].label} makes its own Settings`,
    narrative: `${SCREEN[order[0]].title} just writes \`new Settings()\`. Looks harmless.`,
    insight: "Nothing stops anyone from making another one.",
    code: "new-each",
    active: [order[0], copy(order[0])],
    packet: { edge: `own-${order[0]}`, label: "new Settings()", tone: "warning" },
  });

  addCopy(order[1], 1);
  addCopy(order[2], 2);
  s.step({
    title: "Every screen does the same",
    narrative: "The other two screens also call `new Settings()`. Now there are **three** separate settings objects.",
    insight: "Three copies of something that should exist once.",
    code: "new-each",
    active: [copy(order[1]), copy(order[2])],
  });

  s.prop(copy("profile"), "darkMode", "on", "success");
  s.prop("profile", "theme", "dark", "success");
  s.step({
    title: "Turn on dark mode in Profile",
    narrative: "You flip dark mode on the Profile screen. Only **Profile's own copy** changes.",
    insight: "Each copy only knows about itself.",
    code: "toggle",
    active: ["profile", copy("profile")],
  });

  for (const w of SCREENS) if (w !== "profile") s.edge(`clash-${w}`, copy("profile"), copy(w), { variant: "chaos", label: "out of sync" });
  s.prop("home", "theme", "light", "danger").prop("chat", "theme", "light", "danger");
  s.mem("screens agree?", "no", "error");
  s.step({
    title: "The screens disagree",
    narrative: "Go back to Home or Chat: they are still **light**. The user turned dark mode on, but most of the app ignores it.",
    insight: "Shared state copied around drifts apart, and the bug looks random.",
    code: "broken",
    active: ["home", "chat", copy("home"), copy("chat")],
    packet: { edge: "clash-home", label: "on ≠ off", tone: "danger" },
  });
  return s.steps;
}

export const singleton: PatternDefinition = {
  id: "singleton",
  name: "Singleton",
  category: "creational",
  tagline: "One settings object the whole app shares",
  intent: "Make sure a class has only one object, and give everyone the same way to get it. Like app settings: every screen should see the same dark-mode switch.",
  defaultConfig: { first: "home" },
  controls: [
    {
      type: "select",
      key: "first",
      label: "Opens first",
      options: [
        { value: "home", label: "Home", icon: "dashboard" },
        { value: "profile", label: "Profile", icon: "card" },
        { value: "chat", label: "Chat", icon: "message" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: { nodes: [[10, 10], [10, 30], [10, 50], [50, 30], [88, 30]], edges: [[0, 3], [1, 3], [2, 3], [3, 4]] },
  snippets: () => import("./snippets/singleton"),
  anti: {
    title: "every screen makes its own",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "There must be exactly **one** of something the whole app shares, like settings or a logger.",
      "Many parts of the app need it, and passing it around everywhere would be painful.",
    ],
    avoidWhen: [
      "You just want a handy global variable: it hides who depends on what.",
      "Tests need a fresh copy each time: a shared object leaks state between tests.",
      "You can simply create one object at start-up and pass it in instead.",
    ],
    related: [
      { id: "factory", note: "A factory makes a new object each call; a singleton always hands back the same one." },
      { id: "facade", note: "A facade is often made a singleton, since the app needs only one front desk." },
      { id: "flyweight", note: "Flyweight shares many small objects; singleton shares exactly one." },
    ],
  },
  interview: {
    pitch:
      "Singleton makes sure a class has **only one object** and gives everyone the same way to reach it. In the app, every screen calls `Settings.getInstance()`. So when Profile turns on dark mode, Home and Chat see it too. It's easy to write and easy to overuse, because it's really a global variable. In many projects I'd create one object at start-up and **pass it in**.",
    followUps: [
      {
        level: "beginner",
        q: "How do you stop people from making a second object?",
        a: "Make the constructor **private**, so nobody outside can call `new Settings()`. The only way in is `getInstance()`, which makes the object the first time and returns the same one after that.",
      },
      {
        level: "beginner",
        q: "What went wrong when each screen made its own `Settings`?",
        a: "There were three separate objects. Dark mode was turned on in Profile's copy, but Home and Chat were reading their own copies. The app disagreed with itself.",
      },
      {
        level: "experienced",
        q: "Is the simple `if (instance == null)` version safe with threads?",
        a: "No. Two **threads** can both see an empty box at the same moment, and both create an object. That's a **race condition**. In Java, use an `enum` or a static holder class. In C++, use a `static` variable inside the function. In Go, use `sync.Once`. In each case the language does the safe part for you.",
      },
      {
        level: "experienced",
        q: "Why do people say singletons are bad for testing?",
        a: "The object lives as long as the program, so one test's changes leak into the next. It's also hidden: a class uses `Settings` without saying so in its constructor. **Dependency injection** fixes both, because a test can pass in its own fresh object.",
      },
      {
        level: "senior",
        q: "You have ten servers. Is a singleton still \"only one\"?",
        a: "No. It's one **per process**, so you have ten. If something must be single across all servers, such as one job that sends the daily report, use shared storage or **leader election**. Shared settings belong in a database or a config service.",
      },
      {
        level: "senior",
        q: "How would you remove a singleton from a large old codebase?",
        a: "In small steps. First make classes take `Settings` in the constructor, with `getInstance()` as the default. Then change callers to pass it in, one area at a time. When nobody calls `getInstance()`, delete it. The app works after every step.",
      },
    ],
    tradeoffs: [
      "Easy access from everywhere, but dependencies become hidden.",
      "One shared object saves memory, but all threads now share its changing data.",
      "Creating one object at start-up and passing it in gives you the same result and is easier to test.",
    ],
  },
  refactor: [
    {
      title: "Lock the door and add `getInstance()`",
      narrative: "Make the `Settings` constructor private and add a static `getInstance()` that creates it once. Home stops calling `new` and uses it.",
      insight: "Now there is exactly one place where Settings can be born.",
      code: "create",
      cut: ["copy-home"],
      add: ["getter", "settings"],
      wire: ["e-make", "e-home"],
    },
    {
      title: "Profile asks instead of building",
      narrative: "Profile's private copy goes away. It calls `getInstance()` and gets the shared object.",
      insight: "Two screens, one object.",
      code: "reuse",
      cut: ["copy-profile"],
      wire: ["e-profile"],
    },
    {
      title: "Chat joins in",
      narrative: "Chat's copy is deleted too. Flip dark mode anywhere, and every screen sees it.",
      insight: "The out-of-sync bug is gone because there is nothing left to get out of sync.",
      code: "read",
      cut: ["copy-chat"],
      wire: ["e-chat"],
    },
  ],
};
