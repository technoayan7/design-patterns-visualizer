import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const OLD = "9d4e0f";
const TOTAL = 11;

function build(config: PatternConfig): SimStep[] {
  const testFails = readBool(config, "testFails");
  const approval = readBool(config, "approval");
  const deployFails = readBool(config, "deployFails");
  const s = new Scene();
  const clock = (min: number) => s.metric("since the push", `${min} min`, { tone: "accent", bar: min / TOTAL });
  const live = (commit: string, tone: "success" | "danger" | "neutral" = "neutral") => {
    s.metric("live version", commit, { tone });
    s.prop("prod", "runs", commit, tone === "neutral" ? undefined : tone);
  };
  let commit = "a1b2c3";

  s.infra("dev", 0, 0, { caption: "git push", title: "You", icon: "code", props: [{ key: "commit", value: commit, tone: "accent" }] });
  s.infra("test", 0, 0, { caption: "station 1", title: "Tests", icon: "flask", props: [{ key: "result", value: "—" }] });
  s.infra("build", 0, 0, { caption: "station 2", title: "Pack the image", icon: "package", props: [{ key: "image", value: "—" }] });
  s.infra("deploy", 0, 0, { caption: "station 3", title: "Deliver", icon: "truck", props: [{ key: "next", value: "—" }] });
  s.group("line", { title: "the robot line", members: ["test", "build", "deploy"], icon: "bot" });
  s.infra("prod", 0, 0, { caption: "real customers", title: "Production", icon: "globe", status: "up", props: [{ key: "runs", value: OLD }] });
  s.edge("dev-test", "dev", "test", { label: "push" }).edge("test-build", "test", "build", { label: "all green" }).edge("build-deploy", "build", "deploy", { label: "ready" }).edge("deploy-prod", "deploy", "prod", { label: "deliver" });
  clock(0);
  live(OLD);
  s.step({
    title: "One push starts the line",
    narrative: "You finish a small change and push it. That's all you do. Like a belt in a factory, a line of **robots** takes over from here.",
    insight: "Every change walks the same way, on Monday morning and on Friday evening.",
    code: "push",
    active: ["dev", "test"],
    packet: { edge: "dev-test", label: commit },
  });

  if (testFails) {
    s.prop("test", "result", "213 ok, 1 failed", "danger").patchInfra("test", { tone: "danger" });
    clock(3);
    s.mem("the line", "stopped at tests", "error");
    s.step({
      title: "One test is red: the line stops",
      narrative: "214 tests run, and **one fails**: a discount is counted twice. The belt stops here. Nothing is built, nothing is delivered, and you get a message.",
      insight: "You hear it after 3 minutes, while the code is still fresh in your head. Customers never see it.",
      code: "red",
      active: ["test", "dev"],
      packet: { edge: "dev-test", label: "1 test failed", tone: "danger", reverse: true },
    });
    commit = "b7c8d9";
    s.prop("dev", "commit", commit, "accent").prop("test", "result", "—").patchInfra("test", { tone: undefined }).free("the line");
    clock(0);
    s.step({
      title: "Fix it and push again",
      narrative: "You repair the discount and push. The line starts **from the beginning**, with the new commit.",
      insight: "No shortcuts for a *tiny fix*. The robots don't mind doing it all again.",
      code: "push",
      active: ["dev", "test"],
      packet: { edge: "dev-test", label: commit },
    });
  }

  s.prop("test", "result", "214 of 214", "success");
  clock(3);
  s.step({
    title: "Station 1: checks and tests",
    narrative: "A robot takes a clean machine, checks the code style and runs **214 tests**. All green, so the change may go on.",
    insight: "This part is **CI**, continuous integration: everyone's small changes are joined and tested all day, not once a month.",
    code: "test",
    active: ["test", "build"],
    packet: { edge: "test-build", label: "214 ok", tone: "success" },
  });

  s.prop("build", "image", commit, "success");
  clock(5);
  s.mem("image", `shop-api:${commit}`, "new");
  s.step({
    title: "Station 2: pack it, once",
    narrative: `A robot builds the image and names it after the commit: \`${commit}\`. It's built **one time**. Everything after this uses the same box.`,
    insight: "If you build again for production, you ship something nobody has tested.",
    code: "build",
    active: ["build"],
    packet: { edge: "test-build", label: commit },
  });

  s.infra("ecr", 0, 0, { caption: "registry", title: "Image shelf", icon: "container", status: "up", props: [{ key: "newest", value: commit, tone: "success" }] });
  s.edge("build-ecr", "build", "ecr", { label: "docker push" });
  clock(6);
  s.mem("AWS login", "short pass, 1 hour", "new");
  s.step({
    title: "Onto the shelf, without a password",
    narrative: "The image goes to the registry. There is **no AWS key** saved in the pipeline. It shows who it is and gets a short pass that ends by itself. This is called **OIDC**.",
    insight: "A saved key that leaks works for years. A pass that leaks is worth nothing an hour later.",
    code: "oidc",
    active: ["build", "ecr"],
    packet: { edge: "build-ecr", label: commit, tone: "success" },
  });

  s.infra("staging", 0, 0, { caption: "a copy for testing", title: "Staging", icon: "eye", status: "up", props: [{ key: "runs", value: commit, tone: "success" }] });
  s.edge("deploy-staging", "deploy", "staging", { label: "deliver" });
  s.prop("deploy", "next", "staging", "accent");
  clock(8);
  s.step({
    title: "Station 3: first to staging",
    narrative: "**Staging** is a small copy of the real shop, without real customers. The robot delivers the image there first.",
    insight: "Many bugs only show up when the parts meet: a wrong setting, a missing table, a new address.",
    code: "staging",
    active: ["deploy", "staging"],
    packet: { edge: "build-deploy", label: "deliver it" },
    traffic: [{ edge: "deploy-staging", label: commit, delay: 0.6 }],
  });

  s.prop("staging", "smoke test", "3 of 3", "success");
  clock(9);
  s.step({
    title: "Does it even start?",
    narrative: "A **smoke test** asks three simple things: does the page open, can I log in, can I pay with a test card? Yes, yes, yes.",
    insight: "The name comes from hardware: plug it in and see if there is smoke. It's quick, and it stops the worst releases.",
    code: "smoke",
    active: ["deploy", "staging"],
    packet: { edge: "deploy-staging", label: "3 questions" },
    traffic: [{ edge: "deploy-staging", label: "3 × ok", tone: "success", reverse: true, delay: 0.7 }],
  });

  if (approval) {
    s.infra("boss", 0, 0, { caption: "one click", title: "Mira approves", icon: "user", props: [{ key: "answer", value: "yes, at 14:20", tone: "success" }] });
    s.edge("boss-deploy", "boss", "deploy", { label: "go" });
    s.prop("deploy", "next", "waits for a yes", "warning");
    s.mem("waiting for", "a person", "value");
    s.step({
      title: "The line waits for a person",
      narrative: "Your team wants a human look before customers get it. The robot stops, Mira checks staging and clicks **Approve**.",
      insight: "With this click it's called continuous **delivery**: ready at any time, a person decides when. Without it, continuous **deployment**.",
      code: "approve",
      active: ["boss", "deploy"],
      packet: { edge: "boss-deploy", label: "approve", tone: "success" },
    });
    s.free("waiting for");
  }

  s.prop("deploy", "next", "production", "accent");
  clock(11);
  live(commit, "success");
  s.step({
    title: approval ? "The same box goes to production" : "Then to production, by itself",
    narrative: approval
      ? "After the yes, the robot puts the **same image** into production, a few servers at a time."
      : "Everything is green, so the robot puts the **same image** into production, a few servers at a time. Nobody has to click.",
    insight: "Eleven minutes of machine time from your push to real customers. Small releases are easy to check and easy to undo.",
    code: "prod",
    active: ["deploy", "prod"],
    packet: { edge: "deploy-prod", label: commit, tone: "success" },
  });

  if (deployFails) {
    s.patchInfra("prod", { status: "busy", tone: "danger" }).prop("prod", "errors", "8%", "danger");
    live(commit, "danger");
    s.step({
      title: "Production is not happy",
      narrative: "Real customers do things no test thought of. The robot keeps watching after the release: errors jump from 0.1% to **8%**.",
      insight: "A release isn't finished when the files are copied. It's finished when the numbers stay calm.",
      code: "watch",
      active: ["prod", "deploy"],
      packet: { edge: "deploy-prod", label: "8% errors", tone: "danger", reverse: true },
    });
    s.patchInfra("prod", { status: "up", tone: undefined }).prop("prod", "errors", "0.1%", "success");
    s.metric("since the push", "13 min", { tone: "accent", bar: 1 });
    live(OLD, "success");
    s.mem("rollback", `${commit} → ${OLD}`, "new");
    s.step({
      title: "The robot takes it back",
      narrative: `The old image \`${OLD}\` is still on the shelf. The robot puts it back **without asking**, and two minutes later the shop is fine. Then it tells you.`,
      insight: "First get customers out of trouble, then look for the reason. Going back must be quicker than fixing.",
      code: "rollback",
      active: ["deploy", "prod"],
      packet: { edge: "deploy-prod", label: `back to ${OLD}`, tone: "success" },
    });
  } else {
    s.prop("prod", "errors", "0.1%, normal", "success");
    s.step({
      title: "Keep an eye on it",
      narrative: "For some minutes the robot watches the real shop: errors, speed, orders. All calm. If not, it would put the old version back.",
      insight: "The best teams release many times a day, because one release is small and boring.",
      code: "watch",
      active: ["prod", "deploy"],
      packet: { edge: "deploy-prod", label: "0.1% errors", tone: "success", reverse: true },
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("dev", 0, 0, { caption: "Friday, 17:10", title: "You", icon: "code", props: [{ key: "laptop has", value: "your change" }] });
  s.infra("prod", 0, 0, { caption: "real customers", title: "Production", icon: "globe", status: "up", props: [{ key: "runs", value: "last week's code" }] });
  s.edge("dev-prod", "dev", "prod", { label: "copy by hand", variant: "chaos" });
  s.metric("steps by hand", "0 of 12");
  s.step({
    title: "\"It works on my laptop\"",
    narrative: "It's Friday, 17:10. You want this out before the weekend. The way to do it is a wiki page with **12 steps**, last changed in spring.",
    insight: "The page is right until somebody changes something and forgets the page.",
    code: "laptop",
    active: ["dev"],
  });

  s.metric("steps by hand", "3 of 12", { tone: "warning", bar: 0.25 });
  s.mem("tests", "skipped, no time", "error");
  s.step({
    title: "Skip the tests, just this once",
    narrative: "The tests take ten minutes and you're in a hurry. You also forget step 2: get the newest code. **Ravi's fix** from noon isn't on your laptop.",
    insight: "A step that can be skipped will be skipped, always on the worst day.",
    code: "skip",
    active: ["dev"],
  });

  s.metric("steps by hand", "9 of 12", { tone: "warning", bar: 0.75 });
  s.prop("prod", "runs", "a mix", "warning").patchInfra("prod", { status: "busy" });
  s.step({
    title: "Copy it over",
    narrative: "You copy the files to the server and restart it by hand. For a while, half of the files are new and half are old.",
    insight: "There is no name for what runs now. It isn't any commit in Git.",
    code: "copy",
    active: ["dev", "prod"],
    packet: { edge: "dev-prod", label: "files", tone: "warning" },
    traffic: [0.3, 0.6].map((delay) => ({ edge: "dev-prod", label: "more files", tone: "warning" as const, delay })),
  });

  s.infra("users", 0, 0, { caption: "18:00", title: "Customers", icon: "users", props: [{ key: "can pay", value: "no", tone: "danger" }] });
  s.edge("users-prod", "users", "prod", { label: "pay", variant: "chaos" });
  s.patchInfra("prod", { status: "down" }).prop("prod", "runs", "broken", "danger");
  s.metric("failed payments", "100%", { tone: "danger", bar: 1 });
  s.step({
    title: "Nobody can pay",
    narrative: "Ravi's fix is gone, because your copy didn't have it. Payments fail for **everyone**, and you've closed the laptop.",
    insight: "One test would have said so in seconds.",
    code: "break",
    active: ["users", "prod"],
    packet: { edge: "users-prod", label: "pay" },
    traffic: [{ edge: "users-prod", label: "500", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.prop("dev", "laptop has", "no old version", "danger");
  s.mem("what ran before?", "nobody wrote it down", "error");
  s.step({
    title: "Go back? To what?",
    narrative: "The old files were overwritten. You and Ravi rebuild them from memory until **midnight**.",
    insight: "After an evening like this, people release less often. So each release gets bigger, and more dangerous.",
    code: "back",
    active: ["dev", "prod"],
    packet: { edge: "dev-prod", label: "try this?", tone: "danger" },
  });
  return s.steps;
}

export const cicd: PatternDefinition = {
  ...lessonInfo("cicd"),
  intent: "Let machines test, pack and deliver every change in the same way, so a release is small, quick and easy to undo.",
  controls: [
    { type: "toggle", key: "testFails", label: "A test fails", icon: "bug" },
    { type: "toggle", key: "approval", label: "A person approves", icon: "user" },
    { type: "toggle", key: "deployFails", label: "Release goes wrong", icon: "flame" },
  ],
  defaultConfig: { testFails: false, approval: false, deployFails: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/cicd"),
  anti: { title: "Deploy by hand on Friday evening", build: buildAnti },
  guide: {
    useWhen: [
      "More than one person changes the code, or real people use the result.",
      "Releases are rare, big and scary. Making them **small and often** is the cure.",
      "You must be able to say what runs right now, who changed it, and how to go back.",
    ],
    avoidWhen: [
      "A weekend experiment. Start with tests on every push, and add delivery when somebody uses it.",
      "Sending straight to production **without good tests** and without watching. Then you only ship bugs faster.",
      "A pipeline that takes an hour. People will find ways around it, so make it quick first.",
    ],
    related: [
      { id: "ecr", note: "The shelf where station 2 puts the finished image." },
      { id: "argoCd", note: "Another way to do the last station: the cluster fetches the new version itself." },
      { id: "canary", note: "A gentler release: a few customers get it first." },
    ],
  },
  interview: {
    pitch:
      "**CI** means every push is built and tested by a machine, so problems show up in minutes. **CD** means the tested result can go to production at any time. My pipeline runs the tests, builds the image **once**, names it after the commit, and pushes it with a short-lived login instead of saved keys. The same image goes to staging, gets a smoke test, and then goes to production. After the release it watches errors and **rolls back by itself** if they rise.",
    followUps: [
      {
        level: "beginner",
        q: "Continuous integration, delivery, deployment: what's the difference?",
        a: "**Integration**: every small change is merged and tested right away. **Delivery**: every good change is ready to go live, and a person decides when. **Deployment**: it goes live by itself, with no click.",
      },
      {
        level: "beginner",
        q: "Why build the image only once?",
        a: "Because then you ship exactly what you tested. A second build can pick up a newer library and behave differently. What changes between staging and production is only the **settings**, and they come from outside the image.",
      },
      {
        level: "experienced",
        q: "The pipeline takes 40 minutes. How do you speed it up?",
        a: "Measure each step first. Then **cache** what rarely changes, such as libraries and image layers. Run tests side by side on several machines. Put quick checks first, so a mistake stops the line early. In a big repository, test only what a change can touch, and run everything at night.",
      },
      {
        level: "experienced",
        q: "How does the pipeline log in to the cloud?",
        a: "With **OIDC**, not with a saved key. The CI system signs a note: *I'm repository X, branch main*. The cloud checks the signature and gives a pass for, say, an hour. The rule in the cloud must name the repository **and** the branch, or any branch could use it.",
      },
      {
        level: "experienced",
        q: "A test fails sometimes and passes on the next run. What now?",
        a: "Such a **flaky** test is worse than none, because people learn to press *run again*. I take it out of the blocking set the same day, open a ticket with an owner, and fix the reason. It's mostly waiting for a fixed time, shared data, or the order of tests.",
      },
      {
        level: "senior",
        q: "A release also changes the database. How can you still roll back?",
        a: "Make the change in steps that work with the **old and the new code**. First add the new column. Then release code that writes both. Then copy old data. Only weeks later, remove the old column. So at every point I can go back one version of the code without touching the database.",
      },
      {
        level: "senior",
        q: "How do you protect the pipeline itself?",
        a: "It can change production, so I treat it like production. Rights are small and per step. Actions from others are pinned to a **full commit id**, because a tag can be moved. Code from strangers' pull requests never sees secrets. Changes to the pipeline need a review, and production has its own protected environment.",
      },
    ],
    tradeoffs: [
      "Going live without a click is fastest, but only safe with good tests, watching and a quick way back.",
      "An approval gives calm and a paper trail. It also makes changes wait, pile up and grow.",
      "More checks catch more, and each one makes everybody wait longer. Keep the main line around ten minutes.",
    ],
    numbers: [
      "A good goal: from push to production in under 15 minutes",
      "Strong teams release on demand, several times a day",
    ],
  },
  refactor: [
    {
      title: "Let a robot run the tests",
      narrative: "A push starts the tests on a clean machine. Red means stop.",
      insight: "Nobody can skip them anymore, not even on Friday.",
      code: "test",
      cut: ["dev-prod", "users"],
      add: ["dev", "test"],
      wire: ["dev-test"],
    },
    {
      title: "Pack it once",
      narrative: "The robot builds one image, names it after the commit, and puts it on a shelf.",
      insight: "Now what runs has a name, and old versions are still there.",
      code: "build",
      add: ["build", "ecr"],
      wire: ["test-build", "build-ecr"],
    },
    {
      title: "Try it on a copy first",
      narrative: "The image goes to staging and has to answer three simple questions.",
      insight: "Mistakes in settings show up where no customer is.",
      code: "staging",
      add: ["deploy", "staging", "line"],
      wire: ["build-deploy", "deploy-staging"],
    },
    {
      title: "Deliver, watch, and undo",
      narrative: "The same image goes to production. If errors rise, the last one comes back.",
      insight: "A bad release costs two minutes, not a Friday night.",
      code: "prod",
      add: ["prod"],
      wire: ["deploy-prod"],
    },
  ],
};
