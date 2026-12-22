import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep, StackLayer } from "./types";

/** Same numbers as the code listings: one 16 GB server, 2 copies already running. */
const VM_LAYERS: StackLayer[] = [
  { id: "hw", label: "Hardware", detail: "16 GB RAM", state: "idle" },
  { id: "hyp", label: "Hypervisor", detail: "2 GB", state: "idle" },
  { id: "os1", label: "VM 1 · guest OS", detail: "2 GB · own kernel", state: "idle" },
  { id: "app1", label: "VM 1 · libs + shop-api", detail: "0.5 GB", state: "idle" },
  { id: "os2", label: "VM 2 · guest OS", detail: "2 GB · own kernel", state: "idle" },
  { id: "app2", label: "VM 2 · libs + shop-api", detail: "0.5 GB", state: "idle" },
];

const CTR_LAYERS: StackLayer[] = [
  { id: "hw", label: "Hardware", detail: "16 GB RAM", state: "idle" },
  { id: "os", label: "Host OS · one kernel", detail: "1.5 GB", state: "idle" },
  { id: "rt", label: "Container runtime", detail: "0.5 GB", state: "idle" },
  { id: "app1", label: "container 1 · libs + shop-api", detail: "0.5 GB", state: "idle" },
  { id: "app2", label: "container 2 · libs + shop-api", detail: "0.5 GB", state: "idle" },
];

