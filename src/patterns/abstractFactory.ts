import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

const LOOK: Record<Theme, { factory: string; color: string; other: Theme }> = {
  light: { factory: "LightTheme", color: "white", other: "dark" },
  dark: { factory: "DarkTheme", color: "black", other: "light" },
};

function build(config: PatternConfig): SimStep[] {
  const theme = readString(config, "theme", THEMES, "light");
  const look = LOOK[theme];
  const s = new Scene();

  s.uml("screen", 0, 0, {
    title: "SettingsScreen",
    stereotype: "client",
    icon: "phone",
    props: [{ key: "theme", value: "ThemeFactory" }],
    methods: ["draw()"],
  });
  s.uml("factory", 0, 0, {
    title: "ThemeFactory",
    stereotype: "interface",
    icon: "factory",
    note: "makes a matching pair",
    methods: ["createButton()", "createCheckbox()"],
  });
  s.edge("screen-factory", "screen", "factory", { label: "uses" });
  s.mem("theme", "ThemeFactory", "ref");
  s.step({
    title: "The screen only knows “a theme”",
    narrative: "`SettingsScreen` needs a button and a checkbox. It asks a `ThemeFactory` for both, without knowing which theme it is.",
    insight: "The screen never decides colours, so it can never mix them up.",
    code: "factory",
    active: ["screen", "factory"],
  });

  for (const t of THEMES) {
    s.uml(t, 0, 0, {
      title: LOOK[t].factory,
      stereotype: "class",
      icon: "sparkles",
      note: "implements ThemeFactory",
      props: [{ key: "colour", value: LOOK[t].color }],
      methods: ["createButton()", "createCheckbox()"],
    });
    s.edge(`${t}-inherit`, t, "factory", { variant: "inherit", sh: "t", th: "b" });
  }
  s.prop("screen", "theme", look.factory, "success");
  s.mem("theme", look.factory, "new");
  s.step({
    title: `User picks ${theme} mode`,
    narrative: `The user turns on **${theme} mode**, so the app gives the screen a \`${look.factory}\`. \`${LOOK[look.other].factory}\` waits on the bench.`,
    insight: "Switching the whole look means swapping one object.",
    code: theme === "light" ? "pick" : "pick-dark",
    active: ["screen", theme],
  });

  s.uml("button", 0, 0, {
    title: "Button",
    stereotype: "class",
    icon: "box",
    props: [{ key: "colour", value: "—" }],
    methods: ["draw()"],
    ghost: true,
  });
  s.uml("checkbox", 0, 0, {
    title: "Checkbox",
    stereotype: "class",
    icon: "box",
    props: [{ key: "colour", value: "—" }],
    methods: ["draw()"],
    ghost: true,
  });
  s.edge(`${theme}-button`, theme, "button", { label: "createButton()" });
  s.edge(`${theme}-checkbox`, theme, "checkbox", { label: "createCheckbox()" });

  s.patch("button", { ghost: false });
  s.prop("button", "colour", look.color, "success");
  s.mem("button", `${look.color} button`, "new");
  s.step({
    title: "createButton()",
    narrative: `The screen asks for a button. \`${look.factory}\` hands back a **${look.color}** button.`,
    insight: "The screen asked for “a button”, not “a black button”.",
    code: "button",
    active: ["screen", theme, "button"],
    packet: { edge: `${theme}-button`, label: `${look.color} button`, tone: "success" },
    calls: { [theme]: "createButton()" },
  });

  s.patch("checkbox", { ghost: false });
  s.prop("checkbox", "colour", look.color, "success");
  s.mem("checkbox", `${look.color} checkbox`, "new");
  s.step({
    title: "createCheckbox()",
    narrative: `Same factory, so the checkbox is **${look.color}** too. The pair always matches.`,
    insight: "Both widgets come from one place, so they cannot drift apart.",
    code: "checkbox",
    active: ["screen", theme, "checkbox"],
    packet: { edge: `${theme}-checkbox`, label: `${look.color} checkbox`, tone: "success" },
    calls: { [theme]: "createCheckbox()" },
  });

  s.step({
    title: "draw() shows a matching screen",
    narrative: `The screen draws “${look.color} button + ${look.color} checkbox”. It never wrote the word *${look.color}* itself.`,
    insight: "The screen's code is identical for every theme.",
    code: "draw",
    active: ["screen", "button", "checkbox"],
    calls: { screen: "draw()", button: "draw()", checkbox: "draw()" },
  });

  s.step({
    title: "A new theme is one new class",
    narrative: `Flip the theme control to try **${look.other} mode**. A future *Blue* theme would be one more class with two methods, and the screen stays untouched.`,
    insight: "Whole families of things are swapped at one single spot.",
    code: theme === "light" ? "light" : "dark",
    active: ["factory", "light", "dark"],
  });
  return s.steps;
}

