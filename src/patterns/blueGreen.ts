import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const FAULTS = ["none", "test", "bug"] as const;
type Fault = (typeof FAULTS)[number];
type Move = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const BLUE = ["b1", "b2"] as const;
const GREEN = ["g1", "g2"] as const;

function stage(s: Scene) {
  s.infra("users", 0, 0, { caption: "clients", title: "Shoppers", icon: "users", props: [{ key: "see", value: "v1" }] });
  s.infra("svc", 0, 0, { caption: "service · the switch", title: "shop-api", icon: "split", props: [{ key: "points to", value: "blue" }] });
  s.edge("users-svc", "users", "svc", { label: "shop.com" });
  BLUE.forEach((id, i) => {
    s.infra(id, 0, 0, { caption: "pod · v1", title: `blue-${i + 1}`, icon: "box", status: "up", load: 0.5, props: [{ key: "users", value: "50%" }] });
    s.edge(`svc-${id}`, "svc", id);
  });
  s.group("blue", { title: "Blue · v1", members: [...BLUE], icon: "layers" });
}

/** One burst from the shoppers through the switch to the given pods, and one answer back. */
function serve(ids: readonly string[], opts: { bad?: boolean } = {}): { packet: Move; traffic: Move[] } {
  const tone: Tone | undefined = opts.bad ? "danger" : undefined;
  return {
    packet: { edge: "users-svc", label: "GET /cart" },
    traffic: [
      ...ids.map((id, i) => ({ edge: `svc-${id}`, label: "GET /cart", tone, delay: 0.25 + i * 0.15 })),
      { edge: "users-svc", label: opts.bad ? "500 ✗" : "200 ✓", tone: opts.bad ? "danger" : "success", reverse: true, delay: 0.9 },
    ],
  };
}

const errors = (s: Scene, value: string) => s.metric("errors users see", value, value === "0%" ? { tone: "success", bar: 0 } : { tone: "danger", bar: 1 });

