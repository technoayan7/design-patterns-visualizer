import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Move = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

function stage(s: Scene, pods: boolean) {
  s.infra("users", 0, 0, { caption: "clients", title: "100 shoppers", icon: "users", props: [{ key: "on v2", value: "0" }] });
  s.infra("router", 0, 0, {
    caption: pods ? "service" : "traffic router",
    title: "shop.com",
    icon: "split",
    props: [{ key: "v1 · v2", value: "100% · 0%" }],
  });
  s.infra("stable", 0, 0, { caption: "stable", title: "Shop v1", icon: "box", status: "up", load: 0.6, props: [{ key: "pods", value: "4" }] });
  s.edge("users-router", "users", "router");
  s.edge("router-stable", "router", "stable");
}

function build(config: PatternConfig): SimStep[] {
  const bug = readBool(config, "bug");
  const quiet = readBool(config, "quiet");
  const pods = readBool(config, "pods");
  const s = new Scene();
  stage(s, pods);
  s.infra("prom", 0, 0, { caption: "numbers over time", title: "Prometheus", icon: "chart", status: "up", props: [{ key: "v1 errors", value: "0.4%" }] });
  s.infra("argo", 0, 0, { caption: "decides the next step", title: "Argo Rollouts", icon: "settings", props: [{ key: "plan", value: pods ? "25 → 50 → 100" : "5 → 25 → 50 → 100" }] });
  s.edge("stable-prom", "stable", "prom");
  s.edge("argo-router", "argo", "router", { label: "share" });
  s.edge("argo-prom", "argo", "prom", { label: "asks" });

  const perMinute = quiet ? 20 : 10_000;
  /** Sets how many of 100 people see v2, everywhere it is shown. */
  const share = (v2: number) => {
    s.prop("router", "v1 · v2", `${100 - v2}% · ${v2}%`, v2 ? "accent" : "neutral").prop("users", "on v2", v2, v2 ? "accent" : "neutral");
    s.patchInfra("stable", { load: 0.6 * (1 - v2 / 100) + 0.02 });
    if (s.has("canary")) s.patchInfra("canary", { load: 0.6 * (v2 / 100) + 0.02 });
    s.metric("people on v2", `${v2} in 100`, { bar: v2 / 100 });
  };
  /** 100 people arrive, and the router sends some of them to v2. */
  const crowd = (v2: number, bad = false): { packet: Move; traffic: Move[] } => ({
    packet: { edge: "users-router", label: "100 people" },
    traffic: [
      ...(v2 < 100 ? [{ edge: "router-stable", label: `${100 - v2} people`, delay: 0.3 }] : []),
      ...(v2 > 0 ? [{ edge: "router-canary", label: `${v2} people`, tone: bad ? ("danger" as const) : ("success" as const), delay: 0.45 }] : []),
    ],
  });

  share(0);
  s.metric("requests", `${perMinute.toLocaleString("en")} / min`, { bar: quiet ? 0.02 : 0.6 });
  s.mem("everyone gets", "v1");
  s.step({
    title: "Everyone eats the old soup",
    narrative: "A cook has a new soup. He doesn't serve it to the whole room: he lets **a few guests taste it first**. Here the soup is **v2** of the shop, and all 100 people are still on v1.",
    insight: "Tests can't find every bug. Real people do things that nobody thought of.",
    code: "stable",
    active: ["users", "router", "stable"],
    ...crowd(0),
  });

  const first = pods ? 25 : 5;
  s.infra("canary", 0, 0, { caption: "canary", title: "Shop v2", icon: "flask", status: "up", props: [{ key: "pods", value: "1" }] });
  s.edge("router-canary", "router", "canary");
  s.edge("canary-prom", "canary", "prom");
  if (pods) s.prop("stable", "pods", "3");
  share(first);
  s.mem("step", `${first}% on v2`, "new").mem("everyone gets", "v1 or v2", "value");
  s.step(
    pods
      ? {
          title: "One pod of four is 25%",
          narrative: "You want 5%, but a plain **Service** just takes turns between pods. There are 4 pods, 1 of them is new, so **25 in 100** people get v2.",
          insight: "Without a router, the share is the number of pods. For 5% you would need 1 new pod among **20**.",
          code: "pods",
          active: ["argo", "router", "stable", "canary"],
          packet: { edge: "argo-router", label: "1 pod of 4" },
          traffic: crowd(first).traffic,
        }
      : {
          title: "5 in 100 people get v2",
          narrative: "One new pod starts. The router now sends **5 of every 100** people to v2. The other 95 notice nothing.",
          insight: "If v2 is bad, only 5 people have a bad day instead of 100.",
          code: "split",
          active: ["argo", "router", "canary"],
          packet: { edge: "argo-router", label: "v2: 5%" },
          traffic: crowd(first).traffic,
        },
  );

  s.prop("prom", "v2 errors", "counting…", "warning");
  s.step({
    title: "Count v1 and v2 apart",
    narrative: "Both versions report their numbers all the time: how many requests, how many errors, how long they took. Prometheus stores them **with the version**.",
    insight: "Mixed together, 5 unhappy people disappear in the average. Look at v2 alone.",
    code: "measure",
    active: ["stable", "canary", "prom"],
    packet: { edge: "stable-prom", label: "v1 numbers" },
    traffic: [
      { edge: "canary-prom", label: "v2 numbers", tone: "success", delay: 0.25 },
      { edge: "stable-prom", label: "v1 numbers", delay: 0.6 },
      { edge: "canary-prom", label: "v2 numbers", tone: "success", delay: 0.85 },
    ],
  });

  let now = first;
  let seen = (perMinute * 5 * now) / 100;
  if (quiet) {
    s.prop("prom", "v2 errors", `1 of ${seen}`, "warning");
    s.mem("check", `1 of ${seen} failed: can't tell`, "error");
    s.metric("v2 requests seen", seen, { tone: "warning", bar: 0.03 });
    s.step({
      title: "Too few people to judge",
      narrative: `It's a quiet night. In 5 minutes, v2 got only **${seen} requests**, and one failed. That's ${100 / seen}%. Is v2 bad, or was it bad luck? **Nobody can say.**`,
      insight: "A check needs enough requests. With too few, the honest answer is \"I don't know\", so the release **waits**.",
      code: "little",
      active: ["argo", "prom", "canary"],
      packet: { edge: "argo-prom", label: "is v2 ok?" },
      traffic: [{ edge: "argo-prom", label: "can't tell", tone: "warning", reverse: true, delay: 0.7 }],
    });
    now = 50;
    seen = (perMinute * 60 * now) / 100;
    s.prop("stable", "pods", pods ? "2" : "4").prop("canary", "pods", "2");
    share(now);
    s.mem("step", "50% on v2, for an hour", "new").free("check");
    s.metric("v2 requests seen", seen, { tone: "success", bar: 0.6 });
    s.step({
      title: "Take more people, or more time",
      narrative: `They let **half** of the people try v2 for a full **hour**. That's ${seen} requests, enough to spot a big problem.`,
      insight: "Small services need a bigger share or a longer wait. Copying \"5% for 5 minutes\" from a big company doesn't work here.",
      code: "more",
      active: ["argo", "router", "canary"],
      packet: { edge: "argo-router", label: "v2: 50%" },
      traffic: crowd(now).traffic,
    });
  }

  const failed = Math.round(seen * (bug ? 0.08 : 0.004));
  const rate = bug ? "8%" : quiet ? `${((failed / seen) * 100).toFixed(1)}%` : "0.4%";
  s.metric("v2 requests seen", seen.toLocaleString("en"), { tone: "success", bar: 0.6 });
  if (bug) {
    s.patchInfra("canary", { status: "busy" });
    s.prop("prom", "v2 errors", rate, "danger");
    s.mem("check", `v2 ${rate} · v1 0.4%`, "error");
    s.step({
      title: "v2 fails 20 times more often",
      narrative: `Argo Rollouts asks for the numbers. v2 failed **${failed.toLocaleString("en")} of ${seen.toLocaleString("en")}** requests, so ${rate}. v1 is at 0.4% at the same moment.`,
      insight: "Compare with v1 **at the same time**, not with yesterday. If both get worse, the cause is somewhere else.",
      code: "compare",
      active: ["argo", "prom", "canary"],
      packet: { edge: "argo-prom", label: "is v2 ok?" },
      traffic: [{ edge: "argo-prom", label: "no: 8% errors", tone: "danger", reverse: true, delay: 0.7 }],
    });
    share(0);
    s.prop("stable", "pods", "4");
    s.prop("argo", "result", "stopped", "danger");
    s.mem("step", "0% on v2", "new").mem("everyone gets", "v1", "new");
    s.step({
      title: "Back to 0%, by itself",
      narrative: "The check failed, so Argo Rollouts sends everyone back to v1. **Nobody had to wake up** for it, and v1 was running the whole time.",
      insight: `At most ${now} in 100 people met the bug, for ${quiet ? "about an hour" : "a few minutes"}. All at once, it would have been everyone.`,
      code: "rollback",
      active: ["argo", "router", "stable"],
      packet: { edge: "argo-router", label: "v2: 0%", tone: "danger" },
      traffic: [
        { edge: "users-router", label: "100 people", delay: 0.4 },
        { edge: "router-stable", label: "100 people", tone: "success", delay: 0.75 },
      ],
    });
    s.remove("canary");
    s.prop("prom", "v2 errors", "saved for later");
    s.mem("next", "fix the bug, ship v3", "ref");
    s.step({
      title: "Fix it and try again",
      narrative: "The bad pod is removed. The team looks at the failed requests, fixes the bug and starts again at the first small step.",
      insight: "A failed canary isn't a failed team. The system did its job.",
      code: "split",
      active: ["users", "router", "stable"],
      ...crowd(0),
    });
    return s.steps;
  }

  s.prop("prom", "v2 errors", rate, "success");
  s.mem("check", `v2 ${rate} · v1 0.4%`, "new");
  s.step({
    title: "Ask: is v2 as good as v1?",
    narrative: `Argo Rollouts asks Prometheus. v2 failed **${failed.toLocaleString("en")} of ${seen.toLocaleString("en")}** requests, so ${rate}. v1 has 0.4% too. It's as fast as v1, so v2 **passes**.`,
    insight: "The rule is written down before the release: \"below 1% errors is fine\". No long discussion at night.",
    code: "compare",
    active: ["argo", "prom"],
    packet: { edge: "argo-prom", label: "is v2 ok?" },
    traffic: [{ edge: "argo-prom", label: "yes ✓", tone: "success", reverse: true, delay: 0.7 }],
  });

  if (now < 25) {
    share(25);
    s.prop("stable", "pods", "4").prop("canary", "pods", "1");
    s.mem("step", "25% on v2", "new");
    s.step({
      title: "Now 25 in 100",
      narrative: "The next step is **25%**. The numbers are watched again, now with five times more people on v2.",
      insight: "Some problems only show with more people, such as a full database or a slow cache.",
      code: "promote",
      active: ["argo", "router", "canary"],
      packet: { edge: "argo-router", label: "v2: 25%" },
      traffic: crowd(25).traffic,
    });
  }
  if (now < 50) {
    share(50);
    s.prop("stable", "pods", pods ? "2" : "4").prop("canary", "pods", "2");
    s.mem("step", "50% on v2", "new");
    s.step({
      title: "Half and half",
      narrative: "At 50% the check passes again. A shopper who got v2 should **stay on v2** when they come back, so the page doesn't change with every click.",
      insight: "Choose by user, not by request: turn the user's id into a number from 0 to 99, and compare it with the share.",
      code: "sticky",
      active: ["users", "router", "stable", "canary"],
      ...crowd(50),
    });
  }

  share(100);
  s.prop("canary", "pods", "4");
  s.patchInfra("canary", { caption: "the new stable" });
  s.remove("stable");
  s.prop("argo", "result", "done", "success");
  s.mem("step", "100% on v2", "new").mem("everyone gets", "v2", "new").free("check");
  s.step({
    title: "v2 is the new normal",
    narrative: "All 100 people are on v2, and the old pods are stopped. At the next release, v2 is the **stable** one and v3 has to prove itself.",
    insight: "It took longer than one big switch. In return, a bug never had the chance to reach everyone.",
    code: "full",
    active: ["users", "router", "canary"],
    ...crowd(100),
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  stage(s, false);
  s.metric("people with errors", "0 in 100", { tone: "success", bar: 0 });
  s.mem("everyone gets", "v1");
  const all = (label: string, bad: boolean): { packet: Move; traffic: Move[] } => ({
    packet: { edge: "users-router", label: "100 people" },
    traffic: [
      { edge: "router-stable", label: "100 people", tone: bad ? "danger" : undefined, delay: 0.35 },
      { edge: "users-router", label, tone: bad ? "danger" : "success", reverse: true, delay: 0.95 },
    ],
  });
  s.step({
    title: "All tests are green",
    narrative: "v2 passed every test. The team is sure about it, so it goes to **everyone** in one step.",
    insight: "Tests check what you thought of. Real people do the rest.",
    code: "tests",
    active: ["users", "router", "stable"],
    ...all("fine", false),
  });
  s.patchInfra("stable", { caption: "the only version", title: "Shop v2" });
  s.prop("router", "v1 · v2", "0% · 100%", "danger").prop("users", "on v2", "100", "danger");
  s.mem("everyone gets", "v2", "new");
  s.step({
    title: "100% at once",
    narrative: "One minute later, all 100 people are on v2. v1 is gone.",
    insight: "Nobody is left on the old version, so there is nothing to compare with.",
    code: "all",
    active: ["router", "stable"],
    ...all("fine?", false),
  });
  s.patchInfra("stable", { status: "busy", load: 0.9 });
  s.metric("people with errors", "8 in 100", { tone: "danger", bar: 0.4 });
  s.mem("bug", "old phones can't pay", "error");
  s.step({
    title: "Everyone meets the bug",
    narrative: "People with an older phone can't pay. That's **8 in 100**, of *all* shoppers in the country.",
    insight: "With 5% on v2, less than 1 in 200 people would have seen it.",
    code: "bug",
    active: ["users", "stable"],
    ...all("can't pay ✗", true),
  });
  s.metric("noticed after", "40 min", { tone: "danger", bar: 0.8 });
  s.prop("users", "mood", "angry", "danger");
  s.step({
    title: "Nobody is watching",
    narrative: "The release said \"done\", so the team went for lunch. They hear about it **40 minutes later**, from the help desk.",
    insight: "Without a check after each step, your users do the checking.",
    code: "late",
    active: ["users"],
    packet: { edge: "users-router", label: "help!", tone: "danger" },
  });
  return s.steps;
}

export const canary: PatternDefinition = {
  ...lessonInfo("canary"),
  intent: "Give the new version to a few people first. Watch its numbers, then give it to more, or take it back before most people have seen it.",
  controls: [
    { type: "toggle", key: "bug", label: "v2 has a bug", icon: "bug" },
    { type: "toggle", key: "quiet", label: "Few visitors", icon: "userMinus" },
    { type: "toggle", key: "pods", label: "No router, only pods", icon: "boxes" },
  ],
  defaultConfig: { bug: false, quiet: false, pods: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/canary"),
  anti: { title: "Everyone gets it at once", build: buildAnti },
  guide: {
    useWhen: [
      "Many people use the service, and a bug for all of them would be expensive.",
      "You already measure errors and speed **per version**. Without numbers, a canary is only a slow release.",
      "You release often and want a machine to stop a bad version, even at night.",
    ],
    avoidWhen: [
      "You have few visitors: 5% of almost nothing tells you nothing. Use **blue-green** and good tests.",
      "v1 and v2 can't run at the same time, for example because of a database change.",
      "You want to show a feature only to some customers. That's a **feature flag**, not a release.",
    ],
    related: [
      { id: "blueGreen", note: "Also keeps the old version ready, but moves everyone in one switch." },
      { id: "rollingUpdate", note: "Swaps pods step by step too, but only checks if they're alive, not if users are happy." },
      { id: "prometheus", note: "Collects the numbers that decide if the canary goes on or goes back." },
    ],
  },
  interview: {
    pitch:
      "A **canary release** gives the new version to a small share of users, for example 5%, while the rest stay on the stable one. I compare errors and latency of both versions at the same time. If v2 is as good, I go to 25%, 50% and 100%. If not, the share goes back to 0% automatically, and most users never saw the bug. It needs a way to split traffic, numbers per version, and enough requests to judge.",
    followUps: [
      {
        level: "beginner",
        q: "Why is it called a canary?",
        a: "Miners used to take a small bird, a canary, into the mine. It felt bad air before the people did, so it was an early warning. Here, a few users are the early warning for the rest.",
      },
      {
        level: "beginner",
        q: "Canary or blue-green?",
        a: "**Blue-green** moves everyone at once, and back at once. **Canary** moves a few people at a time, so a bug hits fewer users, but it takes longer and you need good numbers. Many teams use canary for busy services and blue-green for quiet ones.",
      },
      {
        level: "experienced",
        q: "How do you send exactly 5% to the new version?",
        a: "With a plain Kubernetes Service the share follows the number of pods, so 5% needs 1 new pod among 20. For exact shares, use something that can split traffic by weight: a cloud load balancer, a Gateway or a service mesh. **Argo Rollouts** changes the weights there for you.",
      },
      {
        level: "experienced",
        q: "What do you compare, and with what?",
        a: "Share of failed requests, p95 latency, and one business number, such as paid orders. Compare with the **stable version in the same minutes**. Yesterday had other traffic. Some teams also start a fresh copy of v1 as a *baseline*, because a pod that just started is always a bit slower.",
      },
      {
        level: "experienced",
        q: "Feature flag or canary?",
        a: "A canary tests a **build**: is this code healthy? A **feature flag** decides who sees a **feature**: the code is already everywhere, and you switch it on per user. They work well together: canary the code with the flag off, then switch the flag on step by step.",
      },
      {
        level: "senior",
        q: "How much traffic do you need before you can judge?",
        a: "Enough to see the difference you care about. If v1 fails 0.4% of requests and you want to notice 1%, a few hundred requests aren't enough: you'd expect only a handful of errors. Think in **thousands**. If you can't get them, take a bigger share, wait longer, or look only for big problems.",
      },
      {
        level: "senior",
        q: "What can a canary miss?",
        a: "Slow problems, such as a memory leak that shows after a day. Problems that need full load. Problems of a small group that isn't in the 5%. And damage that a rollback can't undo, such as wrong data already written. So keep the old version ready for a while after 100%, and be careful with data changes.",
      },
    ],
    tradeoffs: [
      "Few users meet a bug, but the release takes longer and two versions run at the same time.",
      "Automatic checks work at night, but a bad rule stops good releases or lets bad ones through.",
      "A small first share is safer, but needs more time until the numbers mean something.",
    ],
    numbers: [
      "Common steps: 5% → 25% → 50% → 100%, with 5–30 minutes between them",
      "10,000 requests a minute × 5% × 5 minutes = 2,500 requests on v2",
      "Share by pods: 1 of 4 = 25%, 1 of 20 = 5%",
    ],
  },
  refactor: [
    {
      title: "Put v2 beside v1",
      narrative: "v2 gets its own small copy. v1 stays and keeps most of the people.",
      insight: "The old version isn't replaced. It's still working for 95 people.",
      code: "stable",
      add: ["canary", "stable"],
    },
    {
      title: "Send only a few people there",
      narrative: "The router gives 5 in 100 people to v2.",
      insight: "The share is one number, so it's easy to raise and easy to set back to 0.",
      code: "split",
      add: ["router", "users"],
      wire: ["router-canary"],
    },
    {
      title: "Measure both versions apart",
      narrative: "Prometheus stores errors and speed of v1 and v2 separately.",
      insight: "Now there is something to compare with.",
      code: "measure",
      add: ["prom"],
      wire: ["stable-prom", "canary-prom"],
    },
    {
      title: "Let the numbers decide",
      narrative: "Argo Rollouts asks for the numbers after each step. Good: more people. Bad: back to 0%.",
      insight: "The way back needs no person and no meeting.",
      code: "compare",
      add: ["argo"],
      wire: ["argo-prom", "argo-router"],
    },
  ],
};