function buildAnti(config: PatternConfig): SimStep[] {
  const theme = readString(config, "theme", THEMES, "light");
  const dark = theme === "dark";
  const s = new Scene();
  s.uml("screen", 0, 0, {
    title: "SettingsScreen",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "an if (dark) in every widget",
    props: [{ key: "dark", value: dark ? "true" : "false" }],
    methods: ["drawButton()", "drawCheckbox()"],
  });
  s.uml("button", 0, 0, { title: "Button", stereotype: "class", icon: "box", props: [{ key: "colour", value: "—" }] });
  s.uml("checkbox", 0, 0, { title: "Checkbox", stereotype: "class", icon: "box", props: [{ key: "colour", value: "—" }] });
  s.edge("c-button", "screen", "button", { variant: "chaos", label: "dark ? black : white" });
  s.edge("c-checkbox", "screen", "checkbox", { variant: "chaos", label: "white (forgot!)" });
  s.step({
    title: "Every widget checks the theme itself",
    narrative: "The screen carries a `dark` flag, and each widget has its own `dark ? \"black\" : \"white\"` check.",
    insight: "The same decision is copied into every widget.",
    code: "draw",
    active: ["screen", "button", "checkbox"],
  });

  s.prop("button", "colour", dark ? "black" : "white", "success");
  s.step({
    title: "drawButton() remembers the check",
    narrative: `The button checks the flag and comes out **${dark ? "black" : "white"}**. Correct.`,
    insight: "Works, but only because someone remembered.",
    code: "button",
    active: ["screen", "button"],
    packet: { edge: "c-button", label: `${dark ? "black" : "white"} button`, tone: "warning" },
  });

  s.prop("checkbox", "colour", "white", dark ? "danger" : "success");
  s.step({
    title: "drawCheckbox() forgot it",
    narrative: dark
      ? "Someone forgot the check in the checkbox. In dark mode it comes out **white**: a black button next to a white checkbox."
      : "Someone forgot the check in the checkbox. In light mode nobody notices, because white was right by luck. Switch to dark mode to see it break.",
    insight: "The bug hides until the other theme is used.",
    code: "checkbox",
    active: ["screen", "checkbox"],
    packet: { edge: "c-checkbox", label: "white checkbox", tone: "danger" },
  });

  s.mem("screen", dark ? "black button + white checkbox" : "white button + white checkbox", dark ? "error" : "value");
  s.step({
    title: "A Blue theme? Edit every widget",
    narrative: "Adding a third theme means touching every `?:` in every screen, and hoping none is missed again.",
    insight: "With Abstract Factory, a theme is one class that makes the whole matching set.",
    code: "todo",
    active: ["screen"],
  });
  return s.steps;
}