function build(config: PatternConfig): SimStep[] {
  const fault: Fault = readString(config, "fault", FAULTS, "none");
  const db = readBool(config, "db");
  const s = new Scene();
  stage(s);
  s.infra("team", 0, 0, { caption: "release team", title: "Your team", icon: "user", props: [{ key: "ships", value: "v2" }] });
  s.edge("team-svc", "team", "svc", { label: "switch" });
  if (db) {
    s.infra("db", 0, 0, { caption: "one database for both", title: "Customers", icon: "database", status: "up", props: [{ key: "column", value: "name" }] });
    for (const id of BLUE) s.edge(`${id}-db`, id, "db");
  }

  s.metric("pods you pay for", "2", { bar: 0.5 });
  errors(s, "0%");
  s.metric("way back to v1", "—");
  s.mem("live", "blue (v1)").mem("switch", "color = blue", "ref");
  s.step({
    title: "The show runs on the blue stage",
    narrative: "Think of a concert hall with **two stages**. The band plays on the blue one. Here, blue is **v1** of the shop, and a **Service** sends every shopper to it.",
    insight: "Users only know the address of the switch. They never know which stage is behind it.",
    code: "live",
    active: ["users", "svc", ...BLUE],
    ...serve(BLUE),
  });

  GREEN.forEach((id, i) => {
    s.infra(id, 0, 0, { caption: "pod · v2", title: `green-${i + 1}`, icon: "box", status: "up", load: 0.03, props: [{ key: "users", value: "0%" }] });
    s.edge(`team-${id}`, "team", id, { label: i === 0 ? "private" : undefined });
    if (db) s.edge(`${id}-db`, id, "db");
  });
  s.group("green", { title: "Green · v2", members: [...GREEN], icon: "layers" });
  s.metric("pods you pay for", "4", { tone: "warning", bar: 1 });
  s.mem("idle", "green (v2), no users", "new");
  s.step({
    title: "Build the green stage beside it",
    narrative: "Your team starts a **full second copy** with v2: the same number of pods, the same settings. No shopper is sent there.",
    insight: "You pay for both copies during the release. That's the price of an easy way back.",
    code: "build",
    active: ["team", ...GREEN],
    packet: { edge: "team-g1", label: "start v2" },
    traffic: [{ edge: "team-g2", label: "start v2", delay: 0.3 }],
  });

  if (db) {
    s.prop("db", "column", "full_name", "danger");
    for (const id of BLUE) s.patchInfra(id, { status: "busy" });
    errors(s, "100%");
    s.mem("database", "name → full_name", "error");
    s.step({
      title: "A database change breaks blue",
      narrative: "v2 starts by **renaming** the column `name` to `full_name`. Blue still asks for `name`, so every shopper gets an error, and nobody has touched the switch yet.",
      insight: "The two stages share **one database**. A switch can't protect you from a change that both sides feel.",
      code: "db",
      active: ["g1", "db", ...BLUE],
      packet: { edge: "g1-db", label: "rename column", tone: "danger" },
      traffic: [
        { edge: "b1-db", label: "no column name", tone: "danger", reverse: true, delay: 0.55 },
        { edge: "b2-db", label: "no column name", tone: "danger", reverse: true, delay: 0.65 },
        { edge: "users-svc", label: "500 ✗", tone: "danger", reverse: true, delay: 1 },
      ],
    });
    s.prop("db", "column", "name + full_name", "success");
    for (const id of BLUE) s.patchInfra(id, { status: "up" });
    errors(s, "0%");
    s.mem("database", "has both columns", "new");
    s.step({
      title: "Add first, remove much later",
      narrative: "They put `name` back and **add** `full_name` next to it. Green writes both and copies the old names over. Now v1 and v2 both work.",
      insight: "This is **expand and contract**: add the new thing, move everyone over, and only then remove the old thing.",
      code: "expand",
      active: ["db", ...BLUE, ...GREEN],
      packet: { edge: "g1-db", label: "add full_name", tone: "success" },
      traffic: [
        { edge: "b1-db", label: "read name", delay: 0.5 },
        { edge: "g2-db", label: "write both", delay: 0.6 },
      ],
    });
  }

  if (fault === "test") {
    s.patchInfra("g1", { status: "busy" }).patchInfra("g2", { status: "busy" });
    s.prop("g1", "test", "pay fails", "danger").prop("g2", "test", "pay fails", "danger");
    s.mem("private test", "payment: 500", "error");
    s.step({
      title: "The sound check goes wrong",
      narrative: "The team opens green on a **private address** and tries to buy something. The payment answers **500**.",
      insight: "This bug was found on the real setup, with real settings, before one shopper saw it.",
      code: "testfail",
      active: ["team", ...GREEN],
      packet: { edge: "team-g1", label: "POST /pay" },
      traffic: [{ edge: "team-g1", label: "500 ✗", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.remove("g1").remove("g2").remove("green");
    s.metric("pods you pay for", "2", { bar: 0.5 });
    s.free("idle").mem("private test", "failed, so no switch", "value");
    s.prop("team", "ships", "v2, later");
    s.step({
      title: "No switch, no harm",
      narrative: "They simply don't turn the switch. Green is thrown away, and the shoppers on blue never knew that anything happened.",
      insight: "A failed release costs you an hour of extra pods, not an evening of errors.",
      code: "discard",
      active: ["users", "svc", ...BLUE],
      ...serve(BLUE),
    });
    return s.steps;
  }

  for (const id of GREEN) s.prop(id, "test", "passed", "success");
  s.mem("private test", "all passed", "new");
  s.step({
    title: "A sound check behind the curtain",
    narrative: "Green has its own **private address**. The team logs in, puts something in the cart and pays with a test card. Everything works.",
    insight: "It's the real copy that will go live, with the real settings. That's better than any test server.",
    code: "test",
    active: ["team", ...GREEN],
    packet: { edge: "team-g1", label: "POST /pay" },
    traffic: [
      { edge: "team-g2", label: "GET /cart", delay: 0.2 },
      { edge: "team-g1", label: "200 ✓", tone: "success", reverse: true, delay: 0.75 },
      { edge: "team-g2", label: "200 ✓", tone: "success", reverse: true, delay: 0.9 },
    ],
  });

  s.unedge("svc-b2");
  for (const id of GREEN) s.edge(`svc-${id}`, "svc", id);
  s.prop("svc", "points to", "green", "accent");
  s.mem("switch", "color = green", "new").mem("live", "green (v2)", "new").mem("idle", "blue (v1), kept warm");
  s.metric("way back to v1", "seconds", { tone: "success" });
  for (const id of GREEN) s.patchInfra(id, { load: 0.5 }).prop(id, "users", "50%", "accent");
  s.patchInfra("b1", { load: 0.08 }).prop("b1", "users", "old calls");
  s.patchInfra("b2", { load: 0.03 }).prop("b2", "users", "0%");
  s.prop("users", "see", "v2", "accent");
  s.step({
    title: "Turn the switch",
    narrative: "One word changes in the Service: its **selector** goes from `blue` to `green`. From now on, every **new** connection goes to v2.",
    insight: "Nothing is started or stopped at this moment. That's why it takes seconds.",
    code: "switch",
    active: ["team", "svc", ...GREEN],
    packet: { edge: "team-svc", label: "color: green" },
    traffic: [
      { edge: "users-svc", label: "GET /cart", delay: 0.6 },
      { edge: "svc-g1", label: "GET /cart", delay: 0.85 },
      { edge: "svc-g2", label: "GET /cart", delay: 1 },
    ],
  });

  s.step({
    title: "Old connections finish on blue",
    narrative: "A shopper with an open chat is still connected to **blue-1**. That connection isn't cut. It ends by itself, and the next one goes to green.",
    insight: "Keep logins and carts in a shared place, such as Redis. Then nobody is logged out when they change stage.",
    code: "drain",
    active: ["svc", "b1", ...GREEN],
    packet: { edge: "svc-b1", label: "open chat", tone: "warning" },
    traffic: [
      { edge: "svc-g1", label: "new visit", delay: 0.4 },
      { edge: "svc-g2", label: "new visit", delay: 0.55 },
    ],
  });
  s.unedge("svc-b1");
  s.patchInfra("b1", { load: 0.03 }).prop("b1", "users", "0%");

  if (fault === "bug") {
    for (const id of GREEN) s.patchInfra(id, { status: "busy" });
    errors(s, "20%");
    s.metric("errors users see", "20%", { tone: "danger", bar: 0.2 });
    s.mem("problem", "gift cards fail on v2", "error");
    s.step({
      title: "A bug that nobody tested",
      narrative: "Ten minutes later, orders with a **gift card** fail. That's **1 in 5** orders, and *everyone* is on v2.",
      insight: "This is the weak side of one big switch: a bug you missed reaches all users at once.",
      code: "bug",
      active: ["users", "svc", ...GREEN],
      packet: { edge: "users-svc", label: "gift card" },
      traffic: [
        { edge: "svc-g1", label: "gift card", delay: 0.3 },
        { edge: "users-svc", label: "500 ✗", tone: "danger", reverse: true, delay: 0.85 },
      ],
    });

    for (const id of GREEN) {
      s.unedge(`svc-${id}`);
      s.patchInfra(id, { load: 0.03 }).prop(id, "users", "0%", "neutral");
    }
    for (const id of BLUE) {
      s.edge(`svc-${id}`, "svc", id);
      s.patchInfra(id, { load: 0.5 }).prop(id, "users", "50%", "success");
    }
    s.prop("svc", "points to", "blue", "success").prop("users", "see", "v1", "success");
    s.mem("switch", "color = blue", "new").mem("live", "blue (v1)", "new").mem("idle", "green (v2), has a bug", "error");
    errors(s, "0%");
    s.metric("way back to v1", "done in 5 s", { tone: "success" });
    s.step({
      title: "Switch back in seconds",
      narrative: "They turn the same switch the other way. Blue is **still running**, so it takes over at once.",
      insight: "No building, no starting, no waiting. This is the reason to pay for two copies.",
      code: "back",
      active: ["team", "svc", ...BLUE],
      packet: { edge: "team-svc", label: "color: blue", tone: "success" },
      traffic: [
        { edge: "users-svc", label: "gift card", delay: 0.55 },
        { edge: "svc-b1", label: "gift card", delay: 0.75 },
        { edge: "users-svc", label: "200 ✓", tone: "success", reverse: true, delay: 1 },
      ],
    });

    s.step({
      title: "Find the bug in peace",
      narrative: "Green still runs, with no users on it. The team repeats the gift card order there, finds the bug, and adds it to the sound check.",
      insight: "Orders saved by v2 are still in the database. The way back only works if v1 can **read what v2 wrote**.",
      code: "test",
      active: ["team", ...GREEN],
      packet: { edge: "team-g1", label: "gift card" },
      traffic: [{ edge: "team-g1", label: "500, found it", tone: "danger", reverse: true, delay: 0.7 }],
    });
    return s.steps;
  }

  s.step({
    title: "Keep blue warm for a while",
    narrative: "All shoppers are on v2 now. Blue keeps running with nothing to do. If v2 shows a problem, one switch brings v1 back.",
    insight: "How long? Until you trust v2: an hour is common. Every extra hour costs a second copy.",
    code: "keep",
    active: ["users", "svc", ...GREEN],
    ...serve(GREEN),
  });

  if (db) {
    for (const id of BLUE) s.unedge(`${id}-db`);
  }
  s.remove("b1").remove("b2").remove("blue");
  s.metric("pods you pay for", "2", { tone: "success", bar: 0.5 });
  s.metric("way back to v1", "minutes", { tone: "warning" });
  s.mem("idle", "nothing", "null");
  s.step({
    title: "Take the old stage down",
    narrative: "Blue is stopped, and you pay for 2 pods again. The next release builds a **new blue** beside green, and the switch turns the other way.",
    insight: "Blue and green are only two places. They take turns, and neither is \"the old one\" forever.",
    code: "clean",
    active: ["users", "svc", ...GREEN],
    ...serve(GREEN),
  });

  if (db) {
    s.prop("db", "column", "full_name", "success");
    s.mem("database", "old column removed", "new");
    s.step({
      title: "Now the old column can go",
      narrative: "v1 is gone, and a last small release stopped writing to `name`. Only now do they delete that column.",
      insight: "Each step could be undone on its own. Deleting comes last, because it's the one you can't undo.",
      code: "contract",
      active: [...GREEN, "db"],
      packet: { edge: "g1-db", label: "drop name", tone: "success" },
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  stage(s);
  s.group("blue", { title: "The only stage", members: [...BLUE], icon: "layers" });
  s.metric("downtime", "0 s", { tone: "success", bar: 0 });
  s.mem("live", "v1");
  s.step({
    title: "One stage only",
    narrative: "The shop runs v1. There is one set of pods, so the new version must go **into the same place** as the old one.",
    insight: "It's cheap and simple. The price comes on release day.",
    code: "one",
    active: ["users", "svc", ...BLUE],
    ...serve(BLUE),
  });
  for (const id of BLUE) s.patchInfra(id, { status: "down", load: 0 }).prop(id, "users", "0%");
  s.prop("svc", "points to", "nothing", "danger").prop("users", "see", "an error page", "danger");
  s.metric("downtime", "10 s…", { tone: "danger", bar: 0.1 });
  s.mem("live", "nothing", "null");
  s.step({
    title: "Stop the old version",
    narrative: "v1 is stopped to make room for v2. The stage is **dark**, and every shopper gets an error page.",
    insight: "There is a hole between \"old is gone\" and \"new is ready\". Users fall into it.",
    code: "stop",
    active: ["users", "svc", ...BLUE],
    packet: { edge: "users-svc", label: "GET /cart" },
    traffic: [{ edge: "users-svc", label: "503 ✗", tone: "danger", reverse: true, delay: 0.7 }],
  });
  for (const id of BLUE) s.infra(id, 0, 0, { caption: "pod · v2", title: id === "b1" ? "blue-1" : "blue-2", icon: "box", status: "up", load: 0.5, props: [{ key: "users", value: "50%" }] });
  s.prop("svc", "points to", "v2", "accent").prop("users", "see", "v2", "accent");
  s.metric("downtime", "60 s", { tone: "danger", bar: 0.4 });
  s.mem("live", "v2, first try ever");
  s.step({
    title: "Start the new one and hope",
    narrative: "One minute later v2 is up. This is the **first time** it runs with the real settings, and the shoppers are the testers.",
    insight: "Nobody could try it before, because there was no place to try it.",
    code: "start",
    active: ["svc", ...BLUE],
    ...serve(BLUE),
  });
  for (const id of BLUE) s.patchInfra(id, { status: "busy" });
  s.prop("users", "see", "errors", "danger");
  s.mem("problem", "payments fail on v2", "error");
  s.step({
    title: "v2 can't take payments",
    narrative: "Every payment fails. The team wants v1 back, but **v1 is not running anywhere**.",
    insight: "The old version was the safety net, and it was thrown away first.",
    code: "broken",
    active: ["users", "svc", ...BLUE],
    ...serve(BLUE, { bad: true }),
  });
  for (const id of BLUE) s.patchInfra(id, { status: "down", load: 0 }).prop(id, "users", "0%");
  s.prop("svc", "points to", "nothing", "danger").prop("users", "see", "an error page", "danger");
  s.metric("downtime", "120 s + the bug", { tone: "danger", bar: 1 });
  s.mem("live", "nothing, again", "null");
  s.step({
    title: "Going back is a second outage",
    narrative: "They stop v2 and start v1 again: **another minute** in the dark. Two outages for one release that failed.",
    insight: "If going back is slow and scary, people wait too long before they do it.",
    code: "again",
    active: ["users", "svc", ...BLUE],
    packet: { edge: "users-svc", label: "GET /cart" },
    traffic: [{ edge: "users-svc", label: "503 ✗", tone: "danger", reverse: true, delay: 0.7 }],
  });
  return s.steps;
}

export const blueGreen: PatternDefinition = {
  ...lessonInfo("blueGreen"),
  intent: "Start the new version as a full second copy, test it in private, then turn one switch that sends everyone to it. If something is wrong, turn the switch back.",
  controls: [
    {
      type: "select",
      key: "fault",
      label: "What goes wrong",
      options: [
        { value: "none", label: "Nothing", icon: "badge" },
        { value: "test", label: "Green fails its test", icon: "flask" },
        { value: "bug", label: "Bug after the switch", icon: "bug" },
      ],
    },
    { type: "toggle", key: "db", label: "Rename a column", icon: "database" },
  ],
  defaultConfig: { fault: "none", db: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/blueGreen"),
  anti: { title: "Stop the old, start the new", build: buildAnti },
  guide: {
    useWhen: [
      "You need a **fast way back**: seconds, not minutes.",
      "You want to test the real copy, with real settings, before any user sees it.",
      "All users should change version at the same moment, for example with a new screen and a new API together.",
    ],
    avoidWhen: [
      "You can't pay for two full copies, even for an hour. A **rolling update** needs only one extra pod.",
      "You want to know how v2 behaves with a *few* real users first. That's a **canary**.",
      "The release changes the database in a way v1 can't live with. Split that change into small steps first.",
    ],
    related: [
      { id: "canary", note: "Also runs two versions, but moves the users over a few at a time instead of all at once." },
      { id: "rollingUpdate", note: "Swaps the pods one by one in the same place. Cheaper, but the way back is slower." },
      { id: "loadBalancer", note: "The switch is a load balancer: you only change which group it sends requests to." },
    ],
  },
  interview: {
    pitch:
      "With **blue-green** I run two full copies. Blue has the users, green gets the new version. I test green on a private address, then change one thing: the router, or the **selector** of a Kubernetes Service, points to green. Everyone moves at once. Blue stays up for a while, so going back takes seconds. I pay for double capacity during the release, and the database must work with both versions.",
    followUps: [
      {
        level: "beginner",
        q: "What do blue and green mean?",
        a: "They're just names for two equal places to run the app. One has the users, the other is free. A release goes into the free one, and then the roles change.",
      },
      {
        level: "beginner",
        q: "How is it different from a rolling update?",
        a: "A rolling update replaces pods a few at a time, so for some minutes users see both versions. Blue-green has everything ready first and moves all users at once. It needs twice the pods, but the way back is much faster.",
      },
      {
        level: "experienced",
        q: "How do you do it in Kubernetes?",
        a: "Two Deployments with a label such as `color`, and one Service whose selector names the live color. To switch, patch the selector. **Argo Rollouts** does it for you: its `blueGreen` strategy has an `activeService` and a `previewService`, can run a check before the switch, and keeps the old pods for `scaleDownDelaySeconds` (30 by default).",
      },
      {
        level: "experienced",
        q: "What happens to connections that are open when you switch?",
        a: "Only **new** connections follow the switch. Open ones, such as a WebSocket or a kept-alive connection, stay on the old pods until they close. So wait for them, let the app close them politely, and keep sessions in a shared store instead of in the pod's memory.",
      },
      {
        level: "experienced",
        q: "Is switching with DNS a good idea?",
        a: "It's slow. Phones, browsers and companies remember the old address for minutes, sometimes longer than you asked for. Switch at a load balancer or a Service, and leave DNS alone.",
      },
      {
        level: "senior",
        q: "How do you handle a database change?",
        a: "Both versions use the same database, so every change must work with both. Use **expand and contract**: add the new column, release code that writes both, copy the old data, read from the new one, and drop the old one in a later release. Also check that v1 can read what v2 wrote, or the way back is closed.",
      },
      {
        level: "senior",
        q: "What can still go wrong when all traffic arrives on green at once?",
        a: "Green is **cold**: empty caches, no open database connections, code that isn't warmed up. Send it some test load first and check that it has the same size as blue. Also watch the total number of database connections, because both copies hold some. And stop scheduled jobs and queue readers on the idle copy, or the work is done twice.",
      },
    ],
    tradeoffs: [
      "The way back takes seconds, but you pay for two full copies while both run.",
      "Everyone is on one version at a time, but a bug you missed hits everyone at once.",
      "Keeping blue longer is safer and costs more.",
    ],
    numbers: [
      "Capacity during the release: 2×",
      "Argo Rollouts keeps the old pods 30 s by default. Raise it if you want time to change your mind",
    ],
  },
  refactor: [
    {
      title: "Build a second stage",
      narrative: "v2 gets its own pods beside v1. Nothing is stopped, so nobody notices.",
      insight: "The old version stays as a safety net.",
      code: "build",
      add: ["g1", "g2", "green", "blue", "b1", "b2", "svc", "users"],
    },
    {
      title: "Test it in private",
      narrative: "A second address, only for the team, leads to green.",
      insight: "The first person who tries v2 is a colleague, not a customer.",
      code: "test",
      add: ["team"],
      wire: ["team-g1", "team-g2"],
    },
    {
      title: "Move everyone with one switch",
      narrative: "The Service changes its selector from blue to green. New connections go to v2.",
      insight: "The slow work is already done, so the change itself takes seconds.",
      code: "switch",
      wire: ["team-svc", "svc-g1", "svc-g2"],
    },
    {
      title: "Keep the old stage for a while",
      narrative: "Blue keeps running without users. If v2 has a problem, turn the switch back.",
      insight: "Going back is as fast as going forward.",
      code: "keep",
    },
  ],
};
