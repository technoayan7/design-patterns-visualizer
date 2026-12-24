import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const drift = readBool(config, "drift");
  const race = readBool(config, "race");
  const rename = readBool(config, "rename");
  const s = new Scene();
  const next = (add: number, change: number, destroy: number) =>
    s.metric("last plan", add + change + destroy ? `+${add}  ~${change}  -${destroy}` : "no changes", { tone: destroy ? "danger" : add + change ? "accent" : "success" });

  s.infra("you", 0, 0, {
    caption: "your files, kept in Git",
    title: "main.tf",
    icon: "code",
    props: [
      { key: "bucket", value: "shop-photos", tone: "accent" },
      { key: "registry", value: "shop-api", tone: "accent" },
      { key: "tags may move", value: "yes" },
    ],
  });
  s.infra("tf", 0, 0, { caption: "the builder", title: "Terraform", icon: "tool", props: [{ key: "doing", value: "waiting" }] });
  s.edge("you-tf", "you", "tf", { label: "the wish" });
  s.metric("things built", "0");
  s.step({
    title: "Draw the plan of the house",
    narrative: "You wouldn't tell a builder *\"put a brick here\"*. You hand over a drawing. Here the drawing is a text file, `main.tf`: **one storage bucket** and **one shelf for images**.",
    insight: "You describe the result, not the steps. And because it's text, others can review it like any code.",
    code: "wish",
    active: ["you"],
  });

  s.infra("state", 0, 0, { caption: "state file, in S3", title: "Builder's notebook", icon: "book", props: [{ key: "built so far", value: "nothing" }, { key: "lock", value: "free" }] });
  s.edge("tf-state", "tf", "state", { label: "what did I build?" });
  s.prop("tf", "doing", "init");
  s.mem("state", "empty", "ref");
  s.step({
    title: "terraform init: get ready",
    narrative: "Terraform downloads the **provider**, the part that knows how to talk to AWS. Then it opens its notebook, the **state file**. It's still empty.",
    insight: "The notebook lives in a shared bucket and not on your laptop, so the whole team uses the same one.",
    code: "init",
    active: ["tf", "state"],
    packet: { edge: "you-tf", label: "init" },
    traffic: [{ edge: "tf-state", label: "empty", reverse: true, delay: 0.6 }],
  });

  s.infra("bucket", 0, 0, { caption: "S3 bucket", title: "shop-photos", icon: "bucket", ghost: true, props: [{ key: "exists", value: "not yet" }] });
  s.infra("repo", 0, 0, { caption: "ECR registry", title: "shop-api", icon: "container", ghost: true, props: [{ key: "exists", value: "not yet" }] });
  s.group("aws", { title: "your AWS account", members: ["bucket", "repo"], icon: "cloud" });
  s.edge("tf-bucket", "tf", "bucket").edge("tf-repo", "tf", "repo");
  s.prop("tf", "doing", "plan");
  next(2, 0, 0);
  s.step({
    title: "terraform plan: compare",
    narrative: "Terraform puts three things side by side: your **wish**, its **notebook**, and the **real cloud**. You want two things and none of them exists. So the plan is: **add 2**.",
    insight: "A plan changes nothing. It's safe to run as often as you like.",
    code: "plan",
    active: ["you", "tf", "state", "bucket", "repo"],
    packet: { edge: "you-tf", label: "2 wanted" },
    traffic: [
      { edge: "tf-state", label: "0 built", reverse: true, delay: 0.4 },
      { edge: "tf-repo", label: "0 found", reverse: true, delay: 0.4 },
    ],
  });

  s.step({
    title: "Read it, then say yes",
    narrative: "The plan shows `2 to add, 0 to change, 0 to destroy`. You read it, a colleague reads it, and only then you type **yes**.",
    insight: "Look at the last number first. A *destroy* you didn't expect is the moment to stop.",
    code: "approve",
    active: ["you", "tf"],
    packet: { edge: "you-tf", label: "+2 ~0 -0", reverse: true },
    traffic: [{ edge: "you-tf", label: "yes", tone: "success", delay: 0.7 }],
  });

  s.prop("tf", "doing", "apply").prop("state", "lock", "held", "warning");
  s.patchInfra("bucket", { ghost: false, status: "up" }).prop("bucket", "exists", "yes", "success");
  s.patchInfra("repo", { ghost: false, status: "up" }).prop("repo", "exists", "yes", "success").prop("repo", "tags may move", "yes");
  s.metric("things built", "2", { tone: "success" });
  s.step({
    title: "terraform apply: build it",
    narrative: "First Terraform **locks** the notebook, so nobody else can build at the same time. Then it asks AWS for the bucket and the registry, side by side.",
    insight: "If one thing needs another, Terraform sees that in your files and builds them in the right order.",
    code: "apply",
    active: ["tf", "state", "bucket", "repo"],
    packet: { edge: "tf-state", label: "lock", tone: "warning" },
    traffic: [
      { edge: "tf-bucket", label: "create", tone: "success", delay: 0.5 },
      { edge: "tf-repo", label: "create", tone: "success", delay: 0.5 },
    ],
  });

  s.prop("state", "built so far", "bucket, registry", "success").prop("state", "lock", "free");
  s.prop("tf", "doing", "done", "success");
  s.mem("state", "bucket → shop-photos, registry → shop-api", "new");
  s.step({
    title: "Write it in the notebook",
    narrative: "Terraform notes which real thing belongs to which lines in your file, and opens the lock again.",
    insight: "Without the notebook it wouldn't know that this bucket is *yours*, and would try to build a second one.",
    code: "state",
    active: ["tf", "state"],
    packet: { edge: "tf-state", label: "2 built", tone: "success" },
  });

  next(0, 0, 0);
  s.step({
    title: "Run it again: nothing happens",
    narrative: "Wish, notebook and cloud now say the same. So the next plan answers **No changes**.",
    insight: "Building the same drawing twice doesn't give you two houses. Running it again is always safe.",
    code: "noop",
    active: ["you", "tf", "state", "bucket", "repo"],
    packet: { edge: "you-tf", label: "plan" },
    traffic: [{ edge: "you-tf", label: "no changes", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.prop("you", "tags may move", "no", "accent").prop("repo", "tags may move", "no", "success");
  s.mem("change", "tags: MUTABLE → IMMUTABLE", "new");
  next(0, 1, 0);
  s.step({
    title: "Change one line",
    narrative: "Later you decide that image tags must never be overwritten. You change **one line**. The plan says `~1`: update the registry where it stands. The bucket isn't touched.",
    insight: "Every change to your cloud is now a small, readable change in Git, with a name and a date.",
    code: "change",
    active: ["you", "tf", "repo"],
    packet: { edge: "you-tf", label: "~1" },
    traffic: [{ edge: "tf-repo", label: "update", tone: "success", delay: 0.5 }],
  });

  if (drift) {
    s.infra("ravi", 0, 0, { caption: "in the AWS console", title: "Ravi", icon: "user", props: [{ key: "clicks", value: "tags may move" }] });
    s.edge("ravi-repo", "ravi", "repo", { label: "by hand", variant: "chaos" });
    s.prop("repo", "tags may move", "yes", "danger");
    s.mem("drift", "file: no · cloud: yes", "error");
    s.step({
      title: "Somebody clicks in the console",
      narrative: "Ravi is in a hurry. He opens the AWS website and switches the setting back **by hand**. Your files don't know about it.",
      insight: "When the real cloud slowly moves away from the files, it's called **drift**.",
      code: "drift",
      active: ["ravi", "repo"],
      packet: { edge: "ravi-repo", label: "click", tone: "danger" },
    });
    next(0, 1, 0);
    s.step({
      title: "The next plan finds it",
      narrative: "Before each plan, Terraform looks at the **real** registry. It sees the difference and offers to put it back: `~1`.",
      insight: "Run a plan every night and you hear about drift the next morning, not during an outage.",
      code: "refresh",
      active: ["tf", "repo", "you"],
      packet: { edge: "tf-repo", label: "tags may move: yes", tone: "warning", reverse: true },
      traffic: [{ edge: "you-tf", label: "~1", tone: "warning", reverse: true, delay: 0.7 }],
    });
    s.remove("ravi").prop("repo", "tags may move", "no", "success").free("drift");
    s.step({
      title: "Apply puts it back",
      narrative: "You say yes, and the registry is as your file says. If Ravi was right, he changes the **file** instead, and it stays.",
      insight: "The file is the truth. Clicks that aren't in the file won't survive.",
      code: "apply",
      active: ["tf", "repo"],
      packet: { edge: "tf-repo", label: "update", tone: "success" },
    });
  }

  if (race) {
    s.infra("mira", 0, 0, { caption: "same files, other laptop", title: "Mira", icon: "user", props: [{ key: "runs", value: "apply" }] });
    s.edge("mira-tf", "mira", "tf", { label: "her apply" });
    s.prop("state", "lock", "held by you", "warning");
    s.mem("Mira's apply", "Error acquiring the state lock", "error");
    s.step({
      title: "Two people apply at once",
      narrative: "You are in the middle of an apply. Mira starts one too. Her Terraform finds the notebook **locked** and stops before it touches anything.",
      insight: "Without the lock, both would write in the notebook, and one half would be lost.",
      code: "locked",
      active: ["mira", "tf", "state"],
      packet: { edge: "mira-tf", label: "apply" },
      traffic: [{ edge: "mira-tf", label: "locked, try later", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("state", "lock", "free").mem("Mira's apply", "fresh plan, then apply", "new");
    s.step({
      title: "She waits and plans again",
      narrative: "Your apply ends and the lock opens. Mira runs it again and gets a **fresh plan** that already includes your change.",
      insight: "Many teams go one step further: only the pipeline may apply, so there is a queue and not a race.",
      code: "plan",
      active: ["mira", "tf", "state"],
      packet: { edge: "mira-tf", label: "apply" },
      traffic: [{ edge: "tf-state", label: "lock", tone: "success", delay: 0.6 }],
    });
    s.remove("mira").free("Mira's apply");
  }

  if (rename) {
    s.prop("you", "bucket", "shop-pictures", "warning");
    s.prop("bucket", "holds", "40,000 photos", "warning");
    next(1, 0, 1);
    s.mem("plan", "-/+ bucket  # forces replacement", "error");
    s.step({
      title: "A small rename, a big surprise",
      narrative: "You only change the bucket's **name**. But AWS can't rename a bucket. So the plan says `-/+`: **destroy** the old one and build a new, empty one.",
      insight: "Some settings can't be changed in place. The plan marks them with *forces replacement*.",
      code: "replace",
      active: ["you", "tf", "bucket"],
      packet: { edge: "you-tf", label: "new name" },
      traffic: [{ edge: "you-tf", label: "+1 ~0 -1", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("you", "bucket", "shop-photos", "accent").prop("bucket", "protected", "prevent_destroy", "success");
    s.mem("plan", "old name kept, prevent_destroy on", "value");
    next(0, 0, 0);
    s.step({
      title: "Say no, and add a safety catch",
      narrative: "You type **no** and nothing is lost. Then you add `prevent_destroy` to the bucket. From now on, a plan that would delete it ends with an error.",
      insight: "S3 also refuses to delete a bucket that isn't empty. Many other things, such as a database without that protection, would simply be gone.",
      code: "protect",
      active: ["you", "tf", "bucket"],
      packet: { edge: "you-tf", label: "no", tone: "danger" },
      traffic: [{ edge: "you-tf", label: "prevent_destroy", tone: "success", delay: 0.7 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("you", 0, 0, { caption: "in the AWS console", title: "You", icon: "user", props: [{ key: "notes", value: "in your head" }] });
  s.infra("staging", 0, 0, { caption: "for testing", title: "Staging", icon: "flask", status: "up", props: [{ key: "bucket public", value: "no" }, { key: "tags may move", value: "no" }] });
  s.edge("you-staging", "you", "staging", { label: "click", variant: "chaos" });
  s.metric("clicks", "34");
  s.step({
    title: "Click it together",
    narrative: "You open the AWS website and click a test setup together: a bucket, a registry, and a page of settings for each. It works after an hour.",
    insight: "For a first look at AWS this is fine. The trouble starts when you need it a second time.",
    code: "click",
    active: ["you", "staging"],
    traffic: [0, 0.3, 0.6].map((delay) => ({ edge: "you-staging", label: "click", delay })),
  });

  s.infra("bucket", 0, 0, { caption: "S3 bucket", title: "shop-photos", icon: "bucket", status: "up", props: [{ key: "public", value: "no" }] });
  s.infra("repo", 0, 0, { caption: "ECR registry", title: "shop-api", icon: "container", status: "up", props: [{ key: "tags may move", value: "yes", tone: "warning" }] });
  s.group("prod", { title: "production", members: ["bucket", "repo"], icon: "cloud" });
  s.edge("you-bucket", "you", "bucket", { label: "click", variant: "chaos" }).edge("you-repo", "you", "repo", { label: "click", variant: "chaos" });
  s.metric("clicks", "68", { tone: "warning" });
  s.step({
    title: "Again for production, from memory",
    narrative: "Three weeks later you click the same for production. You **forget one switch**: here, image tags can be overwritten. Nobody notices.",
    insight: "A person repeating 34 clicks will get one wrong. A file repeats itself exactly.",
    code: "again",
    active: ["you", "bucket", "repo"],
    traffic: [{ edge: "you-bucket", label: "click" }, { edge: "you-repo", label: "one forgotten", tone: "danger", delay: 0.3 }],
  });

  s.infra("ravi", 0, 0, { caption: "in the AWS console", title: "Ravi", icon: "user", props: [{ key: "in a hurry", value: "yes" }] });
  s.edge("ravi-bucket", "ravi", "bucket", { label: "click", variant: "chaos" });
  s.prop("bucket", "public", "yes", "danger");
  s.metric("clicks", "70", { tone: "warning" });
  s.step({
    title: "Ravi changes something at night",
    narrative: "To fix a broken picture, Ravi makes the whole bucket **public**. He means to undo it tomorrow.",
    insight: "There was no review and no second pair of eyes. The only trace is a line in a log that nobody reads.",
    code: "who",
    active: ["ravi", "bucket"],
    packet: { edge: "ravi-bucket", label: "make public", tone: "danger" },
  });

  s.metric("differences", "2, unknown", { tone: "danger" });
  s.step({
    title: "\"But it worked in staging\"",
    narrative: "Staging and production were meant to be twins. Now they differ in **two** settings, so a release that passed every test overwrites a live image.",
    insight: "A test tells you nothing if you test on a different house.",
    code: "differ",
    active: ["staging", "bucket", "repo"],
    packet: { edge: "you-repo", label: "overwrite 1.4.0", tone: "danger" },
  });

  s.prop("bucket", "why public?", "nobody knows", "danger");
  s.prop("you", "notes", "\"what did we have?\"", "danger");
  s.mem("list of what exists", "none", "error");
  s.step({
    title: "Build it all again? From what?",
    narrative: "One day you must set everything up in another region. Nobody has a list of what exists, or why each switch was set.",
    insight: "What only lives in people's heads is gone when they leave.",
    code: "rebuild",
    active: ["you", "bucket", "repo"],
  });
  return s.steps;
}

export const terraform: PatternDefinition = {
  ...lessonInfo("terraform"),
  intent: "Describe your cloud in text files. Terraform compares them with what exists, shows you the difference, and changes only that.",
  controls: [
    { type: "toggle", key: "drift", label: "Someone clicks", icon: "user" },
    { type: "toggle", key: "race", label: "Two apply at once", icon: "lock" },
    { type: "toggle", key: "rename", label: "Rename the bucket", icon: "reset" },
  ],
  defaultConfig: { drift: false, race: false, rename: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/terraform"),
  anti: { title: "Click it together in the console", build: buildAnti },
  guide: {
    useWhen: [
      "You run anything in the cloud that should still be there next month: buckets, registries, networks, databases, clusters.",
      "You need the **same setup twice**: staging and production, or two regions.",
      "Several people change the cloud, and you want a review before a change and a history after it.",
    ],
    avoidWhen: [
      "You try out a service for an afternoon. Click, learn, delete.",
      "For what runs **inside** a Kubernetes cluster and changes with every release. Argo CD or Helm fit better there.",
      "For secrets as plain text. Many values end up readable in the state file, so keep real secrets in a vault.",
    ],
    related: [
      { id: "s3", note: "The bucket we built here: what's inside, and how files get in and out." },
      { id: "ecr", note: "The registry we built here: how images are pushed and pulled." },
      { id: "argoCd", note: "The same idea for apps: files say what should run, and a loop keeps it true." },
    ],
  },
  interview: {
    pitch:
      "Terraform turns my cloud into **text files**. I write the result I want. `plan` compares it with the **state file** and with the real cloud and shows what it would add, change or destroy. I review that, and `apply` does exactly this and updates the state. The state is shared, in an S3 bucket with **locking**, so two people can't apply at once. Because everything is in Git, staging and production come from the same code, and every change has a review and a history.",
    followUps: [
      {
        level: "beginner",
        q: "What is the state file for?",
        a: "It's Terraform's notebook. It says which real thing belongs to which block in your files. Without it, Terraform wouldn't know that a bucket is already built and would try to create it again.",
      },
      {
        level: "beginner",
        q: "What's the difference between plan and apply?",
        a: "`plan` only looks and shows the difference. `apply` makes the changes. In a pipeline I save the plan with `-out=tfplan` and apply exactly that file, so nothing can sneak in between the review and the change.",
      },
      {
        level: "experienced",
        q: "Where do you keep the state, and how do you lock it?",
        a: "In an S3 bucket with versioning on, so an old state can be restored, and with access for few people, because it can contain secrets. For the lock I set `use_lockfile = true`: Terraform puts a small lock file next to the state. The older way with a **DynamoDB table is deprecated**.",
      },
      {
        level: "experienced",
        q: "What is a module?",
        a: "A folder of Terraform files that you call like a function. I write *photo storage* once, and call it with other values for staging and production. I pin its version, so a change in the module doesn't surprise all teams at once.",
      },
      {
        level: "experienced",
        q: "A bucket was made by hand. How do you bring it under Terraform?",
        a: "Write the resource block, add an `import` block with the bucket's name, and run a plan. Then adjust the file until the plan shows **no changes**. From then on Terraform takes care of it, and nothing was rebuilt.",
      },
      {
        level: "senior",
        q: "How do you split state in a large company?",
        a: "By **how often things change and how much could break**. Network, data stores and each service get their own state. A plan stays fast, and a mistake in one service can't destroy the network. The cost is more wiring: one part reads the outputs of another.",
      },
      {
        level: "senior",
        q: "How do you keep a plan from destroying something important?",
        a: "Several nets. `prevent_destroy` on data stores, and the cloud's own delete protection. A pipeline that stops when the plan contains a destroy, until a person agrees. `moved` blocks when I only rename something in the code, so it isn't built again. And few people with rights to apply from a laptop.",
      },
    ],
    tradeoffs: [
      "Every change is reviewed and repeatable, but a quick fix takes a commit and not a click.",
      "The state makes plans fast and exact. It's also one more precious file to protect, lock and back up.",
      "**OpenTofu** is the open-source fork, made when Terraform's license changed in 2023. Most files work in both, but the two slowly grow apart.",
    ],
    numbers: [
      "Terraform 1.11 or newer: S3 locking without a DynamoDB table",
      "The three signs: + add, ~ change in place, -/+ destroy and build again",
    ],
  },
  refactor: [
    {
      title: "Write it down",
      narrative: "Stop clicking. The bucket and the registry go into `main.tf`, and Terraform reads it.",
      insight: "Now there's a list of what should exist, and Git remembers who changed it.",
      code: "wish",
      cut: ["you-bucket", "you-repo", "you-staging"],
      add: ["you", "tf"],
      wire: ["you-tf"],
    },
    {
      title: "Give Terraform a shared notebook",
      narrative: "The state file goes into its own bucket, with a lock.",
      insight: "The whole team sees the same truth, and only one person builds at a time.",
      code: "init",
      add: ["state"],
      wire: ["tf-state"],
    },
    {
      title: "Hand over what already exists",
      narrative: "The production bucket and registry are **imported**, not rebuilt. From now on Terraform changes them, and nobody else.",
      insight: "The wrong public switch shows up in the very first plan.",
      code: "plan",
      cut: ["ravi", "prod"],
      add: ["bucket", "repo", "aws"],
      wire: ["tf-bucket", "tf-repo"],
    },
    {
      title: "Build staging from the same files",
      narrative: "The old test setup goes away. The same files, with other values, build a new one that really is a twin.",
      insight: "What passed in staging now means something for production.",
      code: "apply",
      cut: ["staging"],
    },
  ],
};