export const abstractFactory: PatternDefinition = {
  id: "abstractFactory",
  name: "Abstract Factory",
  category: "creational",
  tagline: "One theme makes a matching button and checkbox",
  intent: "Give one object the job of creating a whole set of things that belong together, so they always match.",
  defaultConfig: { theme: "light" },
  controls: [
    {
      type: "select",
      key: "theme",
      label: "App theme",
      options: [
        { value: "light", label: "Light", icon: "sparkles" },
        { value: "dark", label: "Dark", icon: "minimize" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 50], [38, 50], [62, 25], [62, 75], [90, 30], [90, 70]],
    edges: [[0, 1], [2, 1], [3, 1], [2, 4], [2, 5]],
  },
  snippets: () => import("./snippets/abstractFactory"),
  anti: {
    title: "if (dark) inside every widget",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Several things must be used **together** and must match: button + checkbox per theme, chair + sofa per furniture style.",
      "You want to switch the whole set in one place, like light vs dark mode in an app.",
      "The screen code should not care which set it got.",
    ],
    avoidWhen: [
      "There is only one kind of thing to make: a plain Factory Method or constructor is enough.",
      "New *kinds* of widget arrive often: each one means a new method on every theme class.",
      "There is only one theme and no second one in sight.",
    ],
    related: [
      { id: "factory", note: "Factory Method makes one thing; Abstract Factory makes a matching set." },
      { id: "builder", note: "Builder puts one complex thing together step by step; Abstract Factory hands back finished pieces." },
      { id: "singleton", note: "The chosen theme is often one shared object for the whole app." },
    ],
  },
  interview: {
    pitch:
      "Abstract Factory gives one object the job of making a **whole set of things that must match**. In the settings screen, a `ThemeFactory` makes both the button and the checkbox. `DarkTheme` makes black ones and `LightTheme` makes white ones, so you can't mix them by mistake. The screen never checks which theme it has.",
    followUps: [
      {
        level: "beginner",
        q: "What does \"a family of objects\" mean?",
        a: "Things that are used together and must match. Here it's a button and a checkbox in the same theme. A sofa and a chair in the same style is another example.",
      },
      {
        level: "beginner",
        q: "What goes wrong without it?",
        a: "Every widget has its own `dark ? \"black\" : \"white\"` check. Miss one check and you get a white checkbox on a dark screen. With a factory, the choice is made **once**, when you pick the theme.",
      },
      {
        level: "experienced",
        q: "Factory Method vs Abstract Factory?",
        a: "**Factory Method** makes **one** thing, and a subclass decides which. **Abstract Factory** makes a **set** of things that match. An abstract factory often has one factory method per item: `createButton()`, `createCheckbox()`.",
      },
      {
        level: "experienced",
        q: "What is easy to add, and what is hard?",
        a: "A new **theme** is easy: one new class, such as `BlueTheme`. A new **widget** is hard: adding `createSlider()` means editing every theme. So use this pattern when you expect new sets, not new kinds of item.",
      },
      {
        level: "senior",
        q: "Where have you seen this outside of UI themes?",
        a: "Switching between vendors. A `CloudFactory` can make a matching storage client and queue client for AWS or Google Cloud. Tests can use a third factory that makes in-memory fakes. The danger is the *lowest common denominator*: the shared interface can only offer what every vendor supports.",
      },
      {
        level: "senior",
        q: "How do you add a new widget when ten teams own their own themes?",
        a: "Don't break them all at once. Add `createSlider()` with a **default** version that works in any theme, then ask teams to override it. Watch who still uses the default, and make it required only when everyone has moved.",
      },
    ],
    tradeoffs: [
      "Items always match, but every theme must make every item.",
      "A new theme is cheap. A new kind of item touches all themes.",
      "It's too much structure if you'll only ever have one theme.",
    ],
  },
  refactor: [
    {
      title: "Add a `ThemeFactory` interface",
      narrative: "Create an interface with `createButton()` and `createCheckbox()`, and let the screen hold one.",
      insight: "The screen now has one place to ask for widgets.",
      code: "factory",
      add: ["factory"],
      wire: ["screen-factory"],
    },
    {
      title: "One class per theme",
      narrative: "`LightTheme` and `DarkTheme` each implement the interface. The colour choice moves into them.",
      insight: "Each theme's colours now live in exactly one class.",
      code: "light",
      add: ["light", "dark"],
      wire: ["light-inherit", "dark-inherit"],
    },
    {
      title: "Widgets come from the theme",
      narrative: "Delete the `dark ? … : …` checks. The button and checkbox are made by the theme object.",
      insight: "The forgotten-checkbox bug can no longer happen.",
      code: "button",
      cut: ["c-button", "c-checkbox"],
      add: ["button", "checkbox"],
      wire: ["light-button", "light-checkbox"],
    },
    {
      title: "The screen just draws",
      narrative: "`SettingsScreen` drops its `dark` flag and simply draws what the theme gave it.",
      insight: "A new theme is now one new class and zero screen edits.",
      code: "draw",
      add: ["screen"],
    },
  ],
};
