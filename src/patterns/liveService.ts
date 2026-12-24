import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

const FAULTS = ["none", "tag", "cert", "cname"] as const;
type Fault = (typeof FAULTS)[number];
type Move = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

/** The first request: look up the name, knock on the door, reach a pod, come back. */
const TRIP: { packet: Move; traffic: Move[] } = {
  packet: { edge: "user-dns", label: "api.shop.com?" },
  traffic: [
    { edge: "user-dns", label: "address", tone: "success", reverse: true, delay: 0.2 },
    { edge: "user-lb", label: "GET /items", delay: 0.4 },
    { edge: "lb-pods", label: "GET /items", delay: 0.6 },
    { edge: "lb-pods", label: "200 ✓", tone: "success", reverse: true, delay: 0.8 },
    { edge: "user-lb", label: "200 ✓", tone: "success", reverse: true, delay: 1 },
  ],
};

function build(config: PatternConfig): SimStep[] {
  const fault: Fault = readString(config, "fault", FAULTS, "none");
  const again = readBool(config, "again");
  const s = new Scene();
  const done = (n: number) => s.metric("pieces in place", `${n} of 9`, { tone: n === 9 ? "success" : undefined, bar: n / 9 });
  const live = (text: string, tone: Tone) => s.metric("api.shop.com", text, { tone });

  s.infra("ci", 0, 0, { caption: "code and builds", title: "Shop repo", icon: "branch", props: [{ key: "commit", value: "—" }] });
  s.infra("ecr", 0, 0, { caption: "registry", title: "ECR", icon: "container", status: "up", props: [{ key: "images", value: "none yet" }] });
  s.edge("ci-ecr", "ci", "ecr");
  s.group("aws", { title: "Built by Terraform", members: ["ecr", "cluster"], icon: "cloud" });
  s.infra("argo", 0, 0, { caption: "delivery robot", title: "Argo CD", icon: "workflow", status: "up", props: [{ key: "watches", value: "config repo" }] });
  s.group("cluster", { title: "Kubernetes cluster", members: ["argo"], icon: "helm" });
  done(1);
  live("doesn't exist", "warning");
  s.mem("bucket", "shop-uploads", "new").mem("cluster", "shop (empty)", "new");
  s.step({
    title: "1. Build the ground",
    narrative: "Think of opening a shop in a new street. First comes the **building**. One Terraform command makes the cluster with **Argo CD** in it, the image registry and the bucket for files.",
    insight: "It's written down in files, so you can build the same street again tomorrow. More in **Terraform**.",
    code: "ground",
    active: ["ecr", "argo"],
    packet: { edge: "ci-ecr", label: "terraform apply" },
  });

  s.prop("ci", "commit", "a1b2c3d", "accent").prop("ci", "tests", "passed", "success");
  s.mem("commit", "a1b2c3d", "new");
  done(2);
  s.step({
    title: "2. Push the code",
    narrative: "You push a commit. A machine picks it up, runs the **tests**, and packs the app and all it needs into one **image**.",
    insight: "The same steps run every time, on a clean machine. \"It works on my laptop\" doesn't count. More in **CI/CD Pipeline**.",
    code: "push",
    active: ["ci"],
  });

  s.prop("ecr", "images", "shop-api:a1b2c3d", "accent");
  s.mem("image", "shop-api:a1b2c3d", "new");
  done(3);
  s.step({
    title: "3. Store the image",
    narrative: "The finished image goes to **ECR**, the storage room for images. Its tag is the commit, `a1b2c3d`.",
    insight: "With the commit as the tag, you always know which code is running. `latest` can't tell you. More in **Container Registry (ECR)**.",
    code: "image",
    active: ["ci", "ecr"],
    packet: { edge: "ci-ecr", label: "shop-api:a1b2c3d" },
  });

  const wanted = fault === "tag" ? "a1b2c3" : "a1b2c3d";
  s.infra("config", 0, 0, { caption: "git · what should run", title: "Config repo", icon: "doc", props: [{ key: "tag", value: wanted, tone: fault === "tag" ? "danger" : "accent" }] });
  s.edge("ci-config", "ci", "config");
  s.edge("config-argo", "config", "argo");
  s.mem("wanted", `shop-api:${wanted}`, fault === "tag" ? "error" : "new");
  done(4);
  s.step({
    title: "4. Write down what should run",
    narrative:
      fault === "tag"
        ? "The new tag goes into a second repo that says **what should run**. Somebody types it by hand and loses the last letter: `a1b2c3`."
        : "The pipeline writes the new tag into a second repo. It holds one thing: **what should run** in the cluster.",
    insight: "Every release is now one small commit. To go back, you undo that commit. More in **GitOps with Argo CD**.",
    code: "config",
    active: ["ci", "config"],
    packet: { edge: "ci-config", label: `tag: ${wanted}`, tone: fault === "tag" ? "danger" : "accent" },
  });

  s.infra("pods", 0, 0, { caption: "deployment", title: "Shop pods", icon: "boxes", status: "busy", load: 0.1, props: [{ key: "ready", value: "0 of 2", tone: "warning" }] });
  s.groupMembers("cluster", ["argo", "pods"]);
  s.edge("argo-pods", "argo", "pods");
  s.edge("ecr-pods", "ecr", "pods");
  if (fault === "tag") {
    s.prop("pods", "status", "ImagePullBackOff", "danger");
    s.mem("pods", "image not found", "error");
    s.step({
      title: "The image doesn't exist",
      narrative: "Argo CD starts the pods with `a1b2c3`, but ECR has no such image. The pods show **ImagePullBackOff**: they try, wait, and try again.",
      insight: "`kubectl describe pod` shows the exact name it asked for. Compare it with the tags in ECR, letter by letter.",
      code: "badtag",
      active: ["argo", "pods", "ecr"],
      packet: { edge: "argo-pods", label: "start a1b2c3" },
      traffic: [
        { edge: "ecr-pods", label: "a1b2c3?", reverse: true, delay: 0.35 },
        { edge: "ecr-pods", label: "not found ✗", tone: "danger", delay: 0.8 },
      ],
    });
    s.prop("config", "tag", "a1b2c3d", "success");
    s.prop("pods", "status", "Running", "success");
    s.mem("wanted", "shop-api:a1b2c3d", "new").free("pods");
  }
  s.patchInfra("pods", { status: "up", load: 0.2 }).prop("pods", "ready", "2 of 2", "success");
  s.mem("running", "shop-api:a1b2c3d", "new").mem("cluster", "shop (2 pods)");
  done(5);
  s.step({
    title: fault === "tag" ? "5. Fix one letter" : "5. The robot starts it",
    narrative:
      fault === "tag"
        ? "You fix the tag with one commit. Argo CD sees it and tries again. This time the image is there, and two pods start."
        : "**Argo CD** sees the change. It fills in the **Helm** chart with the new tag, and the cluster starts two pods. They fetch the image from ECR.",
    insight: "Nobody types commands into the live cluster. It always becomes what the repo says. More in **Helm Charts**.",
    code: "deploy",
    active: ["config", "argo", "pods", "ecr"],
    packet: { edge: "config-argo", label: "new tag" },
    traffic: [
      { edge: "argo-pods", label: "start 2 pods", delay: 0.4 },
      { edge: "ecr-pods", label: "image", tone: "success", delay: 0.75 },
    ],
  });

  s.infra("lb", 0, 0, { caption: "ingress · load balancer", title: "Front door", icon: "door", status: "up", props: [{ key: "route", value: "/ → shop-api" }] });
  s.groupMembers("cluster", ["argo", "pods", "lb"]);
  s.edge("lb-pods", "lb", "pods");
  if (fault === "cert") {
    s.patchInfra("lb", { status: "busy" }).prop("lb", "certificate", "pending", "danger");
    s.mem("certificate", "not proven yet", "error");
    live("no HTTPS yet", "danger");
    s.step({
      title: "The door has no certificate",
      narrative: "The Ingress asks for HTTPS, but the certificate is still **pending**. You asked for it, and forgot to prove that `api.shop.com` is yours. So the door can't open.",
      insight: "The proof is a small DNS record that only the owner can add. Until the certificate is *issued*, the Ingress gets no address.",
      code: "nocert",
      active: ["lb"],
    });
    s.patchInfra("lb", { status: "up" });
  }
  s.prop("lb", "certificate", "api.shop.com", "success").prop("lb", "address", "k8s-shop.elb…", "accent");
  s.mem("certificate", "valid for api.shop.com", "new").mem("address", "k8s-shop.elb.amazonaws.com", "new");
  done(6);
  live("name unknown", "warning");
  s.step({
    title: fault === "cert" ? "6. Prove it, and the door opens" : "6. A front door with a lock",
    narrative:
      fault === "cert"
        ? "You add the proof to DNS, and minutes later the certificate is issued. Now the **Ingress** gets its load balancer, with a long, ugly address."
        : "The **Ingress** asks the cloud for a load balancer. It knows the way to your pods and shows a **certificate**, so HTTPS works. Its address is long and ugly.",
    insight: "Pods come and go, but the door stays the same. More in **Ingress** and **HTTPS & Certificates**.",
    code: "door",
    active: ["lb", "pods"],
    packet: { edge: "lb-pods", label: "are you ready?" },
    traffic: [{ edge: "lb-pods", label: "yes ✓", tone: "success", reverse: true, delay: 0.7 }],
  });

  s.infra("user", 0, 0, { caption: "browser", title: "First visitor", icon: "phone", props: [{ key: "types", value: "api.shop.com" }] });
  s.infra("dns", 0, 0, { caption: "phone book", title: "DNS", icon: "book", status: "up", props: [{ key: "api.shop.com", value: "—" }] });
  s.edge("user-dns", "user", "dns");
  s.edge("user-lb", "user", "lb");
  if (fault === "cname") {
    s.prop("dns", "api.shop.com", "not found", "danger").prop("user", "sees", "site not found", "danger");
    s.mem("CNAME", "missing", "null");
    s.step({
      title: "Nobody knows the name",
      narrative: "Everything runs, but the browser says **site not found**. DNS has no entry for `api.shop.com`, so the visitor never reaches your door.",
      insight: "Test one piece at a time: `dig api.shop.com` checks the name. If it's empty, don't search in your code.",
      code: "nocname",
      active: ["user", "dns"],
      packet: { edge: "user-dns", label: "api.shop.com?" },
      traffic: [{ edge: "user-dns", label: "no such name ✗", tone: "danger", reverse: true, delay: 0.7 }],
    });
    s.prop("user", "sees", "trying again");
  }
  s.edge("dns-lb", "dns", "lb", { label: "points to" });
  s.prop("dns", "api.shop.com", "CNAME", "success");
  s.mem("CNAME", "api.shop.com → k8s-shop.elb…", "new");
  done(7);
  live("name ready", "success");
  s.step({
    title: "7. Put the name in the phone book",
    narrative: "You add a **CNAME**: `api.shop.com` is another name for the load balancer's long address. Now the name leads to your door.",
    insight: "Point to the load balancer's *name*, not its IP address, because the IP can change. More in **DNS**.",
    code: "cname",
    active: ["dns", "lb"],
    packet: { edge: "dns-lb", label: "CNAME", tone: "success" },
  });

  s.prop("user", "sees", "the shop", "success");
  s.patchInfra("pods", { load: 0.35 });
  done(8);
  live("200 OK", "success");
  s.step({
    title: "8. The first visitor",
    narrative: "Someone opens `https://api.shop.com`. DNS gives the address, the front door checks the route, a **pod** answers. It takes less than a second.",
    insight: "Everything before this step happened once. This trip happens for **every request**.",
    code: "request",
    active: ["user", "dns", "lb", "pods"],
    ...TRIP,
  });

  s.infra("watch", 0, 0, { caption: "numbers and graphs", title: "Watch it", icon: "dashboard", status: "up", props: [{ key: "errors", value: "0%", tone: "success" }] });
  s.edge("pods-watch", "pods", "watch");
  done(9);
  s.mem("alert", "if more than 1% fail", "ref");
  s.step({
    title: "9. Keep an eye on it",
    narrative: "**Prometheus** reads the pods' numbers, **Grafana** draws them, and an alert calls you if too many requests fail.",
    insight: "Without this step, your users find the problems for you. More in **Prometheus** and **Grafana**.",
    code: "watch",
    active: ["pods", "watch"],
    packet: { edge: "pods-watch", label: "errors, speed", tone: "success" },
  });

  if (again) {
    s.prop("ci", "commit", "e4f5a6b", "accent").prop("ecr", "images", "shop-api:e4f5a6b", "accent").prop("config", "tag", "e4f5a6b", "accent");
    s.mem("commit", "e4f5a6b", "new").mem("image", "shop-api:e4f5a6b", "new").mem("wanted", "shop-api:e4f5a6b", "new").mem("running", "shop-api:e4f5a6b", "new");
    s.metric("next release", "about 10 min", { tone: "success" });
    s.step({
      title: "The next release is easy",
      narrative: "The next day you push again. Test, image, tag, Argo CD: **the same path runs by itself**. The door, the name and the certificate don't change.",
      insight: "The first time takes days. That work is why every later release is one `git push`.",
      code: "again",
      active: ["ci", "ecr", "config", "argo", "pods"],
      packet: { edge: "ci-ecr", label: "e4f5a6b" },
      traffic: [
        { edge: "ci-config", label: "tag: e4f5a6b", delay: 0.3 },
        { edge: "config-argo", label: "new tag", delay: 0.5 },
        { edge: "argo-pods", label: "replace pods", delay: 0.75 },
        { edge: "ecr-pods", label: "image", tone: "success", delay: 1 },
      ],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("dev", 0, 0, { caption: "you, by hand", title: "Your laptop", icon: "user", props: [{ key: "notes", value: "in your head" }] });
  s.infra("box", 0, 0, { caption: "one rented server", title: "my-server", icon: "server", status: "up", load: 0.2, props: [{ key: "app", value: "—" }] });
  s.infra("user", 0, 0, { caption: "browser", title: "Visitor", icon: "phone", props: [{ key: "types", value: "203.0.113.7" }] });
  s.edge("dev-box", "dev", "box", { label: "ssh" });
  s.edge("user-box", "user", "box");
  s.mem("written down", "nothing", "null");
  s.metric("time to rebuild it", "—");
  s.step({
    title: "Log in and set it up",
    narrative: "You rent one server, log in with SSH, and install things until it works. It takes **an afternoon**.",
    insight: "For a first try this is fine. Nobody else knows what you did, and next month you won't either.",
    code: "setup",
    active: ["dev", "box"],
    packet: { edge: "dev-box", label: "install node" },
    traffic: [
      { edge: "dev-box", label: "edit config", delay: 0.35 },
      { edge: "dev-box", label: "open port", delay: 0.7 },
    ],
  });
  s.prop("box", "app", "copied by hand");
  s.prop("user", "sees", "Not secure!", "warning");
  s.step({
    title: "Copy the code over",
    narrative: "You copy the files from your laptop and start the app. Visitors must type a **number** instead of a name, and the browser says *Not secure*.",
    insight: "Which version is running? Whatever was on your laptop that day.",
    code: "copy",
    active: ["dev", "box", "user"],
    packet: { edge: "dev-box", label: "scp app/" },
    traffic: [{ edge: "user-box", label: "http://203…", tone: "warning", delay: 0.6 }],
  });
  s.patchInfra("box", { status: "busy", load: 0.9 }).prop("box", "app", "restarting", "warning").prop("user", "sees", "an error", "danger");
  s.step({
    title: "Every update is an outage",
    narrative: "For a new version you stop the app, copy, and start again. For a minute, visitors see an **error**. So you update less and less often.",
    insight: "Old software piles up, and each update gets scarier than the last one.",
    code: "update",
    active: ["dev", "box", "user"],
    packet: { edge: "dev-box", label: "stop, copy, start" },
    traffic: [{ edge: "user-box", label: "error ✗", tone: "danger", reverse: true, delay: 0.7 }],
  });
  s.patchInfra("box", { status: "down", load: 0 }).prop("box", "app", "gone", "danger");
  s.metric("time to rebuild it", "2 days", { tone: "danger", bar: 1 });
  s.mem("written down", "still nothing", "error");
  s.step({
    title: "The server dies",
    narrative: "One night the disk breaks. The app, the uploads and all your small fixes are **gone**. You start again from memory.",
    insight: "If a machine can't be replaced in minutes, it isn't yours. You are its servant.",
    code: "dead",
    active: ["box", "user"],
    packet: { edge: "user-box", label: "no answer ✗", tone: "danger" },
  });
  return s.steps;
}

export const liveService: PatternDefinition = {
  ...lessonInfo("liveService"),
  intent: "Follow one small service from an empty cloud account to a public address: ground, code, image, robot, front door, name, first visitor, and someone watching.",
  controls: [
    {
      type: "select",
      key: "fault",
      label: "What goes wrong",
      options: [
        { value: "none", label: "Nothing", icon: "badge" },
        { value: "tag", label: "Wrong image tag", icon: "container" },
        { value: "cert", label: "No certificate", icon: "lock" },
        { value: "cname", label: "Missing CNAME", icon: "signpost" },
      ],
    },
    { type: "toggle", key: "again", label: "Ship again", icon: "send" },
  ],
  defaultConfig: { fault: "none", again: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/liveService"),
  anti: { title: "One server, set up by hand", build: buildAnti },
  guide: {
    useWhen: [
      "Several people release the same service, and it must stay up while they do it.",
      "You already have, or will have, more than a handful of services. They can all share this path.",
      "You must be able to say **who changed what**, and to build everything again from files.",
    ],
    avoidWhen: [
      "It's a first test or a small site. A hosting service that takes your repo and gives you a URL is enough.",
      "Nobody on the team knows Kubernetes. A simpler container service from your cloud needs far less care.",
      "Don't add all pieces in one week. Start with CI and images, then add the rest one by one.",
    ],
    related: [
      { id: "cicd", note: "Steps 2 and 3 in detail: test, build and push, on every commit." },
      { id: "argoCd", note: "Steps 4 and 5 in detail: the cluster follows what the config repo says." },
      { id: "ingress", note: "Step 6 in detail: one front door, and rules for where each request goes." },
      { id: "terraform", note: "Step 1 in detail: cloud resources written down as files." },
      { id: "dns", note: "Step 7 in detail: how a name becomes an address." },
    ],
  },
  interview: {
    pitch:
      "**Terraform** creates the cluster, the registry and the bucket. A push starts **CI**: test, build an image, push it to **ECR** with the commit as its tag. CI writes that tag to a config repo, and **Argo CD** rolls it out with a Helm chart. An **Ingress** gives me a load balancer with a certificate, and a **CNAME** points my domain to it. **Prometheus** and **Grafana** watch it, and an alert calls me when users get errors.",
    followUps: [
      {
        level: "beginner",
        q: "What happens between git push and a user seeing the change?",
        a: "Tests run, an image is built and stored, the wanted tag is changed in a repo, the cluster starts new pods with that image, and the load balancer sends requests to them once they're ready. DNS and the certificate stay as they are.",
      },
      {
        level: "beginner",
        q: "What is a CNAME?",
        a: "A DNS entry that says *this name is another name for that name*. `api.shop.com` points to the load balancer's long name. For the bare domain, `shop.com`, a normal CNAME isn't allowed, so DNS providers offer their own kind of entry, called *alias* on AWS.",
      },
      {
        level: "experienced",
        q: "The URL doesn't work. Where do you look?",
        a: "Walk the path from the outside in, one piece at a time. `dig` for the name, `curl -v` for the certificate and the status code, then the Ingress (does it have an address?), the Service (does it have ready pods?), and last the pod's status and logs. A **503** from the load balancer usually means that it has no pod to send the request to.",
      },
      {
        level: "experienced",
        q: "A pod shows ImagePullBackOff. What can it be?",
        a: "The tag or the repository name is wrong, the image was never pushed, the node may not read from the registry, or the image was built for another processor type, such as ARM instead of x86. `kubectl describe pod` shows the real message.",
      },
      {
        level: "experienced",
        q: "Why two repos, one for code and one for config?",
        a: "The config repo is a clean list of what runs where, and when it changed. A rollback is one undone commit, without a new build. It also keeps rights apart: the pipeline can write a tag, but it needs no password for the cluster.",
      },
      {
        level: "senior",
        q: "Which of these pieces can take the whole service down?",
        a: "At request time: DNS, the load balancer, the pods and their database. So spread pods over several data centers. Terraform, CI, the registry and Argo CD can be down for an hour and users won't notice. You just can't release. One trap is the registry: if a node dies while it's down, new pods can't fetch their image.",
      },
      {
        level: "senior",
        q: "How would you keep this path safe?",
        a: "Short-lived logins for CI instead of saved keys, reviews on the config repo, a scan of each image, tags that can't be overwritten, secrets outside of git, and a plan that a person reads before Terraform changes production. Also renew certificates by machine: a forgotten one is a famous way to go down.",
      },
    ],
    tradeoffs: [
      "Every release is safe and boring, but you must build and look after many pieces first.",
      "Two repos make the history clear, but a change needs two places.",
      "One shared path for all services saves work, but when the path breaks, nobody can release.",
    ],
    numbers: [
      "First setup: days to weeks. Each later release: often 5–15 minutes",
      "A new managed Kubernetes cluster takes roughly 10 minutes to build",
      "Argo CD looks at the repo about every 2–3 minutes, or at once with a webhook",
    ],
  },
  refactor: [
    {
      title: "Write the ground down in files",
      narrative: "Terraform builds the cluster and the registry. The server that only you understood goes away.",
      insight: "If it's in a file, anyone on the team can build it again.",
      code: "ground",
      cut: ["dev", "box"],
      add: ["ecr", "argo", "cluster", "aws"],
    },
    {
      title: "Let a machine build the image",
      narrative: "Each push is tested, packed and stored with its commit as the tag.",
      insight: "You always know which code is running.",
      code: "image",
      add: ["ci"],
      wire: ["ci-ecr"],
    },
    {
      title: "Let the cluster follow a repo",
      narrative: "The wanted tag is a line in the config repo. Argo CD makes the cluster match it.",
      insight: "No more SSH, no more copying files.",
      code: "deploy",
      add: ["config", "pods"],
      wire: ["ci-config", "config-argo", "argo-pods", "ecr-pods"],
    },
    {
      title: "A front door and a real name",
      narrative: "The Ingress gives you a load balancer with a certificate. A CNAME makes the address short.",
      insight: "Visitors type a name and see the lock.",
      code: "cname",
      add: ["lb", "dns", "user"],
      wire: ["user-dns", "dns-lb", "user-lb", "lb-pods"],
    },
    {
      title: "Watch it",
      narrative: "Prometheus and Grafana show errors and speed, and an alert calls you.",
      insight: "You know about a problem before the visitors write to you.",
      code: "watch",
      add: ["watch"],
      wire: ["pods-watch"],
    },
  ],
};
