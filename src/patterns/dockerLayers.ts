import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, StackLayer } from "./types";

/** The good Dockerfile, bottom layer first: rarely-changing things low, app code on top. */
const LAYERS: StackLayer[] = [
  { id: "base", label: "FROM python:3.12-slim", detail: "45 MB" },
  { id: "req", label: "COPY requirements.txt", detail: "1 KB" },
  { id: "deps", label: "RUN pip install", detail: "38 MB" },
  { id: "code", label: "COPY . .", detail: "200 KB" },
];

function build(config: PatternConfig): SimStep[] {
  const changeDeps = readBool(config, "deps");
  const noIgnore = readBool(config, "noIgnore");
  const codeSize = noIgnore ? "310 MB (.git, venv…)" : "200 KB";
  const s = new Scene();

  s.infra("dev", 0, 0, { caption: "your laptop", title: "You", icon: "code", props: [{ key: "changed", value: "—" }] });
  s.stack("image", 0, 0, {
    title: "shop-api:1",
    caption: "docker image",
    icon: "layers",
    layers: LAYERS.map((l) => (l.id === "code" ? { ...l, detail: codeSize } : l)),
    spread: 1,
  });
  s.infra("registry", 0, 0, { caption: "registry", title: "Docker Hub", icon: "package", props: [{ key: "layers", value: "0" }] });
  s.infra("server", 0, 0, { caption: "server", title: "prod-1", icon: "server", props: [{ key: "running", value: "—" }] });
  s.edge("dev-image", "dev", "image", { label: "docker build" });
  s.edge("image-registry", "image", "registry", { label: "docker push" });
  s.edge("registry-server", "registry", "server", { label: "docker pull" });

  s.metric("build time", "—").metric("uploaded", "—");
  s.step({
    title: "Each instruction makes a layer",
    narrative: "A Dockerfile is a recipe. Every `FROM`, `COPY` and `RUN` adds one **read-only layer** on top of the one below, like sheets in a stack.",
    insight: "An image is just these layers. Knowing that is the key to fast builds.",
    code: "from",
    active: ["image"],
  });

  for (const l of LAYERS) s.layer("image", l.id, { state: "new" });
  s.metric("build time", "52 s", { tone: "warning", bar: 1 });
  s.mem("cache", "empty → 4 layers", "new");
  s.step({
    title: "First build: every layer is built",
    narrative: "Nothing is cached yet, so Docker runs every step. `pip install` alone takes most of the **52 seconds**.",
    insight: "Docker saves each layer with a key made from its instruction and its input files.",
    code: "build",
    active: ["dev", "image"],
    packet: { edge: "dev-image", label: "docker build" },
  });

  s.prop("registry", "layers", "4").metric("uploaded", noIgnore ? "393 MB" : "83 MB", { bar: noIgnore ? 1 : 0.25 });
  s.step({
    title: "Push all four layers",
    narrative: "The registry has none of them yet, so all four layers are uploaded.",
    insight: "Registries store each layer once, by its content hash, and share it between images.",
    code: "push",
    active: ["image", "registry"],
    packet: { edge: "image-registry", label: "push 4 layers" },
  });

  for (const l of LAYERS) s.layer("image", l.id, { state: "idle" });
  s.prop("dev", "changed", changeDeps ? "requirements.txt" : "app.py, 1 line", "warning");
  s.step({
    title: changeDeps ? "You add a new library" : "You change one line of code",
    narrative: changeDeps
      ? "You add `requests` to **requirements.txt**. That file is an input to the second layer."
      : noIgnore
        ? "You fix a typo in **app.py**. Without a `.dockerignore`, `COPY . .` also copies `.git` and your virtualenv, which change all the time."
        : "You fix a typo in **app.py**. Only the last `COPY . .` reads that file.",
    insight: "Docker compares each layer's inputs with the cache, from the bottom up.",
    code: "edit",
    active: ["dev"],
  });

  const rebuilt = changeDeps ? ["req", "deps", "code"] : ["code"];
  for (const l of LAYERS) s.layer("image", l.id, { state: rebuilt.includes(l.id) ? "rebuilt" : "cached" });
  s.patchStack("image", { focus: rebuilt[0] });
  s.metric("build time", changeDeps ? "50 s" : "2 s", { tone: changeDeps ? "warning" : "success", bar: changeDeps ? 0.96 : 0.04 });
  s.mem("cache", `${4 - rebuilt.length} hits · ${rebuilt.length} rebuilt`, "value");
  s.step({
    title: changeDeps ? "Rebuild from the changed layer up" : "Rebuild: only the top layer runs",
    narrative: changeDeps
      ? "The cache breaks at `COPY requirements.txt`, so that layer **and every layer above it** rebuilds, including the slow install."
      : "The base image, `requirements.txt` and `pip install` all come from the cache. Only `COPY . .` runs: **2 seconds**.",
    insight: changeDeps
      ? "That's the right price: new dependencies really do need a new install."
      : "Putting code last keeps the slow, rarely-changing layers cached.",
    code: "cache",
    active: ["dev", "image"],
    packet: { edge: "dev-image", label: "docker build", tone: changeDeps ? "warning" : "success" },
  });

  const pushed = changeDeps ? "38 MB" : noIgnore ? "310 MB" : "200 KB";
  s.prop("registry", "layers", changeDeps ? "7" : "5").metric("uploaded", pushed, { bar: changeDeps || noIgnore ? 0.8 : 0.02, tone: changeDeps || noIgnore ? "warning" : "success" });
  s.step({
    title: `Push only what changed: ${pushed}`,
    narrative: `The registry already has the cached layers, so only the ${rebuilt.length === 1 ? "new top layer" : `${rebuilt.length} new layers`} travel: **${pushed}**.`,
    insight: noIgnore && !changeDeps ? "A `.dockerignore` would make this 200 KB. Keep junk out of your build context." : "Small changes mean small uploads and fast deploys.",
    code: "push",
    active: ["image", "registry"],
    packet: { edge: "image-registry", label: `push ${pushed}`, tone: changeDeps || noIgnore ? "warning" : "success" },
  });

  s.patchStack("image", {
    focus: "rw",
    layers: [...LAYERS.map((l) => ({ ...l, state: "cached" as const, detail: l.id === "code" ? codeSize : l.detail })), { id: "rw", label: "container layer", detail: "writable · deleted with it", state: "new" }],
  });
  s.prop("server", "running", "shop-api:1", "success").patchInfra("server", { status: "up" });
  s.step({
    title: "Run: a thin writable layer on top",
    narrative: "The server pulls only the layers it lacks. Starting a container adds one **writable layer** over the read-only image.",
    insight: "Anything written there disappears with the container, so real data goes in a volume or a database.",
    code: "run",
    active: ["registry", "server", "image"],
    packet: { edge: "registry-server", label: "pull" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  const layers: StackLayer[] = [
    { id: "base", label: "FROM python:3.12-slim", detail: "45 MB" },
    { id: "code", label: "COPY . .", detail: "200 KB" },
    { id: "deps", label: "RUN pip install", detail: "38 MB" },
  ];
  s.infra("dev", 0, 0, { caption: "your laptop", title: "You", icon: "code", props: [{ key: "changed", value: "—" }] });
  s.stack("image", 0, 0, { title: "shop-api:1", caption: "docker image", icon: "layers", layers, spread: 1 });
  s.infra("registry", 0, 0, { caption: "registry", title: "Docker Hub", icon: "package", props: [{ key: "layers", value: "0" }] });
  s.edge("dev-image", "dev", "image", { label: "docker build" });
  s.edge("image-registry", "image", "registry", { label: "docker push" });

  s.metric("build time", "—").metric("uploaded", "—");
  s.step({
    title: "Code is copied before the install",
    narrative: "This Dockerfile copies **all the code first**, then runs `pip install`. It works, and it looks harmless.",
    insight: "Layer order decides what the cache can reuse.",
    code: "copy-all",
    active: ["image"],
  });

  for (const l of layers) s.layer("image", l.id, { state: "new" });
  s.metric("build time", "52 s", { tone: "warning", bar: 1 });
  s.step({
    title: "First build: 52 seconds",
    narrative: "The first build costs the same either way: every layer has to be built once.",
    insight: "The difference shows up on the second build.",
    code: "build",
    active: ["dev", "image"],
    packet: { edge: "dev-image", label: "docker build" },
  });

  for (const l of layers) s.layer("image", l.id, { state: "idle" });
  s.prop("dev", "changed", "app.py, 1 line", "warning");
  s.step({
    title: "Change one line of code",
    narrative: "You fix a typo in **app.py**. The `COPY . .` layer now has different inputs.",
    insight: "A changed layer invalidates every layer stacked on top of it.",
    code: "edit",
    active: ["dev"],
  });

  s.layer("image", "base", { state: "cached" }).layer("image", "code", { state: "rebuilt" }).layer("image", "deps", { state: "rebuilt" });
  s.patchStack("image", { focus: "deps" });
  s.metric("build time", "50 s", { tone: "danger", bar: 0.96 });
  s.step({
    title: "pip install runs again, for a typo",
    narrative: "Because the install sits **above** the code, it reruns on every code change: **50 seconds** each build, all day.",
    insight: "Ten builds a day is eight minutes of waiting, per developer, plus CI.",
    code: "install",
    active: ["dev", "image"],
    packet: { edge: "dev-image", label: "docker build", tone: "danger" },
  });

  s.prop("registry", "layers", "5").metric("uploaded", "38 MB", { tone: "danger", bar: 0.8 });
  s.step({
    title: "Every push uploads 38 MB",
    narrative: "The rebuilt dependency layer has a new hash, so it's uploaded again, and every server downloads it again.",
    insight: "Slow builds turn into slow deploys.",
    code: "push",
    active: ["image", "registry"],
    packet: { edge: "image-registry", label: "push 38 MB", tone: "danger" },
  });
  return s.steps;
}

export const dockerLayers: PatternDefinition = {
  id: "dockerLayers",
  name: "Docker Image Layers",
  category: "containers",
  tagline: "Order your Dockerfile so the cache does the work",
  intent: "An image is a stack of cached layers; a change rebuilds its layer and everything above it.",
  controls: [
    { type: "toggle", key: "deps", label: "Change requirements.txt", icon: "package" },
    { type: "toggle", key: "noIgnore", label: "Forget .dockerignore", icon: "code" },
  ],
  defaultConfig: { deps: false, noIgnore: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 45], [40, 45], [70, 25], [92, 60]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
  snippets: () => import("./snippets/dockerLayers"),
  anti: {
    title: "Copy everything, then install",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "Write every Dockerfile **slowest-changing first**: base image, dependency list, install, then your code.",
      "Builds or CI feel slow, or deploys upload hundreds of megabytes for a one-line fix.",
      "You want small images: a slim base, a `.dockerignore`, and multi-stage builds.",
    ],
    avoidWhen: [
      "Don't split every command into its own layer just for caching: tiny `RUN` steps that always change together belong in one `RUN`.",
      "Don't rely on the cache for security updates: rebuild from a fresh base image regularly (`--pull`).",
    ],
    related: [
      { id: "containerVsVm", note: "What a container actually is, compared with a virtual machine." },
      { id: "k8sBasics", note: "Kubernetes runs these images as pods across many servers." },
      { id: "builder", note: "A Dockerfile is a builder: each instruction adds one more piece until the image is complete." },
      { id: "prototype", note: "An image is a prototype: every container starts as a copy of it." },
    ],
  },
  interview: {
    pitch:
      "A Docker image is a stack of **read-only layers**, one per instruction that changes files. Docker caches each layer by its instruction and inputs, and the cache breaks at the **first changed layer**: everything above it rebuilds. So I order a Dockerfile from least to most frequently changing: base image, dependency list, install, then the app code. A container adds one thin **writable layer** on top.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between an image and a container?",
        a: "An image is the read-only template: its layers. A container is a running process started from it, plus a writable layer. Delete the container and that layer is gone, so persistent data belongs in a **volume**.",
      },
      {
        level: "experienced",
        q: "Why is `COPY . .` before `npm install` / `pip install` slow?",
        a: "Any code change changes that layer's inputs, which busts the cache for every layer after it, including the install. Copy the dependency manifest first, install, then copy the code.",
      },
      {
        level: "experienced",
        q: "How do you make an image smaller?",
        a: "Start from a slim or distroless base, use a **multi-stage build** (compile in one stage, copy only the result into a small final stage), clean up in the same `RUN` that installs, and add a `.dockerignore`.",
      },
      {
        level: "experienced",
        q: "Two images share the same base. Is it stored twice?",
        a: "No. Layers are addressed by their content hash, so the registry and each server keep one copy and share it. Pulling the second image downloads only its unique layers.",
      },
      {
        level: "senior",
        q: "How do you keep secrets and unsafe packages out of your images?",
        a: "A secret copied in one layer **stays in the image**, even if a later layer deletes it. Pass it with a build secret mount (`RUN --mount=type=secret`) or at run time. Scan images for known security holes, rebuild often to get fixes, **sign** them, and let the cluster run only signed images. Deploy by digest and not by tag, because a tag can be moved.",
      },
    ],
    tradeoffs: [
      "Slim and distroless bases are smaller and safer, but have no shell or tools for debugging inside the container.",
      "Pinning exact versions (`python:3.12.4`) makes builds reproducible; floating tags pick up security fixes automatically.",
      "Cached builds are fast, but a stale cache can hide that a fresh install would now pull different versions. Lock files fix that.",
    ],
    numbers: [
      "Base images: alpine ≈ 5 MB, debian-slim ≈ 30 MB, full distro images 100 MB +",
      "Cached layer: milliseconds · dependency install: tens of seconds to minutes",
      "Layer ids are SHA-256 hashes of their content",
    ],
  },
  refactor: [
    {
      title: "Copy only the dependency list first",
      narrative: "Before any code, `COPY requirements.txt .` on its own. It changes rarely.",
      insight: "A small, stable layer near the bottom stays cached for weeks.",
      code: "deps-copy",
    },
    {
      title: "Install before copying the code",
      narrative: "Run `pip install` right after, while only `requirements.txt` is in the image.",
      insight: "Now the slow install only depends on the dependency list, not on your code.",
      code: "deps",
    },
    {
      title: "Copy the code last",
      narrative: "Move `COPY . .` to the very end, and add a `.dockerignore` so only real source files go in.",
      insight: "Code changes now rebuild one small layer: 2 seconds instead of 50.",
      code: "code",
      add: ["image", "dev", "registry"],
    },
    {
      title: "Ship it",
      narrative: "Servers pull only the layers they don't already have and start a container.",
      insight: "Fast builds become fast deploys.",
      code: "run",
      add: ["server"],
      wire: ["registry-server"],
    },
  ],
};
