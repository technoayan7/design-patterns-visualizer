import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, StackLayer } from "./types";

const LAYERS: StackLayer[] = [
  { id: "base", label: "base image", detail: "45 MB" },
  { id: "libs", label: "libraries", detail: "38 MB" },
  { id: "code", label: "your code", detail: "1 MB" },
];

function build(config: PatternConfig): SimStep[] {
  const moved = readBool(config, "moved");
  const denied = readBool(config, "denied");
  const hole = readBool(config, "hole");
  const s = new Scene();

  s.infra("ci", 0, 0, { caption: "build machine", title: "Pipeline", icon: "factory", props: [{ key: "builds", value: "shop-api" }] });
  s.stack("image", 0, 0, { title: "shop-api", caption: "docker image", icon: "layers", spread: 1, layers: LAYERS.map((l) => ({ ...l, state: "new" })) });
  s.edge("ci-image", "ci", "image", { label: "docker build" });
  s.metric("uploaded", "—");
  s.step({
    title: "The box is packed. Where to put it?",
    narrative: "The build machine packs your app into an **image**: three layers, 84 MB. But it sits on **this** machine, and the servers that need it are somewhere else.",
    insight: "A shop doesn't send customers into the factory. Finished boxes go on a **shelf** first.",
    code: "build",
    active: ["ci", "image"],
    packet: { edge: "ci-image", label: "docker build" },
  });

  s.infra("ecr", 0, 0, { caption: "registry · Amazon ECR", title: "shop-api shelf", icon: "container", status: "up", props: [{ key: "images", value: "0" }] });
  s.edge("image-ecr", "image", "ecr", { label: "docker push" });
  s.mem("registry", "123456789012.dkr.ecr.eu-west-1.amazonaws.com", "ref").mem("repository", "shop-api", "ref").mem("tag", "1.4.0", "new");
  s.step({
    title: "Write the address on the box",
    narrative: "The **registry** is the shelf. The image name says where it goes: which registry, which shelf (`shop-api`), and which **tag** (`1.4.0`).",
    insight: "Docker reads the name to find the place. An image without a registry in its name means Docker Hub.",
    code: "tag",
    active: ["image", "ecr"],
  });

  s.infra("iam", 0, 0, { caption: "who may do what", title: "AWS IAM", icon: "shield", props: [{ key: "pipeline", value: "may push" }, { key: "servers", value: "may pull" }] });
  s.edge("ci-iam", "ci", "iam", { label: "who am I?" });
  s.prop("ci", "has", "token, 12 hours", "success");
  s.step({
    title: "Show your badge",
    narrative: "This shelf is private. The pipeline shows its AWS identity and gets a **token** that works for 12 hours. With it, Docker logs in.",
    insight: "A token that ends by itself is safer than a password in a settings page. A stolen one is useless tomorrow.",
    code: "login",
    active: ["ci", "iam"],
    packet: { edge: "ci-iam", label: "it's me" },
    traffic: [{ edge: "ci-iam", label: "token, 12 h", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.prop("ecr", "images", "1", "success").prop("ecr", "newest", "1.4.0 = 9f2c…");
  s.metric("uploaded", "84 MB", { tone: "warning", bar: 1 });
  s.step({
    title: "First push: all layers",
    narrative: "Docker asks the shelf for each layer: *do you have this one?* It has none, so all **84 MB** go up.",
    insight: "Images are sent **layer by layer**. That will pay off in a moment.",
    code: "push",
    active: ["image", "ecr"],
    packet: { edge: "image-ecr", label: "45 MB" },
    traffic: [{ edge: "image-ecr", label: "38 MB", delay: 0.35 }, { edge: "image-ecr", label: "1 MB", delay: 0.7 }],
  });

  s.mem("digest", "sha256:9f2c…", "new");
  s.step({
    title: "A sticker and a fingerprint",
    narrative: "The tag `1.4.0` is a **sticker**: someone can peel it off and put it on another box. The **digest** `sha256:9f2c…` is a **fingerprint** of the content. It can't move.",
    insight: "If you want to be sure what runs, use the digest. The same digest always means the same bytes.",
    code: "digest",
    active: ["ecr", "image"],
    packet: { edge: "image-ecr", label: "it's 9f2c…", tone: "success", reverse: true },
  });

  s.prop("ecr", "scan", hole ? "1 critical" : "0 critical", hole ? "danger" : "success");
  if (hole) s.patchStack("image", { focus: "base", tone: "danger" }).layer("image", "base", { detail: "1 critical hole" });
  s.step({
    title: hole ? "The scan finds a hole" : "Checked on arrival",
    narrative: hole
      ? "On arrival ECR **scans** the image and finds a known security hole in the **base image**. Your own code is fine, but the box isn't safe to ship."
      : "ECR **scans** each new image and compares its packages with the public list of security holes. This one is clean.",
    insight: hole ? "Most holes come from what you build **on**, not from what you wrote." : "A clean image can turn bad later, when a new hole is found. So scan again from time to time, not only on arrival.",
    code: "scan",
    active: hole ? ["ecr", "image"] : ["ecr"],
    ...(hole ? { packet: { edge: "image-ecr", label: "1 critical", tone: "danger" as const, reverse: true } } : {}),
  });

  // With a hole found, the fixed image takes the place of the first one.
  const first = hole ? "1.4.1" : "1.4.0";
  const second = hole ? "1.4.2" : "1.4.1";
  if (hole) {
    s.patchStack("image", { focus: undefined, tone: undefined, layers: LAYERS.map((l) => ({ ...l, state: "rebuilt" })) });
    s.prop("ecr", "images", "2").prop("ecr", "newest", "1.4.1 = 77aa…").prop("ecr", "scan", "0 critical", "success");
    s.mem("tag", "1.4.1", "new").mem("digest", "sha256:77aa…", "new").metric("uploaded", "84 MB", { tone: "warning", bar: 1 });
    s.step({
      title: "Build again on a fixed base",
      narrative: "You don't change a line of code. You rebuild on the **newest base image**, push it as `1.4.1`, and the scan is clean.",
      insight: "Rebuild every week even if nothing changed. That's how fixes reach you.",
      code: "build",
      active: ["ci", "image", "ecr"],
      packet: { edge: "ci-image", label: "docker build" },
      traffic: [{ edge: "image-ecr", label: "1.4.1", tone: "success", delay: 0.6 }],
    });
  }

  for (const [id, name] of [["node1", "node-1"], ["node2", "node-2"]] as const) {
    s.infra(id, 0, 0, { caption: "server", title: name, icon: "server", status: "up", props: [{ key: "runs", value: first, tone: "success" }] });
    s.edge(`ecr-${id}`, "ecr", id, { label: "pull" });
  }
  s.group("cluster", { title: "kubernetes cluster", members: ["node1", "node2"], icon: "helm" });
  s.metric("each server loads", "84 MB", { tone: "warning", bar: 1 });
  s.step({
    title: "Servers take it from the shelf",
    narrative: `Kubernetes says: *run ${first}*. Each server **pulls** the image from the registry and starts it. They never talk to the build machine.`,
    insight: "The build machine can be off, or gone. Ten new servers at night? They take the same box from the same shelf.",
    code: "pull",
    active: ["ecr", "node1", "node2"],
    traffic: [{ edge: "ecr-node1", label: "84 MB" }, { edge: "ecr-node2", label: "84 MB", delay: 0.2 }],
  });

  s.patchStack("image", { focus: "code", layers: LAYERS.map((l) => ({ ...l, state: l.id === "code" ? "rebuilt" : "cached" })) });
  s.prop("ecr", "images", hole ? "3" : "2").prop("ecr", "newest", `${second} = 4b7e…`);
  s.prop("node1", "runs", second, "success").prop("node2", "runs", second, "success");
  s.mem("tag", second, "new").mem("digest", "sha256:4b7e…", "new");
  s.metric("uploaded", "1 MB", { tone: "success", bar: 0.02 }).metric("each server loads", "1 MB", { tone: "success", bar: 0.02 });
  s.step({
    title: "The next version: 1 MB, not 84",
    narrative: `You fix one line and ship \`${second}\`. The registry already has two of the three layers, and so do the servers. Only **1 MB** travels.`,
    insight: "That's why slow things go at the bottom of a Dockerfile and your code goes on top.",
    code: "skip",
    active: ["image", "ecr", "node1", "node2"],
    packet: { edge: "image-ecr", label: "1 MB", tone: "success" },
    traffic: [{ edge: "ecr-node1", label: "1 MB", tone: "success", delay: 0.6 }, { edge: "ecr-node2", label: "1 MB", tone: "success", delay: 0.6 }],
  });

  if (moved) {
    s.prop("ecr", "latest", "now c01d…", "danger").prop("ecr", "images", hole ? "4" : "3").prop("node2", "runs", "a test build", "danger").patchInfra("node2", { tone: "danger" });
    s.mem("tag latest", "was 4b7e…, now c01d…", "error");
    s.step({
      title: "Somebody moves the sticker",
      narrative: "Say your servers run `latest` and not a version. A colleague pushes a test build with the same tag. Hours later a pod on node-2 restarts, pulls `latest`, and gets **other code**.",
      insight: "Nobody deployed anything, and yet two servers run two versions. That's a hard bug to find.",
      code: "moved",
      active: ["ecr", "node2"],
      packet: { edge: "image-ecr", label: "latest, again", tone: "danger" },
      traffic: [{ edge: "ecr-node2", label: "latest = c01d…", tone: "danger", delay: 0.6 }],
    });
    s.prop("ecr", "latest", "not used").prop("ecr", "tags", "fixed", "success").prop("node2", "runs", second, "success").patchInfra("node2", { tone: undefined });
    s.free("tag latest").mem("second push of a tag", "refused", "new");
    s.step({
      title: "Glue the stickers on",
      narrative: `You turn on **immutable tags**: a tag can be used only once. Pushing \`${second}\` a second time is now refused. The servers name the exact version, not \`latest\`.`,
      insight: "Now one tag means one build, forever. *Which version runs?* has one answer.",
      code: "immutable",
      active: ["image", "ecr", "node2"],
      packet: { edge: "image-ecr", label: `${second}, again` },
      traffic: [{ edge: "image-ecr", label: "refused", tone: "danger", reverse: true, delay: 0.5 }, { edge: "ecr-node2", label: second, tone: "success", delay: 0.8 }],
    });
  }

  if (denied) {
    s.infra("node3", 0, 0, { caption: "server", title: "node-3, new", icon: "server", status: "busy", props: [{ key: "pod", value: "ImagePullBackOff", tone: "danger" }] });
    s.edge("ecr-node3", "ecr", "node3", { label: "pull" }).groupMembers("cluster", ["node1", "node2", "node3"]);
    s.prop("iam", "node-3", "nothing", "danger");
    s.step({
      title: "A new server gets a no",
      narrative: "node-3 joins, but nobody gave it the right to pull. The registry says **403**. Kubernetes shows `ImagePullBackOff`: it failed, and it waits longer before each new try.",
      insight: "The other usual reason is a typo in the name or tag. `kubectl describe pod` tells you which one.",
      code: "denied",
      active: ["ecr", "node3", "iam"],
      packet: { edge: "ecr-node3", label: "pull?", reverse: true },
      traffic: [{ edge: "ecr-node3", label: "403", tone: "danger", delay: 0.7 }],
    });
    s.prop("iam", "node-3", "may pull", "success").patchInfra("node3", { status: "up" }).prop("node3", "pod", `running ${second}`, "success");
    s.step({
      title: "Give it the right to read",
      narrative: "You add the *pull* permission to the server's **role**. The next try works by itself, and the pod starts.",
      insight: "Servers get *pull* and nothing else. A broken-into server must not be able to change what's on the shelf.",
      code: "grant",
      active: ["iam", "node3", "ecr"],
      packet: { edge: "ecr-node3", label: second, tone: "success" },
    });
  }

  s.prop("ecr", "images", "30 newest", "accent");
  s.mem("lifecycle policy", "keep the newest 30", "new").metric("on the shelf", "214 → 30", { tone: "success" });
  s.step({
    title: "Clean the shelf",
    narrative: "Months later there are **214 images**, and you pay for each. A **lifecycle policy** keeps the newest 30 and throws the rest away.",
    insight: "Keep enough to go back a few versions, and be sure that what still runs isn't thrown away.",
    code: "clean",
    active: ["ecr"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("ci", 0, 0, { caption: "laptop", title: "Your laptop", icon: "code", props: [{ key: "has", value: "shop-api" }] });
  s.infra("node1", 0, 0, { caption: "server", title: "node-1", icon: "server", status: "up", props: [{ key: "runs", value: "1.4.0" }] });
  s.edge("ci-node1", "ci", "node1", { label: "copy by hand", variant: "chaos" });
  s.metric("uploaded", "84 MB", { bar: 0.33 });
  s.step({
    title: "Carry the box yourself",
    narrative: "There's no shelf. You save the image as a file and copy **84 MB** from your laptop to the server. It works.",
    insight: "For one server and one release a month, you might never notice the problem.",
    code: "copy",
    active: ["ci", "node1"],
    packet: { edge: "ci-node1", label: "84 MB" },
  });

  s.infra("node2", 0, 0, { caption: "server", title: "node-2", icon: "server", status: "up", props: [{ key: "runs", value: "1.4.0, built here", tone: "warning" }] });
  s.edge("ci-node2", "ci", "node2", { label: "source code", variant: "chaos" });
  s.step({
    title: "On the second server, build it there",
    narrative: "The Wi-Fi is slow, so for node-2 you send the source and run `docker build` **on the server**. It downloads the libraries again, and one has a newer version today.",
    insight: "The same recipe on another day can give another cake.",
    code: "there",
    active: ["ci", "node2"],
    packet: { edge: "ci-node2", label: "source" },
  });

  s.prop("node1", "library", "2.31").prop("node2", "library", "2.32, broken", "danger").patchInfra("node2", { tone: "danger" });
  s.mem("1.4.0 on node-1", "library 2.31", "value").mem("1.4.0 on node-2", "library 2.32", "error");
  s.metric("failed payments", "1 in 2", { tone: "danger", bar: 0.5 });
  s.step({
    title: "Same name, different content",
    narrative: "Both servers say they run `1.4.0`. But every second payment fails, only on node-2. You search for a day.",
    insight: "Without a fingerprint you can't even see that they are different.",
    code: "differ",
    active: ["node1", "node2"],
  });

  s.infra("node3", 0, 0, { caption: "server, started at night", title: "node-3", icon: "server", status: "down", props: [{ key: "runs", value: "nothing", tone: "danger" }] });
  s.edge("ci-node3", "ci", "node3", { label: "needs you", variant: "chaos" });
  s.patchInfra("ci", { status: "down" }).prop("ci", "has", "lid closed", "danger");
  s.step({
    title: "3 am: a new server, and no box",
    narrative: "Traffic grows and a third server starts by itself. It needs the image, but the only copy is on a **laptop in your bag**.",
    insight: "Servers that start on their own need a place that is always open.",
    code: "night",
    active: ["node3", "ci"],
    packet: { edge: "ci-node3", label: "image?", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const ecr: PatternDefinition = {
  ...lessonInfo("ecr"),
  intent: "Put every built image in one private store, so any server can take exactly the same one, at any time.",
  controls: [
    { type: "toggle", key: "moved", label: "latest is overwritten", icon: "reset" },
    { type: "toggle", key: "denied", label: "No right to pull", icon: "lock" },
    { type: "toggle", key: "hole", label: "Scan finds a hole", icon: "bug" },
  ],
  defaultConfig: { moved: false, denied: false, hole: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/ecr"),
  anti: { title: "Copy images by hand, or build on the server", build: buildAnti },
  guide: {
    useWhen: [
      "You run containers on more than one machine: Kubernetes, ECS, or a few servers.",
      "A pipeline builds the image, and something else runs it later.",
      "You're on AWS. The registry then uses the same permissions as everything else, and pulls inside one region are fast.",
    ],
    avoidWhen: [
      "You only run the container on your own laptop. A local image is enough.",
      "Everybody should be able to pull it, as with an open-source tool. Docker Hub, GitHub's `ghcr.io` or ECR Public fit better.",
      "You want to store files or backups. That's what S3 is for.",
    ],
    related: [
      { id: "dockerLayers", note: "Why only 1 MB travels: how an image is made of layers." },
      { id: "cicd", note: "The robot that builds the image and puts it on this shelf." },
      { id: "k8sBasics", note: "The servers that take images from here and run them." },
    ],
  },
  interview: {
    pitch:
      "A container registry is the shelf between **build** and **run**. The pipeline builds an image **once**, logs in with a short-lived token and pushes it. Only layers the registry doesn't have are sent. Servers pull the same image from there. I use **immutable tags** with the version or commit, and for production I can pin the **digest**, because a tag can move and a digest can't. Images are scanned, old ones are removed by a rule, and servers may only pull.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between a registry, a repository and a tag?",
        a: "The **registry** is the whole storage room. A **repository** is the shelf for one app, such as `shop-api`. A **tag** is the sticker on one image there, such as `1.4.0`.",
      },
      {
        level: "beginner",
        q: "Why is latest a bad idea in production?",
        a: "`latest` isn't special. It's a tag that somebody moves with each push. So the same setting gives different code on different days, and going back is impossible: there's no name for the old one. Use a version or the commit id.",
      },
      {
        level: "experienced",
        q: "A pod is stuck in ImagePullBackOff. What do you do?",
        a: "`kubectl describe pod` and read the last events. *Not found* means a wrong name, tag or region. *403* or *no basic auth credentials* means the server may not pull: check its **IAM role**. *Timeout* means the network, for example a private subnet without a way to ECR. Kubernetes tries again by itself, up to 5 minutes apart.",
      },
      {
        level: "experienced",
        q: "How do the servers log in to ECR?",
        a: "On AWS, the server's **role** has pull rights, and a small helper in Kubernetes fetches the token for it. No password is stored. Outside AWS you need an `imagePullSecret`, and as the token ends after **12 hours**, something must renew it.",
      },
      {
        level: "experienced",
        q: "Tag or digest: which one do you deploy?",
        a: "A tag is easy for people to read, a digest is exact. With **immutable tags** the tag is nearly as safe. For strict cases I write both, `shop-api:1.4.1@sha256:…`. Then the digest decides and the tag is for humans.",
      },
      {
        level: "senior",
        q: "The scan reports 300 holes. How do you handle that?",
        a: "Not one by one. First **smaller base images**: fewer packages, fewer holes. Then automatic weekly rebuilds, which fix most of the rest. Block a release only for critical ones that **have a fix**, or people learn to ignore the scan. And look at what is really **running**, not at every old image on the shelf.",
      },
      {
        level: "senior",
        q: "How do you know that nobody swapped an image between build and run?",
        a: "The pipeline **signs** the digest, and the cluster refuses images without a valid signature. Only the pipeline's role may push. ECR also keeps logs of each push. And I can record what went into the image, so I can answer *are we using this broken library?* in minutes.",
      },
    ],
    tradeoffs: [
      "Fixed tags make every release clear, but you can't quickly repair a tag. You must publish a new one.",
      "A registry close to your servers is fast and uses the same permissions. With servers in several clouds, a neutral one may be simpler.",
      "Keeping few images saves money. Keeping too few takes away your way back.",
    ],
    numbers: [
      "ECR login token: 12 hours",
      "First pull 84 MB, next one 1 MB: only changed layers travel",
      "Kubernetes waits up to 5 minutes between tries when a pull fails",
    ],
  },
  refactor: [
    {
      title: "Let one machine build, once",
      narrative: "The laptop is replaced by a pipeline. It builds the image one time.",
      insight: "No more *built here* and *built there*.",
      code: "build",
      cut: ["ci-node1", "ci-node2", "ci-node3", "node3"],
      add: ["ci", "image"],
      wire: ["ci-image"],
    },
    {
      title: "Put it on a shelf",
      narrative: "The image is pushed to a private registry, with a badge that ends after 12 hours.",
      insight: "The shelf is open day and night, even when your laptop is closed.",
      code: "push",
      add: ["ecr", "iam"],
      wire: ["image-ecr", "ci-iam"],
    },
    {
      title: "Servers take it themselves",
      narrative: "Every server pulls the same image by its tag or digest.",
      insight: "A new server at 3 am finds what it needs without you.",
      code: "pull",
      add: ["node1", "node2", "cluster"],
      wire: ["ecr-node1", "ecr-node2"],
    },
  ],
};