function build(config: PatternConfig): SimStep[] {
  const more = readBool(config, "more");
  const kernelBug = readBool(config, "kernel");
  const s = new Scene();

  s.infra("dev", 0, 0, { caption: "your laptop", title: "You", icon: "code", props: [{ key: "app", value: "shop-api" }, { key: "copies", value: "2" }] });
  s.stack("vm", 0, 0, { title: "Virtual machines", caption: "server prod-1", icon: "server", layers: VM_LAYERS, spread: 0 });
  s.stack("ctr", 0, 0, { title: "Containers", caption: "server prod-2", icon: "boxes", layers: CTR_LAYERS, spread: 0 });
  s.edge("dev-vm", "dev", "vm", { label: "boot a VM" });
  s.edge("dev-ctr", "dev", "ctr", { label: "docker run" });

  s.metric("start time", "—").metric("RAM per copy", "—").metric("copies on 16 GB", "—");
  s.step({
    title: "One server, two ways to share it",
    narrative: "You want to run **2 copies** of shop-api on a 16 GB server, kept apart so they can't break each other. You can use **virtual machines** or **containers**.",
    insight: "Both give each app its own space. What differs is how much each copy has to carry.",
    code: "server",
    active: ["dev", "vm", "ctr"],
  });

  s.patchStack("vm", { spread: 1, focus: "hyp" });
  s.layer("vm", "hw", { state: "new" }).layer("vm", "hyp", { state: "new" });
  s.step({
    title: "VMs: a hypervisor slices the hardware",
    narrative: "A **hypervisor** (VMware, KVM, Hyper-V) sits on the hardware and pretends to be several separate computers, each with its own CPU, RAM and disk.",
    insight: "Each VM believes it owns a whole machine.",
    code: "hypervisor",
    active: ["vm"],
  });

  s.patchStack("vm", { focus: "os1" });
  for (const id of ["os1", "app1", "os2", "app2"]) s.layer("vm", id, { state: "new" });
  s.metric("start time", "VM ~60 s", { tone: "warning", bar: 1 });
  s.metric("RAM per copy", "VM 2.5 GB", { tone: "warning", bar: 1 });
  s.step({
    title: "Every VM boots a whole OS",
    narrative: "Because it is a full computer, each VM needs its **own operating system** and kernel: about **2 GB** of RAM before your app even starts, and a boot of about a minute.",
    insight: "You pay for a full OS per copy, even if every copy runs the same thing.",
    code: "guest-os",
    active: ["dev", "vm"],
    packet: { edge: "dev-vm", label: "boot VM", tone: "warning" },
  });

  s.patchStack("ctr", { spread: 1, focus: "os" });
  s.layer("ctr", "hw", { state: "new" }).layer("ctr", "os", { state: "new" });
  s.step({
    title: "Containers: one OS, one shared kernel",
    narrative: "Containers skip the extra OS. The server runs **one host OS**, and every container uses that same **kernel** (the core that talks to the hardware).",
    insight: "A container is not a mini computer. It is a normal process with walls around it.",
    code: "kernel",
    active: ["ctr"],
  });

  s.patchStack("ctr", { focus: "rt" });
  s.layer("ctr", "rt", { state: "new" });
  s.step({
    title: "The runtime builds the walls",
    narrative: "A **container runtime** (Docker, containerd) uses kernel features: *namespaces* so each app sees only its own files and processes, and *cgroups* to cap its CPU and RAM.",
    insight: "Same isolation of files and libraries as a VM, without booting anything.",
    code: "runtime",
    active: ["ctr"],
  });

  s.patchStack("ctr", { focus: "app1" });
  s.layer("ctr", "app1", { state: "new" }).layer("ctr", "app2", { state: "new" });
  s.metric("start time", "60 s vs 1 s", { tone: "success", bar: 0.5 });
  s.metric("RAM per copy", "2.5 GB vs 0.5 GB", { tone: "success", bar: 0.5 });
  s.step({
    title: "A container starts in about a second",
    narrative: "Each container carries only **its libraries and the app** (here 0.5 GB). Starting one is just starting a process: about **1 second**.",
    insight: "Each app still ships its own Python and libraries, so they never fight over versions.",
    code: "start",
    active: ["dev", "ctr"],
    packet: { edge: "dev-ctr", label: "docker run", tone: "success" },
  });

  for (const l of VM_LAYERS) s.layer("vm", l.id, { state: "idle" });
  for (const l of CTR_LAYERS) s.layer("ctr", l.id, { state: "idle" });
  s.patchStack("vm", { spread: 0.6, focus: undefined });
  s.patchStack("ctr", { spread: 0.6, focus: undefined });
  s.metric("copies on 16 GB", "5 VMs vs 28", { tone: "success", bar: 0.6 });
  s.step({
    title: "Count what fits: 5 VMs or 28 containers",
    narrative: "After the hypervisor or host OS, 14 GB is left. At 2.5 GB per VM that is **5 copies**; at 0.5 GB per container it is **28**.",
    insight: "That density is why teams pack many services onto a few servers with containers.",
    code: "density",
    active: ["vm", "ctr"],
  });

  if (more) {
    s.prop("dev", "copies", "2 → 12", "warning");
    s.patchStack("vm", { spread: 1, focus: "more", tone: "danger", layers: [...VM_LAYERS, { id: "more", label: "+10 VMs", detail: "3 fit · 7 out of RAM", state: "removed" }] });
    s.patchStack("ctr", { spread: 1, focus: "more", tone: "success", layers: [...CTR_LAYERS, { id: "more", label: "+10 containers", detail: "5 GB · all up in ~1 s", state: "new" }] });
    s.metric("copies on 16 GB", "VMs 5/5 full · ctr 12/28", { tone: "warning", bar: 1 });
    s.step({
      title: "A traffic spike: start 10 more copies",
      narrative: "The VM server has room for only **3 more** (7 fail: out of memory) and each takes a minute to boot. The container server starts **all 10 in about a second**, using 5 GB.",
      insight: "Fast, cheap copies are what make autoscaling on containers practical.",
      code: "more",
      active: ["dev", "vm", "ctr"],
      traffic: [
        { edge: "dev-vm", label: "boot ×10", tone: "danger" },
        { edge: "dev-ctr", label: "run ×10", tone: "success", delay: 0.1 },
      ],
    });
  }

  if (kernelBug) {
    s.prop("dev", "alert", "kernel bug!", "danger");
    s.patchStack("vm", { spread: 1, focus: "os1", tone: undefined });
    s.layer("vm", "os1", { state: "removed", detail: "kernel bug" }).layer("vm", "app1", { state: "removed" });
    s.patchStack("ctr", { spread: 1, focus: "os", tone: "danger" });
    for (const id of ["os", "rt", "app1", "app2"]) s.layer("ctr", id, { state: "removed" });
    s.layer("ctr", "os", { detail: "kernel bug" });
    if (more) s.layer("ctr", "more", { state: "removed" });
    s.metric("kernel bug hits", "VM: 1 copy · ctr: all", { tone: "danger", bar: 1 });
    s.step({
      title: "The trade-off: a kernel bug hits every container",
      narrative: "A crash or security hole in a kernel stays inside **one VM**, because each VM has its own. All containers on a host **share one kernel**, so they all feel it.",
      insight: "That's why clouds run untrusted customers' containers inside VMs (or micro-VMs like Firecracker).",
      code: "isolation",
      active: ["vm", "ctr"],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("dev", 0, 0, { caption: "your laptop", title: "You", icon: "code", props: [{ key: "python", value: "3.12" }] });
  s.infra("shop", 0, 0, { caption: "app", title: "shop-api", icon: "cart", props: [{ key: "needs", value: "Python 3.12" }] });
  s.infra("reports", 0, 0, { caption: "app", title: "reports", icon: "chart", props: [{ key: "needs", value: "Python 3.8" }] });
  s.infra("server", 0, 0, { caption: "bare server · shared libraries", title: "prod-1", icon: "server", status: "up", props: [{ key: "python", value: "3.8" }] });
  s.edge("dev-shop", "dev", "shop", { label: "scp + install" });
  s.edge("dev-reports", "dev", "reports", { label: "scp + install" });
  s.edge("shop-server", "shop", "server", { label: "/usr/bin/python", variant: "chaos" });
  s.edge("reports-server", "reports", "server", { label: "/usr/bin/python", variant: "chaos" });

  s.metric("apps running", "—");
  s.step({
    title: "Install both apps straight on the server",
    narrative: "No VMs, no containers: you copy both apps onto **prod-1** and they share its one Python and its system libraries.",
    insight: "Shared libraries mean every app depends on every other app's needs.",
    code: "install",
    active: ["dev", "server"],
    traffic: [
      { edge: "dev-shop", label: "install" },
      { edge: "dev-reports", label: "install", delay: 0.2 },
    ],
  });

  s.patchInfra("shop", { status: "down", tone: "danger" }).patchInfra("reports", { status: "up" });
  s.metric("apps running", "1 / 2", { tone: "warning", bar: 0.5 });
  s.step({
    title: "shop-api needs 3.12, the server has 3.8",
    narrative: "**shop-api** uses a Python 3.12 feature, but the server's Python is 3.8, so it crashes on start.",
    insight: "The server is not the machine you tested on.",
    code: "versions",
    active: ["shop", "server"],
    packet: { edge: "shop-server", label: "SyntaxError", tone: "danger" },
  });

  s.prop("dev", "python", "3.12 ✓ works here", "success");
  s.step({
    title: "\"But it works on my machine\"",
    narrative: "On your laptop shop-api runs fine, because your laptop has Python 3.12. The code is the same; the **environment** is not.",
    insight: "Without packaging the environment with the app, every machine is a little different.",
    code: "laptop",
    active: ["dev", "shop"],
  });

  s.prop("server", "python", "3.12 (upgraded)", "warning");
  s.patchInfra("shop", { status: "up", tone: undefined }).patchInfra("reports", { status: "down", tone: "danger" });
  s.step({
    title: "Upgrade Python: now reports breaks",
    narrative: "You upgrade the server to 3.12. shop-api starts, and **reports**, which needs 3.8, crashes instead.",
    insight: "On a shared install, fixing one app can break another.",
    code: "upgrade",
    active: ["server", "reports"],
    packet: { edge: "reports-server", label: "ImportError", tone: "danger" },
  });

  s.metric("apps running", "1 / 2", { tone: "danger", bar: 0.5 });
  s.prop("server", "drift", "prod-1 ≠ prod-2 ≠ prod-3", "danger");
  s.step({
    title: "Repeat by hand on every server",
    narrative: "Every server now needs the same careful upgrades, done by hand, in the right order. Soon no two servers are quite the same.",
    insight: "That pain is exactly what VMs, and then containers, were built to remove.",
    code: "manual",
    active: ["dev", "server"],
  });
  return s.steps;
}

export const containerVsVm: PatternDefinition = {
  id: "containerVsVm",
  name: "Containers vs Virtual Machines",
  category: "containers",
  tagline: "Ship the app with its libraries, share the kernel",
  intent: "A VM carries a whole OS per copy; a container shares the host's kernel and carries only its app and libraries.",
  controls: [
    { type: "toggle", key: "more", label: "Start 10 more copies", icon: "userPlus" },
    { type: "toggle", key: "kernel", label: "Kernel bug / isolation", icon: "shield" },
  ],
  defaultConfig: { more: false, kernel: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[12, 50], [62, 22], [62, 78]],
    edges: [[0, 1], [0, 2]],
  },
  snippets: () => import("./snippets/containerVsVm"),
  anti: {
    title: "Install everything directly on the server",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "**Containers** for your own services: fast to start, small, and the same image runs on your laptop, in CI and in production.",
      "Many small services or many copies of one, packed densely on a few servers (usually managed by Kubernetes).",
      "**VMs** when you need a different OS or kernel (Windows next to Linux), or strong isolation between tenants you don't trust.",
    ],
    avoidWhen: [
      "Don't treat a container like a small VM with SSH, cron and five processes inside: one main process per container.",
      "Don't run untrusted code from different customers side by side in plain containers on one kernel; add a VM boundary.",
      "Don't store data inside a container's filesystem; it disappears with the container. Use a volume or a database.",
    ],
    related: [
      { id: "dockerLayers", note: "What's inside the container's image and how it's built and cached." },
      { id: "k8sBasics", note: "Running many containers across many servers, restarted automatically." },
      { id: "hpa", note: "Fast container start-up is what makes adding copies under load practical." },
    ],
  },
  interview: {
    pitch:
      "A **virtual machine** virtualises the hardware: a hypervisor runs several full computers, each with its own guest OS and kernel, so it is heavy (GBs, boots in a minute) but strongly isolated. A **container** virtualises the OS: it is a normal process on the host, fenced off by kernel **namespaces** and limited by **cgroups**, sharing the host's kernel, so it is light (MBs, starts in about a second). Containers package the app with its libraries, which fixes \"works on my machine\". The cost is weaker isolation, since every container trusts the same kernel.",
    followUps: [
      {
        level: "beginner",
        q: "Do containers replace VMs?",
        a: "Usually they run on top of them: a cloud gives you VMs, and Kubernetes packs containers onto those VMs. VMs isolate tenants; containers package and pack apps.",
      },
      {
        level: "beginner",
        q: "How do containers fix \"it works on my machine\"?",
        a: "The app is packed together with its libraries and settings into one image. The same image runs on your laptop, in tests and in production, so there are no surprise differences between them.",
      },
      {
        level: "experienced",
        q: "What are namespaces and cgroups?",
        a: "Linux kernel features. **Namespaces** give a process its own view of PIDs, network, mounts and hostname, so it can't see other apps. **cgroups** limit how much CPU, memory and I/O it can use.",
      },
      {
        level: "experienced",
        q: "Can you run a Windows container on a Linux host?",
        a: "No: a container uses the host's kernel, so a Linux host runs Linux containers. Docker Desktop on a Mac or Windows quietly runs a small Linux VM to make it work.",
      },
      {
        level: "senior",
        q: "Are containers secure enough for multi-tenant workloads?",
        a: "Not on their own. A kernel bug or container escape can reach the host and its neighbours. Clouds use VMs or micro-VMs (Firecracker, gVisor, Kata) around each tenant's containers.",
      },
    ],
    tradeoffs: [
      "Containers: fast start, high density, same image everywhere; but a shared kernel means weaker isolation.",
      "VMs: any OS, strong isolation, mature tooling; but GBs of overhead per copy and minute-long boots.",
      "Micro-VMs (Firecracker) sit in between: VM-level isolation with boot times around 125 ms.",
    ],
    numbers: [
      "VM: 1–2 GB for the guest OS alone, boots in 30 s – 2 min",
      "Container: starts in < 1 s, overhead in MBs (just the process)",
      "Typical density: tens of VMs vs hundreds of containers per server",
    ],
  },
  refactor: [
    {
      title: "Give each app its own VM",
      narrative: "Put each app in its own virtual machine with its own OS and its own Python. They can no longer break each other.",
      insight: "Isolation fixed, but every copy now carries a whole operating system.",
      code: "guest-os",
      cut: ["shop", "reports"],
      add: ["vm"],
      wire: ["dev-vm"],
    },
    {
      title: "Or a container: same walls, no extra OS",
      narrative: "Package each app with its libraries into a container that shares the host's kernel.",
      insight: "Each app still gets its own Python, at a fraction of the memory and start time.",
      code: "kernel",
      add: ["ctr"],
      wire: ["dev-ctr"],
    },
    {
      title: "Retire the hand-built server",
      narrative: "Nothing is installed by hand any more: the image or VM template *is* the environment.",
      insight: "Same artefact on your laptop, in CI and in production.",
      code: "density",
      cut: ["server"],
    },
  ],
};
