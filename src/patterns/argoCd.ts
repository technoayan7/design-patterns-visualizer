import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

function build(config: PatternConfig): SimStep[] {
  const byHand = readBool(config, "byHand");
  const bad = readBool(config, "bad");
  const manualSync = readBool(config, "manualSync");
  const s = new Scene();
  const status = (sync: "Synced" | "OutOfSync", health: string, tone: Tone) => {
    s.prop("argo", "sync", sync, sync === "Synced" ? "success" : "warning").prop("argo", "health", health, tone);
    s.metric("list and house", sync === "Synced" ? "the same" : "different", { tone: sync === "Synced" ? "success" : "warning" });
  };

  s.infra("git", 0, 0, { caption: "config repo", title: "The list, in Git", icon: "branch", props: [{ key: "image", value: "1.4.0", tone: "accent" }, { key: "copies", value: "3", tone: "accent" }, { key: "old-worker", value: "yes" }] });
  s.infra("deploy", 0, 0, { caption: "app", title: "shop-api", icon: "boxes", status: "up", props: [{ key: "image", value: "1.4.0" }, { key: "copies", value: "3" }] });
  s.infra("worker", 0, 0, { caption: "app", title: "old-worker", icon: "box", status: "up", props: [{ key: "copies", value: "1" }] });
  s.group("cluster", { title: "kubernetes cluster", members: ["deploy", "worker"], icon: "helm" });
  s.metric("list and house", "?");
  s.step({
    title: "A list on the door",
    narrative: "Think of a house with a list on the door: *three lamps on, heating at 20*. Here the list is a folder in **Git**. It says what should run: `shop-api` 1.4.0, three copies.",
    insight: "Only the list says what is right. Everything in the cluster must follow it.",
    code: "wish",
    active: ["git"],
  });

  s.infra("argo", 0, 0, { caption: "lives in the cluster", title: "Argo CD", icon: "eye", status: "up", props: [{ key: "sync", value: "—" }, { key: "health", value: "—" }] });
  s.groupMembers("cluster", ["argo", "deploy", "worker"]);
  s.edge("git-argo", "git", "argo", { label: "reads the list" }).edge("argo-deploy", "argo", "deploy", { label: "looks and fixes" }).edge("argo-worker", "argo", "worker");
  status("Synced", "Healthy", "success");
  s.step({
    title: "A caretaker who compares",
    narrative: "**Argo CD** is the caretaker. It reads the list, walks through the house, and compares. All as written, so it says **Synced**. All apps run fine, so it says **Healthy**.",
    insight: "Two different questions: *is it what we asked for?* and *does it work?*",
    code: "compare",
    active: ["git", "argo", "deploy", "worker"],
    packet: { edge: "git-argo", label: "1.4.0, 3 copies" },
    traffic: [{ edge: "argo-deploy", label: "1.4.0, 3 copies", tone: "success", reverse: true, delay: 0.3 }],
  });

  s.infra("ci", 0, 0, { caption: "robot line", title: "Pipeline", icon: "bot", props: [{ key: "built", value: "shop-api 1.5.0" }] });
  s.edge("ci-git", "ci", "git", { label: "one line" });
  s.prop("git", "image", "1.5.0", "accent");
  s.metric("list and house", "different", { tone: "warning" });
  s.mem("last commit", "shop-api: 1.4.0 → 1.5.0", "new");
  s.step({
    title: "The pipeline changes one line",
    narrative: "A new version is built and on the shelf. The pipeline now changes **one line** in the list: image `1.5.0`. Then its work is done.",
    insight: "The pipeline never touches the cluster and has **no key** to it. A stolen pipeline key can't open the house, and whatever it writes shows up in Git.",
    code: "commit",
    active: ["ci", "git"],
    packet: { edge: "ci-git", label: "image: 1.5.0" },
  });

  status("OutOfSync", "Healthy", "success");
  s.step({
    title: "The caretaker sees the difference",
    narrative: "Argo CD looks at Git every few minutes, or at once if Git rings its bell (a **webhook**). The list says 1.5.0, the house has 1.4.0: **OutOfSync**.",
    insight: "It asks by itself, about every 3 minutes. So even a lost bell only means a short delay.",
    code: "notice",
    active: ["git", "argo", "deploy"],
    packet: { edge: "git-argo", label: "1.5.0" },
    traffic: [{ edge: "argo-deploy", label: "1.4.0", tone: "warning", reverse: true, delay: 0.5 }],
  });

  if (manualSync) {
    s.infra("mira", 0, 0, { caption: "on duty", title: "Mira", icon: "user", props: [{ key: "clicks", value: "Sync", tone: "success" }] });
    s.edge("mira-argo", "mira", "argo", { label: "looks first" });
    s.mem("auto-sync", "off", "value");
    s.step({
      title: "It waits for a yes",
      narrative: "Automatic sync is **off** here. Argo CD only shows the difference and stays yellow. Mira reads it and clicks **Sync**.",
      insight: "Good for a start, or for a very careful team. The danger: people forget to click, and yellow becomes normal.",
      code: "wait",
      active: ["mira", "argo"],
      packet: { edge: "mira-argo", label: "1.4.0 → 1.5.0?", reverse: true },
      traffic: [{ edge: "mira-argo", label: "sync", tone: "success", delay: 0.7 }],
    });
  }

  status("Synced", "Progressing", "accent");
  s.prop("deploy", "image", "1.5.0", "accent").patchInfra("deploy", { status: "busy" });
  s.step({
    title: "Sync: make the house match",
    narrative: "Argo CD gives Kubernetes the new list. Kubernetes swaps the copies **one by one**, so the shop stays open.",
    insight: "Argo CD decides *what* should run. The careful swapping is still done by Kubernetes.",
    code: "sync",
    active: ["argo", "deploy"],
    packet: { edge: "argo-deploy", label: "image 1.5.0" },
  });

  s.patchInfra("deploy", { status: "up" }).prop("deploy", "image", "1.5.0", "success");
  status("Synced", "Healthy", "success");
  s.step({
    title: "Synced and Healthy",
    narrative: "All three new copies answer their health checks. Argo CD turns **green**: the house matches the list, and it works.",
    insight: "*Synced* alone isn't enough. A broken version can be exactly what you asked for.",
    code: "health",
    active: ["argo", "deploy"],
    packet: { edge: "argo-deploy", label: "3 of 3 ok", tone: "success", reverse: true },
  });

  s.prop("git", "old-worker", "removed", "warning").remove("worker");
  s.mem("last commit", "remove old-worker", "new");
  s.step({
    title: "Crossed off the list, gone from the house",
    narrative: manualSync
      ? "You delete `old-worker` from the list. Argo CD would leave it running, so Mira syncs with the box **Prune** ticked, and it goes away."
      : "You delete `old-worker` from the list. As **prune** is switched on, Argo CD also removes it from the cluster.",
    insight: "Prune is **off** by default, so nobody deletes things by accident. Without it, forgotten apps run and cost money for years.",
    code: "prune",
    active: ["git", "argo"],
    packet: { edge: "git-argo", label: "no old-worker" },
  });

  if (byHand) {
    s.infra("ravi", 0, 0, { caption: "kubectl, by hand", title: "Ravi", icon: "user", props: [{ key: "types", value: "scale to 1" }] });
    s.edge("ravi-deploy", "ravi", "deploy", { label: "by hand", variant: "chaos" });
    s.prop("deploy", "copies", "1", "danger");
    status("OutOfSync", "Healthy", "success");
    s.step({
      title: "Somebody turns off two lamps",
      narrative: "Ravi thinks he's in the test cluster and types `kubectl scale … --replicas=1`. Production now runs **one** copy. The list still says three.",
      insight: "A change that isn't in the list is called **drift**. In most teams nobody would notice until the evening rush.",
      code: "drift",
      active: ["ravi", "deploy", "argo"],
      packet: { edge: "ravi-deploy", label: "copies: 1", tone: "danger" },
      traffic: [{ edge: "argo-deploy", label: "only 1?", tone: "warning", reverse: true, delay: 0.7 }],
    });
    s.prop("deploy", "copies", "3", "success").remove("ravi");
    status("Synced", "Healthy", "success");
    s.step({
      title: manualSync ? "Mira puts it right" : "The caretaker turns them on again",
      narrative: manualSync
        ? "With auto-sync off, Argo CD only shows yellow. Mira sees it, clicks **Sync**, and there are three copies again."
        : "**Self-heal** is on. A few seconds later Argo CD sets it back to **three**, all by itself.",
      insight: "If Ravi really needs one copy, he changes the list. Then others can see it, and it stays.",
      code: "heal",
      active: ["argo", "deploy"],
      packet: { edge: "argo-deploy", label: "copies: 3", tone: "success" },
    });
  }

  if (bad) {
    s.prop("git", "image", "1.6.0", "accent").prop("deploy", "image", "1.5.0 + broken 1.6.0", "danger").patchInfra("deploy", { status: "busy" });
    s.mem("last commit", "shop-api: 1.5.0 → 1.6.0", "error");
    status("Synced", "Degraded", "danger");
    s.step({
      title: "Version 1.6.0 doesn't start",
      narrative: "The next version crashes at start. Kubernetes keeps the three old copies, so customers notice nothing. Argo CD says **Synced**, but **Degraded**.",
      insight: "Argo CD does what the list says, even if the list is wrong. It doesn't go back by itself.",
      code: "bad",
      active: ["git", "argo", "deploy"],
      packet: { edge: "argo-deploy", label: "image 1.6.0" },
      traffic: [{ edge: "argo-deploy", label: "crashes", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("git", "image", "1.5.0", "success").prop("deploy", "image", "1.5.0", "success").patchInfra("deploy", { status: "up" });
    s.mem("last commit", "Revert \"1.6.0\"", "new");
    status("Synced", "Healthy", "success");
    s.step({
      title: "Go back with git revert",
      narrative: "You undo the last change in Git: `git revert`. The list says 1.5.0 again, and Argo CD brings the house back. No other tool is needed.",
      insight: "Going back is just one more change to the list, with a name and a reason next to it.",
      code: "revert",
      active: ["git", "argo", "deploy"],
      packet: { edge: "git-argo", label: "1.5.0 again", tone: "success" },
      traffic: [{ edge: "argo-deploy", label: "image 1.5.0", tone: "success", delay: 0.6 }],
    });
  }

  s.mem("history", "who, when, why, for every change", "ref");
  s.step({
    title: "The list is also the diary",
    narrative: "*What runs in production? Who changed it on Tuesday?* You read it in Git. And if the cluster burns down, a new one gets the same list.",
    insight: "One small thing stays out of the list: **passwords**. Git remembers everything forever, so keep them in a vault.",
    code: "log",
    active: ["git", "argo", "deploy"],
    packet: { edge: "git-argo", label: "the whole list", tone: "success" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("ci", 0, 0, { caption: "robot line", title: "Pipeline", icon: "bot", props: [{ key: "cluster key", value: "admin", tone: "warning" }] });
  s.infra("deploy", 0, 0, { caption: "app", title: "shop-api", icon: "boxes", status: "up", props: [{ key: "image", value: "1.4.0" }, { key: "memory", value: "256 MB" }] });
  s.group("cluster", { title: "kubernetes cluster", members: ["deploy"], icon: "helm" });
  s.edge("ci-deploy", "ci", "deploy", { label: "kubectl apply", variant: "chaos" });
  s.mem("files in Git", "memory: 256 MB", "ref").mem("in the cluster", "memory: 256 MB", "value");
  s.metric("differences", "0");
  s.step({
    title: "The pipeline gets a master key",
    narrative: "The pipeline runs `kubectl apply` itself. So it needs a key to the cluster, and to save time it gets the **admin** key.",
    insight: "It's quick to set up. But the most powerful key you have now lies in another system.",
    code: "key",
    active: ["ci", "deploy"],
    packet: { edge: "ci-deploy", label: "apply" },
  });

  s.infra("ravi", 0, 0, { caption: "2 am, on call", title: "Ravi", icon: "user", props: [{ key: "types", value: "kubectl edit" }] });
  s.edge("ravi-deploy", "ravi", "deploy", { label: "by hand", variant: "chaos" });
  s.prop("deploy", "memory", "512 MB", "warning");
  s.mem("in the cluster", "memory: 512 MB", "error").metric("differences", "1, unknown", { tone: "warning" });
  s.step({
    title: "A fix at 2 am",
    narrative: "The app runs out of memory at night. Ravi types `kubectl edit` and gives it **512 MB**. The shop is up again, and he goes back to bed.",
    insight: "The fix is right. But it's only in the cluster, and not in Git.",
    code: "edit",
    active: ["ravi", "deploy"],
    packet: { edge: "ravi-deploy", label: "512 MB" },
  });

  s.metric("days unnoticed", "5", { tone: "warning" });
  s.step({
    title: "Nobody compares",
    narrative: "The files say 256, the cluster says 512. The pipeline only runs when somebody pushes, and it never **looks** at the cluster.",
    insight: "It throws things over the wall. What happens behind the wall, it doesn't know.",
    code: "nobody",
    active: ["ci", "deploy"],
  });

  s.prop("deploy", "memory", "256 MB", "danger").prop("deploy", "image", "1.4.1").patchInfra("deploy", { status: "down" });
  s.mem("in the cluster", "memory: 256 MB", "error").metric("differences", "0, and down", { tone: "danger" });
  s.step({
    title: "The next release undoes the fix",
    narrative: "On Friday someone corrects a typo and pushes. The pipeline applies the old files, memory goes back to **256 MB**, and the shop falls over again.",
    insight: "A typo fix took down the shop. Nobody will look for the reason there.",
    code: "undo",
    active: ["ci", "deploy"],
    packet: { edge: "ci-deploy", label: "256 MB", tone: "danger" },
  });

  s.prop("ci", "cluster key", "stolen", "danger").prop("deploy", "memory", "512 MB").patchInfra("deploy", { status: "up" });
  s.mem("files in Git", "memory: 512 MB", "ref").mem("in the cluster", "memory: 512 MB", "value").metric("differences", "0", { tone: "neutral" });
  s.step({
    title: "And the key leaks",
    narrative: "Months later, a bad add-on in the pipeline prints all secrets into a log. With the admin key, a stranger can now do **anything** in your cluster.",
    insight: "The best key is one that doesn't exist. If the cluster fetches its own changes, nobody outside needs one.",
    code: "leak",
    active: ["ci", "deploy"],
    packet: { edge: "ci-deploy", label: "a stranger", tone: "danger" },
  });
  return s.steps;
}

export const argoCd: PatternDefinition = {
  ...lessonInfo("argoCd"),
  intent: "Git holds the list of what should run. Argo CD, inside the cluster, compares it with reality all the time and makes the cluster follow.",
  controls: [
    { type: "toggle", key: "byHand", label: "Someone uses kubectl", icon: "user" },
    { type: "toggle", key: "bad", label: "A bad version", icon: "bug" },
    { type: "toggle", key: "manualSync", label: "Auto-sync off", icon: "power" },
  ],
  defaultConfig: { byHand: false, bad: false, manualSync: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/argoCd"),
  anti: { title: "The pipeline pushes with an admin key", build: buildAnti },
  guide: {
    useWhen: [
      "You run apps on **Kubernetes** and more than a few people change them.",
      "You have several clusters or environments that must follow the same rules.",
      "You need to show who changed production, when and why.",
    ],
    avoidWhen: [
      "You don't use Kubernetes. Argo CD only looks after clusters.",
      "One small app and one person: a pipeline with a small, limited key is easier.",
      "Your team still needs to change things by hand every day. Fix that first, or self-heal will fight you.",
    ],
    related: [
      { id: "cicd", note: "The robot line that tests and builds. It ends with one commit to the list." },
      { id: "helm", note: "Templates for the list. Argo CD can fill them in and apply the result." },
      { id: "rollingUpdate", note: "What Kubernetes does after the sync: swap copies one by one." },
    ],
  },
  interview: {
    pitch:
      "GitOps means **Git holds the desired state**, and something inside the cluster keeps pulling it in. With Argo CD, my pipeline tests and builds the image and then only changes the image tag in a **config repo**. Argo CD notices, shows **OutOfSync**, applies the change and waits until the app is **Healthy**. With self-heal it undoes manual changes, and with prune it removes what I deleted from Git. A rollback is a `git revert`. And no system outside needs a key to the cluster.",
    followUps: [
      {
        level: "beginner",
        q: "What do Synced and Healthy mean?",
        a: "**Synced**: the cluster is as Git says. **Healthy**: the app really works, for example all copies are ready. A version that crashes can be *Synced* and *Degraded* at the same time.",
      },
      {
        level: "beginner",
        q: "What's the difference between push and pull deployment?",
        a: "**Push**: the pipeline goes into the cluster and changes it, so it needs a key. **Pull**: a program in the cluster fetches the wish from Git. No key leaves the cluster, and it also notices when somebody changes things by hand.",
      },
      {
        level: "experienced",
        q: "How do you roll back?",
        a: "With `git revert` in the config repo. Argo CD also has a rollback button, but it **doesn't work while auto-sync is on**, and Git would then say something else than the cluster. If minutes matter, I point the webhook at Argo CD, so it doesn't wait for the next look.",
      },
      {
        level: "experienced",
        q: "An autoscaler changes the number of copies. Doesn't Argo CD fight it?",
        a: "Yes, if the number is also in Git. Best is to **leave out** `replicas` in the file, so only the autoscaler decides. Or I list this field under `ignoreDifferences`, together with the sync option `RespectIgnoreDifferences=true`.",
      },
      {
        level: "experienced",
        q: "Where do secrets go, if everything is in Git?",
        a: "Not into Git as plain text. Either Git holds only a **pointer** and a tool such as External Secrets fetches the value from a vault. Or the secret is stored **encrypted** (Sealed Secrets, SOPS) and only the cluster can open it.",
      },
      {
        level: "senior",
        q: "How do you manage 200 apps on 10 clusters?",
        a: "Not by writing 2,000 Application files. An **ApplicationSet** makes them from a pattern: one for each folder in Git and each cluster. *App of apps* is the older, simpler way: one Application whose folder holds the others. I group apps in **projects** that limit which repos and clusters a team may use, and I roll out to test clusters first.",
      },
      {
        level: "senior",
        q: "What are the dangers of GitOps, and how do you limit them?",
        a: "One wrong merge can delete a lot, everywhere, in minutes. So the config repo has reviews and protected branches, prune is off for precious things such as disks, and changes go one environment at a time. Argo CD itself is a powerful target: login through the company account, few admins, and a plan for when **Git is down**. Then running apps go on, but nothing changes.",
      },
    ],
    tradeoffs: [
      "Git shows everything that should run, but a quick change by hand is no longer possible. That's the point, and at first it annoys people.",
      "A separate config repo keeps app code and settings apart. It also means two repos to change and one more place to look.",
      "Auto-sync with self-heal is always right and fast. It also spreads a mistake quickly, so reviews matter more.",
    ],
    numbers: [
      "Argo CD looks at Git every 2 to 3 minutes by default. With a webhook: seconds",
      "Self-heal acts about 5 seconds after it sees a change by hand",
      "Prune and self-heal are both **off** until you switch them on",
    ],
  },
  refactor: [
    {
      title: "Take the key away from the pipeline",
      narrative: "The pipeline no longer runs `kubectl`. It only writes the new version into a list in Git.",
      insight: "What isn't there can't be stolen.",
      code: "commit",
      cut: ["ci-deploy"],
      add: ["ci", "git"],
      wire: ["ci-git"],
    },
    {
      title: "Put a caretaker into the cluster",
      narrative: "Argo CD moves in. It reads the list and makes the cluster follow.",
      insight: "Changes are now **pulled** from inside, not pushed from outside.",
      code: "sync",
      add: ["argo", "deploy", "cluster"],
      wire: ["git-argo", "argo-deploy"],
    },
    {
      title: "Changes by hand don't last",
      narrative: "With self-heal on, Ravi's `kubectl edit` is undone in seconds. So the 2 am fix goes into Git, where it stays.",
      insight: "The next release can't quietly undo it anymore.",
      code: "heal",
      cut: ["ravi"],
    },
  ],
};
