import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

/** The two places the shop runs in; both runs use the same boxes. */
function places(s: Scene, stagCopies: string, prodCopies: string) {
  s.infra("stag", 0, 0, { caption: "deployment", title: "shop", icon: "boxes", props: [{ key: "version", value: "—" }, { key: "copies", value: stagCopies }] });
  s.infra("prod", 0, 0, { caption: "deployment", title: "shop", icon: "boxes", props: [{ key: "version", value: "—" }, { key: "copies", value: prodCopies }] });
  s.group("ns-stag", { title: "namespace · staging", members: ["stag"], icon: "flask" });
  s.group("ns-prod", { title: "namespace · production", members: ["prod"], icon: "server" });
  s.group("cluster", { title: "kubernetes cluster", members: ["ns-stag", "ns-prod"], icon: "network" });
}

function build(config: PatternConfig): SimStep[] {
  const missing = readBool(config, "missing");
  const hook = readBool(config, "hook");
  const bad = readBool(config, "bad");
  const s = new Scene();

  s.infra("chart", 0, 0, {
    caption: "chart",
    title: "The recipe",
    icon: "book",
    props: [
      { key: "version", value: "1.0" },
      { key: "blanks", value: "copies, host, image" },
    ],
  });
  s.mem("replicas", "{{ .Values.replicas }}", "null").mem("host", "{{ .Values.host }}", "null");
  s.metric("copies of the YAML", "1", { tone: "success" });
  s.step({
    title: "One recipe, with blanks",
    narrative: "A good cake recipe works for 2 people or for 40: only the amounts change. A Helm **chart** is that recipe. It's a folder with your Kubernetes files, and the parts that change are **blanks**.",
    insight: "A blank looks like `{{ .Values.replicas }}`. Everything around it is normal YAML.",
    code: "chart",
    active: ["chart"],
  });

  s.infra("valS", 0, 0, { caption: "values.yaml", title: "Settings: staging", icon: "settings", props: [{ key: "copies", value: "1" }, { key: "host", value: "staging.shop.com" }] });
  s.infra("valP", 0, 0, { caption: "values-prod.yaml", title: "Settings: production", icon: "settings", props: [{ key: "copies", value: "4" }, { key: "host", value: "shop.com" }] });
  s.step({
    title: "Two small lists of settings",
    narrative: "What goes in the blanks is kept apart, in **values** files. Staging, the place for testing, needs 1 copy. Production needs 4 copies and the real name.",
    insight: "You see at a glance how the two places differ, because the difference is all that's written down.",
    code: "values",
    active: ["valS", "valP"],
  });

  s.infra("helm", 0, 0, { caption: "command-line tool", title: "Helm", icon: "helm", props: [{ key: "writes", value: "—" }] });
  s.edge("chart-helm", "chart", "helm");
  s.edge("valS-helm", "valS", "helm");
  s.edge("valP-helm", "valP", "helm");
  s.prop("helm", "writes", "finished YAML", "success");
  s.mem("replicas", "1", "new").mem("host", "staging.shop.com", "new");
  s.step({
    title: "Recipe + settings = finished YAML",
    narrative: "`helm template` puts the staging settings into the blanks and prints plain Kubernetes YAML. **Nothing is changed** in the cluster yet.",
    insight: "Helm has no magic. The result is a normal file that you can read before you use it.",
    code: "render",
    active: ["chart", "valS", "helm"],
    packet: { edge: "chart-helm", label: "copies: ___" },
    traffic: [{ edge: "valS-helm", label: "copies: 1", delay: 0.3 }],
  });

  places(s, "0", "0");
  s.edge("helm-stag", "helm", "stag");
  s.edge("helm-prod", "helm", "prod");
  s.prop("stag", "version", "1.0", "success").prop("stag", "copies", "1", "success");
  s.metric("places running", "1 of 2");
  s.step({
    title: "Install it in staging",
    narrative: "`helm install` sends the finished YAML to the cluster. What now runs there has a name, `shop`, and is called a **release**.",
    insight: "Chart = the recipe. Release = one cake you baked with it.",
    code: "install",
    active: ["helm", "stag"],
    packet: { edge: "helm-stag", label: "install 1.0" },
  });

  if (missing) {
    s.prop("valP", "image", "(forgotten)", "danger").prop("helm", "writes", "nothing: error", "danger");
    s.mem("image.tag", "missing", "error");
    s.step({
      title: "A blank stays empty: Helm stops",
      narrative: "Someone forgot to say which **image** production should run. The recipe marks this blank as `required`, so Helm stops with a clear message.",
      insight: "It fails on your laptop, not in the cluster. Mark what must be filled in, and give the rest a sensible default.",
      code: "missing",
      active: ["valP", "helm"],
      packet: { edge: "valP-helm", label: "image: ___", tone: "danger" },
      traffic: [{ edge: "valP-helm", label: "set image.tag", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("valP", "image", "1.0", "success").prop("helm", "writes", "finished YAML", "success");
    s.free("image.tag");
  }

  s.infra("hist", 0, 0, { caption: "saved in the cluster", title: "Release history", icon: "book", props: [{ key: "revision 1", value: "1.0", tone: "success" }] });
  s.groupMembers("ns-prod", ["prod", "hist"]);
  s.edge("prod-hist", "prod", "hist", { label: "remember" });
  s.prop("prod", "version", "1.0", "success").prop("prod", "copies", "4", "success");
  s.mem("replicas", "4", "new").mem("host", "shop.com", "new");
  s.metric("places running", "2 of 2", { tone: "success" });
  s.step({
    title: "Same recipe, production settings",
    narrative: "For production you use the **same chart** with the other list: `-f values-prod.yaml`. Now there are 4 copies, at shop.com. Helm also saves this as **revision 1**.",
    insight: "What you tested in staging is what runs in production. Only the settings differ.",
    code: "prod",
    active: ["chart", "valP", "helm", "prod"],
    packet: { edge: "chart-helm", label: "same recipe" },
    traffic: [
      { edge: "valP-helm", label: "copies: 4", delay: 0.2 },
      { edge: "helm-prod", label: "install 1.0", delay: 0.6 },
      { edge: "prod-hist", label: "revision 1", tone: "success", delay: 1 },
    ],
  });

  s.prop("chart", "version", "1.1", "accent");
  if (hook) {
    s.infra("job", 0, 0, { caption: "job · hook", title: "Change the tables", icon: "database", props: [{ key: "runs", value: "before the upgrade" }], tone: "warning" });
    s.groupMembers("ns-prod", ["prod", "hist", "job"]);
    s.edge("helm-job", "helm", "job");
    s.mem("hook", "pre-upgrade: running", "new");
    s.step({
      title: "First the hook: change the database",
      narrative: "Version 1.1 needs a new column in the database. The chart has a **hook**: a small job that Helm runs *before* the upgrade. Helm waits until it's done.",
      insight: "If the job fails, the upgrade stops and version 1.0 keeps running. A rollback doesn't undo the job, though, so 1.0 must still work with the new column.",
      code: "hook",
      active: ["helm", "job"],
      packet: { edge: "helm-job", label: "add the column" },
      traffic: [{ edge: "helm-job", label: "done", tone: "success", reverse: true, delay: 0.8 }],
    });
    s.patchInfra("job", { tone: "success" }).prop("job", "runs", "finished", "success");
    s.mem("hook", "pre-upgrade: finished", "value");
  }

  s.prop("stag", "version", "1.1", "success").prop("prod", "version", "1.1", "success");
  if (missing) s.prop("valP", "image", "1.1", "success");
  s.prop("hist", "revision 1", "1.0").prop("hist", "revision 2", "1.1", "success");
  s.metric("revisions", "2");
  s.step({
    title: "Upgrade to version 1.1",
    narrative: "Staging tried 1.1 first, and it works. `helm upgrade` fills in the blanks again and sends production only **what changed**. This is **revision 2**.",
    insight: "Kubernetes still does the swap, a few pods at a time. Helm only tells it what you want now.",
    code: "upgrade",
    active: ["chart", "valP", "helm", "prod", "hist"],
    packet: { edge: "helm-prod", label: "upgrade to 1.1" },
    traffic: [{ edge: "prod-hist", label: "revision 2", tone: "success", delay: 0.6 }],
  });

  if (bad) {
    s.prop("chart", "version", "1.2", "danger").prop("prod", "version", "1.1 → 1.2 ✗", "danger").prop("prod", "copies", "3 of 4 work", "warning");
    s.prop("hist", "revision 2", "1.1").prop("hist", "revision 3", "1.2 ✗", "danger");
    s.metric("revisions", "3");
    s.mem("new pods", "ImagePullBackOff", "error");
    s.step({
      title: "Version 1.2 is broken",
      narrative: "Someone upgrades to 1.2, but that image **doesn't exist**. Helm says *deployed* anyway, while the new pods can't start. Three old copies keep the shop open.",
      insight: "By default Helm only checks that Kubernetes accepted the files. Add `--rollback-on-failure`, and it waits for the pods and goes back by itself.",
      code: "bad",
      active: ["helm", "prod", "hist"],
      packet: { edge: "helm-prod", label: "upgrade to 1.2", tone: "danger" },
      traffic: [{ edge: "prod-hist", label: "revision 3", tone: "danger", delay: 0.6 }],
    });

    s.prop("prod", "version", "1.1", "success").prop("prod", "copies", "4", "success");
    s.prop("hist", "revision 4", "1.1 again", "success");
    s.metric("revisions", "4", { tone: "success" });
    s.free("new pods");
    s.step({
      title: "helm rollback shop 2",
      narrative: "You say: *make it like revision 2 again*. Helm takes the saved YAML and sends it. All 4 copies run 1.1, about a minute later.",
      insight: "Going back is written down as a **new** revision, number 4. Nothing is erased, so you can see later what happened.",
      code: "rollback",
      active: ["helm", "prod", "hist"],
      packet: { edge: "prod-hist", label: "revision 2", tone: "success", reverse: true },
      traffic: [{ edge: "helm-prod", label: "back to 1.1", tone: "success", delay: 0.5 }],
    });
    s.prop("chart", "version", "1.1", "accent");
  } else {
    s.step({
      title: "Helm remembers every version",
      narrative: "`helm history` shows each revision. Helm keeps the full YAML of each one in a **Secret** in the cluster, the last 10 by default.",
      insight: "That's why going back is one command, `helm rollback shop 1`, and not an evening of searching for old files.",
      code: "history",
      active: ["hist", "prod"],
      packet: { edge: "prod-hist", label: "history?" },
      traffic: [{ edge: "prod-hist", label: "1.0, 1.1", tone: "success", reverse: true, delay: 0.7 }],
    });
  }

  s.infra("registry", 0, 0, { caption: "OCI registry", title: "Recipe library", icon: "package", props: [{ key: "shop", value: "1.0, 1.1", tone: "success" }] });
  s.edge("chart-registry", "chart", "registry");
  s.step({
    title: "Share the recipe",
    narrative: "`helm package` and `helm push` put the chart in a **registry**, the same kind of place where container images live. Other teams, and Argo CD, can now use it.",
    insight: "It works the other way too. Databases, Grafana and many more have ready-made charts: you only bring the settings.",
    code: "share",
    active: ["chart", "registry"],
    packet: { edge: "chart-registry", label: "push 1.1", tone: "success" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("dev", 0, 0, { caption: "developer", title: "You", icon: "code", props: [{ key: "way", value: "copy and paste" }] });
  s.infra("fileS", 0, 0, { caption: "folder", title: "staging/", icon: "folder", props: [{ key: "yaml", value: "300 lines" }] });
  s.edge("dev-fileS", "dev", "fileS", { variant: "chaos" });
  places(s, "1", "4");
  s.prop("stag", "version", "1.0").prop("prod", "version", "1.0");
  s.edge("fileS-stag", "fileS", "stag", { label: "apply", variant: "chaos" });
  s.infra("fileP", 0, 0, { caption: "folder", title: "production/", icon: "folder", props: [{ key: "yaml", value: "300 lines" }] });
  s.edge("dev-fileP", "dev", "fileP", { label: "copy", variant: "chaos" });
  s.edge("fileP-prod", "fileP", "prod", { label: "apply", variant: "chaos" });
  s.metric("lines to look after", "600", { tone: "warning" }).metric("lines that differ", "3");
  s.step({
    title: "Copy the folder",
    narrative: "Staging works, so you copy its files for production and change 3 lines: the name, the host and the number of copies.",
    insight: "It's quick, and on day one it's even correct.",
    code: "copy",
    active: ["dev", "fileS", "fileP"],
    packet: { edge: "dev-fileP", label: "300 lines" },
    traffic: [{ edge: "fileP-prod", label: "apply", delay: 0.6 }],
  });

  s.prop("fileS", "memory", "512 MB", "success").prop("fileP", "memory", "256 MB", "danger");
  s.metric("lines that differ", "4", { tone: "warning", bar: 0.1 });
  s.mem("memory fix", "only in staging", "error");
  s.step({
    title: "A fix goes into one folder only",
    narrative: "The app needs more memory. You raise it in **staging/**, test it, and go home happy. Nobody changes **production/**.",
    insight: "Each change must now be made twice, by hand, by someone who remembers.",
    code: "fix",
    active: ["dev", "fileS", "stag"],
    packet: { edge: "dev-fileS", label: "memory: 512 MB" },
    traffic: [{ edge: "fileS-stag", label: "apply", delay: 0.6 }],
  });

  s.prop("stag", "version", "1.1").prop("prod", "version", "1.1");
  s.patchInfra("prod", { tone: "danger" }).prop("prod", "copies", "0 of 4 work", "danger");
  s.mem("production", "OOMKilled", "error");
  s.step({
    title: "Production runs out of memory",
    narrative: "The new version was fine in staging, so it goes live. Production still has the **old limit**, and all 4 copies crash again and again.",
    insight: "\"But it worked in staging!\" It did. They were never the same.",
    code: "crash",
    active: ["fileP", "prod"],
    packet: { edge: "fileP-prod", label: "256 MB limit", tone: "danger" },
  });

  s.metric("lines that differ", "87", { tone: "danger", bar: 0.6 });
  s.mem("on purpose?", "nobody knows", "error");
  s.step({
    title: "87 lines differ, and nobody knows why",
    narrative: "You compare the two folders. After a year, **87 lines** are different. Some are on purpose, some are forgotten. The file doesn't say which.",
    insight: "This slow growing apart has a name: **drift**.",
    code: "drift",
    active: ["fileS", "fileP"],
  });

  s.prop("dev", "way", "search old files", "danger");
  s.metric("lines to look after", "900 soon", { tone: "danger" });
  s.step({
    title: "No way back, and Europe is next",
    narrative: "You want all of last week's files back. `kubectl` can undo one Deployment, but it keeps **no list of whole releases**. Meanwhile your boss asks for a third copy, for Europe.",
    insight: "Copying is cheap once. You pay for it with every change after that.",
    code: "noundo",
    active: ["dev", "fileP", "prod"],
    packet: { edge: "dev-fileP", label: "which one was it?", tone: "danger" },
  });
  return s.steps;
}

export const helm: PatternDefinition = {
  ...lessonInfo("helm"),
  intent: "Write your Kubernetes files once, as a chart with blanks. Fill the blanks from a small settings file per place, and let Helm keep a history you can go back to.",
  controls: [
    { type: "toggle", key: "missing", label: "Forget a setting", icon: "bug" },
    { type: "toggle", key: "hook", label: "Change the database first", icon: "database" },
    { type: "toggle", key: "bad", label: "Bad upgrade, go back", icon: "reset" },
  ],
  defaultConfig: { missing: false, hook: false, bad: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/helm"),
  anti: { title: "Copy the YAML for every place", build: buildAnti },
  guide: {
    useWhen: [
      "The same app runs in **several places** (staging, production, regions, customers) with small differences.",
      "You want to install **other people's software**, like a database or Grafana, with one command and your own settings.",
      "You want a list of releases and a quick way back to an earlier one.",
    ],
    avoidWhen: [
      "One small app in one place: plain YAML is easier to read and has no blanks to get wrong.",
      "You only change a few fields: **Kustomize**, which is built into `kubectl`, puts small changes on top of plain YAML with no templates.",
      "Don't make every line a setting. A chart with 200 values is harder to understand than the YAML it hides.",
      "Never put passwords in a values file. They end up in Git and in the release history.",
    ],
    related: [
      { id: "k8sBasics", note: "The Deployments and Services that a chart writes for you." },
      { id: "argoCd", note: "Watches Git and applies your chart by itself. It renders the chart and keeps its own history, so you use Git to go back." },
      { id: "templateMethod", note: "The same idea in code: fixed steps, with a few parts left open to fill in." },
    ],
  },
  interview: {
    pitch:
      "**Helm** is the package manager for Kubernetes. A **chart** is a folder of YAML templates with blanks, and a **values** file per environment fills them in. Helm renders plain YAML, sends it to the cluster and saves it as a numbered **revision** of a **release**. So I test and ship the same chart, only with other settings, and I can go back with one `helm rollback`. The danger is making charts so flexible that nobody can read them.",
    followUps: [
      {
        level: "beginner",
        q: "What are a chart, a release and a revision?",
        a: "The **chart** is the recipe. A **release** is one installation of it, with a name, such as `shop` in production. Each install, upgrade or rollback of a release makes a new **revision**: 1, 2, 3.",
      },
      {
        level: "beginner",
        q: "How do you see what Helm will do before it does it?",
        a: "`helm template` prints the finished YAML without touching anything. `helm upgrade --dry-run=server` also lets the cluster check it. The `helm diff` plugin shows only the lines that would change, which is best for reviews.",
      },
      {
        level: "experienced",
        q: "Which value wins if it's set in several places?",
        a: "The chart's own `values.yaml` is the default. Files given with `-f` go on top, and later files beat earlier ones. `--set` beats them all. Keep `--set` for things like the image version in CI, because it isn't written down anywhere.",
      },
      {
        level: "experienced",
        q: "`helm upgrade` said \"deployed\", but the app is down. Why?",
        a: "By default Helm only checks that Kubernetes **accepted** the files. It doesn't wait for the pods. Use `--rollback-on-failure`, which waits for them to be ready and goes back if they aren't. In Helm 3 this flag was called `--atomic`.",
      },
      {
        level: "experienced",
        q: "What changed in Helm 4?",
        a: "Your charts keep working. New releases use **server-side apply**, where the cluster tracks which tool owns which field. Waiting for pods got better, and some flags have new names. Helm 3 gets only security fixes, until February 2027, so new setups should use 4.",
      },
      {
        level: "senior",
        q: "Someone upgraded, then rolled back. What did the rollback not undo?",
        a: "Data. If a hook changed the database, the old code now runs on the new tables. So make database changes that **both versions can live with**: add the column first, use it later, remove the old one last. Changes made by hand with `kubectl edit` can also surprise you.",
      },
      {
        level: "senior",
        q: "50 teams each write their own chart. How do you stop the mess?",
        a: "Offer **one shared chart** for a normal web service, with few settings, good defaults and a `values.schema.json` that checks what people type. Give it version numbers, and let teams move up when they're ready. In CI, render and check it with each team's values. Allow special charts, but make the shared one the easy path.",
      },
    ],
    tradeoffs: [
      "One chart for all places keeps them the same, but templates are harder to read and to check than plain YAML.",
      "Going back is one command for the YAML, but it doesn't bring back data.",
      "A ready-made chart saves days, but you now depend on settings and updates that someone else chooses.",
    ],
    numbers: ["Helm keeps the last 10 revisions of a release by default", "`--rollback-on-failure` waits up to 5 minutes by default (`--timeout`)"],
  },
  refactor: [
    {
      title: "Turn the copies into one recipe",
      narrative: "Keep one set of files and put blanks where staging and production differ. The two copied folders can go.",
      insight: "A fix is now made once, and every place gets it.",
      code: "chart",
      cut: ["fileS", "fileP", "dev"],
      add: ["chart"],
    },
    {
      title: "Write down only the differences",
      narrative: "Each place gets a small settings file. Helm puts the settings into the recipe and sends the result to the cluster.",
      insight: "87 mystery lines become a handful that everyone understands.",
      code: "values",
      add: ["valS", "valP", "helm", "stag", "prod"],
      wire: ["chart-helm", "valS-helm", "valP-helm", "helm-stag", "helm-prod"],
    },
    {
      title: "Keep a history",
      narrative: "Helm saves every version it sends as a numbered revision. The chart itself goes to a registry, so others can use it.",
      insight: "Going back is a command, not a search.",
      code: "history",
      add: ["hist", "registry"],
      wire: ["prod-hist", "chart-registry"],
    },
  ],
};
