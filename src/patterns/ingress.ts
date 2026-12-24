import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep, Tone } from "./types";

type Traffic = { edge: string; label: string; tone?: Tone; delay?: number; reverse?: boolean };

const DOOR_IP = "203.0.113.10";
const PODS = [
  { id: "web", title: "web-1", svc: "service · web" },
  { id: "api1", title: "api-1", svc: "service · api" },
  { id: "api2", title: "api-2", svc: "service · api" },
  { id: "admin", title: "admin-1", svc: "service · admin" },
] as const;

function services(s: Scene) {
  for (const p of PODS) {
    s.infra(p.id, 0, 0, { caption: "pod", title: p.title, icon: "box", status: "up", props: [{ key: "ready", value: "yes", tone: "success" }] });
  }
  s.group("svc-web", { title: "service · web", members: ["web"], icon: "split" });
  s.group("svc-api", { title: "service · api", members: ["api1", "api2"], icon: "split" });
  s.group("svc-admin", { title: "service · admin", members: ["admin"], icon: "split" });
}

function build(config: PatternConfig): SimStep[] {
  const https = readBool(config, "https", true);
  const noRule = readBool(config, "noRule");
  const noPods = readBool(config, "noPods");
  const s = new Scene();
  const scheme = https ? "https" : "http";
  const inside = ["svc-web", "svc-api", "svc-admin"];

  services(s);
  s.group("cluster", { title: "kubernetes cluster", members: inside, icon: "network" });
  s.metric("public addresses", "0");
  s.metric("services", "3");
  s.step({
    title: "Three services, all indoors",
    narrative: "Think of a big office building. The shop has three rooms: **web** (the pages), **api** (the data) and **admin** (for the staff). Nobody outside can reach them yet.",
    insight: "A normal Service has an address that works only **inside** the cluster.",
    code: "services",
    active: PODS.map((p) => p.id),
  });

  s.infra("rules", 0, 0, {
    caption: "ingress · just rules",
    title: "Door sign",
    icon: "signpost",
    props: [
      { key: "shop.com/", value: "web" },
      { key: "shop.com/api", value: "api" },
      { key: "admin.shop.com", value: "admin" },
    ],
  });
  s.groupMembers("cluster", ["rules", ...inside]);
  s.mem("ingress", "3 rules, nobody reads them", "null");
  s.step({
    title: "Write down who goes where",
    narrative: "You add an **Ingress**. It's only a list: this name and this path go to that Service. On its own it does **nothing**, like a sign in an empty hall.",
    insight: "This surprises many people: an Ingress without a controller is saved, but no request ever gets in.",
    code: "rules",
    active: ["rules"],
  });

  s.infra("ctrl", 0, 0, {
    caption: "ingress controller",
    title: "Receptionist",
    icon: "door",
    status: "up",
    props: [{ key: "knows", value: "3 rules", tone: "success" }],
  });
  s.groupMembers("cluster", ["rules", "ctrl", ...inside]);
  s.edge("rules-ctrl", "rules", "ctrl", { label: "read" });
  for (const p of PODS) s.edge(`ctrl-${p.id}`, "ctrl", p.id);
  s.mem("ingress", "3 rules, in use", "new");
  s.step({
    title: "Hire the receptionist",
    narrative: "The **ingress controller** is a real program, a proxy running in its own pods. It reads the rules, and it watches the Services to know which pods are ready.",
    insight: "Kubernetes doesn't ship one. You pick and install it: Traefik, HAProxy, or the one from your cloud.",
    code: "controller",
    active: ["rules", "ctrl"],
    packet: { edge: "rules-ctrl", label: "3 rules" },
  });

  s.infra("lb", 0, 0, { caption: "cloud load balancer", title: "Front door", icon: "cloud", status: "up", props: [{ key: "address", value: DOOR_IP, tone: "accent" }] });
  s.edge("lb-ctrl", "lb", "ctrl");
  s.infra("dns", 0, 0, {
    caption: "DNS",
    title: "Address book",
    icon: "book",
    props: [
      { key: "shop.com", value: DOOR_IP },
      { key: "*.shop.com", value: DOOR_IP },
    ],
  });
  s.metric("public addresses", "1", { tone: "success" });
  s.step({
    title: "One door to the street",
    narrative: `The controller asks the cloud for **one load balancer** with one public address, ${DOOR_IP}. In DNS, all your names point to that same address.`,
    insight: "You pay for one door, however many rooms are behind it.",
    code: "address",
    active: ["lb", "ctrl", "dns"],
    packet: { edge: "lb-ctrl", label: "all traffic" },
  });

  if (https) {
    s.infra("cert", 0, 0, { caption: "cert-manager", title: "Key maker", icon: "badge", props: [{ key: "from", value: "Let's Encrypt" }] });
    s.edge("cert-ctrl", "cert", "ctrl", { label: "certificate" });
    s.groupMembers("cluster", ["rules", "cert", "ctrl", ...inside]);
    s.prop("ctrl", "https", "on", "success");
    s.mem("certificate", "shop.com + admin.shop.com", "new");
    s.step({
      title: "Put a lock on the door",
      narrative: "**cert-manager** gets a free certificate for your names, saves it as a Secret, and gets a new one before it runs out. The controller shows it to every visitor.",
      insight: "HTTPS is handled **once, at the door**. No service has to deal with certificates.",
      code: "tls",
      active: ["cert", "ctrl"],
      packet: { edge: "cert-ctrl", label: "certificate", tone: "success" },
    });
  }

  s.infra("shopper", 0, 0, { caption: "browser", title: "Shopper", icon: "globe", props: [{ key: "opens", value: `${scheme}://shop.com` }] });
  s.edge("shopper-dns", "shopper", "dns", { label: "where?" });
  s.edge("shopper-lb", "shopper", "lb");
  s.step({
    title: "Where is shop.com?",
    narrative: `A shopper types **shop.com**. The browser asks DNS and gets ${DOOR_IP}, the address of the front door.`,
    insight: "DNS only knows the building. It knows nothing about the rooms inside.",
    code: "dns",
    active: ["shopper", "dns"],
    packet: { edge: "shopper-dns", label: "shop.com?" },
    traffic: [{ edge: "shopper-dns", label: DOOR_IP, tone: "success", reverse: true, delay: 0.7 }],
  });

  let sent = 0;
  const visit = (label: string, pod: string | null, answer: string, tone: Tone): { packet: Traffic; traffic: Traffic[] } => {
    sent++;
    const traffic: Traffic[] = [{ edge: "lb-ctrl", label, delay: 0.3 }];
    if (pod) traffic.push({ edge: `ctrl-${pod}`, label, delay: 0.6 });
    traffic.push({ edge: "shopper-lb", label: answer, tone, reverse: true, delay: 1 });
    return { packet: { edge: "shopper-lb", label }, traffic };
  };

  s.metric("worked", "1 of 1", { tone: "success" });
  s.mem("last request", "shop.com/cart → web", "value");
  s.step({
    title: "The name and the path pick the room",
    narrative: `The request says *shop.com, /cart*. ${https ? "The controller opens the lock, reads" : "The controller reads"} the name and the path, finds the rule, and passes it on to the **web** pod.`,
    insight: https
      ? "The door must unlock the message first. The name and the path are inside it."
      : "Without HTTPS, anyone on the way can read this too, passwords included. Never do this on a real site.",
    code: "host",
    active: ["shopper", "lb", "ctrl", "web"],
    ...visit("shop.com/cart", "web", "200", "success"),
  });

  s.metric("worked", "2 of 2", { tone: "success" });
  s.mem("last request", "shop.com/api/cart → api", "value");
  s.step({
    title: "Two rules fit: the longest wins",
    narrative: "Now the page asks for **shop.com/api/cart**. Both `/` and `/api` fit. The longer path is the better match, so it goes to **api**, to one of its two pods.",
    insight: "Same name, different path, different team's code. The browser sees one website.",
    code: "path",
    active: ["shopper", "lb", "ctrl", "api1"],
    ...visit("shop.com/api/cart", "api1", "200", "success"),
  });

  s.metric("worked", "3 of 3", { tone: "success" });
  s.mem("last request", "admin.shop.com/ → admin", "value");
  s.step({
    title: "Another name, the same door",
    narrative: "A staff member opens **admin.shop.com**. DNS gives the same address, and the same door answers. Only the name in the request is different, so it goes to **admin**.",
    insight: "A new service needs one more rule, not one more load balancer.",
    code: "host",
    active: ["shopper", "lb", "ctrl", "admin"],
    ...visit("admin.shop.com/", "admin", "200", "success"),
  });

  if (noRule) {
    s.metric("worked", `${sent} of ${sent + 1}`, { tone: "warning" });
    s.mem("last request", "shop.com/aip/cart → web → 404", "error");
    s.step({
      title: "A typo in the path: 404 from web",
      narrative: "Someone calls **/aip/cart** instead of /api. The rule `/` fits everything, so the request goes to **web**. Web has no such page and answers **404**.",
      insight: "A 404 can come from the app. Look at its log: if the request is there, the door did its job.",
      code: "host",
      active: ["shopper", "lb", "ctrl", "web"],
      ...visit("shop.com/aip/cart", "web", "404", "danger"),
    });
    s.metric("worked", `${sent - 1} of ${sent + 1}`, { tone: "warning" });
    s.mem("last request", "blog.shop.com → no rule → 404", "error");
    s.step({
      title: "No rule at all: 404 from the door",
      narrative: "Next, **blog.shop.com**. DNS sends it to the door, but no rule has that name. The controller itself answers **404**, and no pod ever sees it.",
      insight: "Two kinds of 404, two places to look. First ask: *who* gave this answer?",
      code: "nomatch",
      active: ["shopper", "lb", "ctrl"],
      ...visit("blog.shop.com/", null, "404", "danger"),
    });
  }

  if (noPods) {
    const good = noRule ? sent - 2 : sent;
    for (const id of ["api1", "api2"]) s.patchInfra(id, { status: "down", tone: "danger" }).prop(id, "ready", "no", "danger");
    const empty = visit("shop.com/api/cart", null, "503", "danger");
    s.metric("worked", `${good} of ${sent}`, { tone: "danger" });
    s.mem("last request", "shop.com/api/cart → nobody → 503", "error");
    s.step({
      title: "The rule fits, but the room is empty: 503",
      narrative: "A bad release makes both api pods fail their readiness check. The rule still says *api*, but there is **nobody to send it to**. The door answers **503**.",
      insight: "404 means *no such place*. **503** means *right place, nobody home*: look at the pods, not at the rules.",
      code: "nopods",
      active: ["shopper", "lb", "ctrl", "api1", "api2"],
      packet: empty.packet,
      traffic: [
        ...empty.traffic,
        ...["api1", "api2"].map((id) => ({ edge: `ctrl-${id}`, label: "not ready", tone: "danger" as const, reverse: true, delay: 0.5 })),
      ],
    });
    for (const id of ["api1", "api2"]) s.patchInfra(id, { status: "up", tone: undefined }).prop(id, "ready", "yes", "success");
    s.metric("worked", `${good + 1} of ${sent + 1}`, { tone: "success" });
    s.mem("last request", "shop.com/api/cart → api", "value");
    s.step({
      title: "The pods are back, and so is the page",
      narrative: "You roll the release back. The pods are ready again, the controller **notices by itself**, and the next request works. Web and admin worked the whole time.",
      insight: "The controller follows the list of ready pods all the time, so you never touch the rules for this.",
      code: "path",
      active: ["shopper", "lb", "ctrl", "api2"],
      ...visit("shop.com/api/cart", "api2", "200", "success"),
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  const doors = [
    { id: "lb", ip: "203.0.113.10", host: "shop.com", pods: ["web"] },
    { id: "lb-api", ip: "203.0.113.24", host: "api.shop.com", pods: ["api1", "api2"] },
    { id: "lb-admin", ip: "203.0.113.31", host: "admin.shop.com", pods: ["admin"] },
  ];
  s.group("cluster", { title: "kubernetes cluster", members: ["svc-web", "svc-api", "svc-admin"], icon: "network" });
  services(s);
  const addDoor = (i: number) => {
    const d = doors[i];
    s.infra(d.id, 0, 0, { caption: "cloud load balancer", title: d.host, icon: "cloud", status: "up", props: [{ key: "address", value: d.ip, tone: "warning" }] });
    s.edge(`shopper-${d.id}-x`, "shopper", d.id, { variant: "chaos" });
    for (const pod of d.pods) s.edge(`${d.id}-${pod}`, d.id, pod, { variant: "chaos" });
  };
  s.infra("shopper", 0, 0, { caption: "browser", title: "Shopper", icon: "globe", props: [{ key: "opens", value: "shop.com" }] });
  addDoor(0);
  s.metric("load balancers", "1").metric("cost per month", "$20");
  s.step({
    title: "Give web its own front door",
    narrative: "You set `type: LoadBalancer` on the web Service. The cloud builds a load balancer with a public address. It works in two minutes.",
    insight: "For one service, this is a fine answer.",
    code: "one",
    active: ["shopper", "lb", "web"],
    packet: { edge: "shopper-lb-x", label: "GET /" },
    traffic: [{ edge: "lb-web", label: "GET /", delay: 0.5 }],
  });

  addDoor(1);
  addDoor(2);
  s.metric("load balancers", "3", { tone: "warning", bar: 0.25 }).metric("cost per month", "$60", { tone: "warning", bar: 0.25 });
  s.step({
    title: "Do the same for the next two",
    narrative: "The api and admin need to be reached too, so each gets its **own** load balancer. That makes three doors, three addresses and three DNS names.",
    insight: "If one costs, for example, $20 a month, three cost $60, even when nobody visits.",
    code: "each",
    active: ["lb", "lb-api", "lb-admin"],
    packet: { edge: "lb-api-api1", label: "GET /cart" },
    traffic: [{ edge: "lb-admin-admin", label: "GET /", delay: 0.3 }],
  });

  s.prop("shopper", "talks to", "2 websites", "warning");
  s.mem("CORS", "api.shop.com is another site", "error");
  s.step({
    title: "The page must call another website",
    narrative: "The page comes from shop.com but its data comes from **api.shop.com**. For the browser those are two sites, so you now need extra permission rules (CORS).",
    insight: "Behind one door, `/api` would simply be part of the same site.",
    code: "cors",
    active: ["shopper", "lb", "lb-api"],
    packet: { edge: "shopper-lb-x", label: "GET /" },
    traffic: [{ edge: "shopper-lb-api-x", label: "may I?", tone: "warning", delay: 0.4 }],
  });

  s.patchInfra("lb-admin", { tone: "danger" }).prop("lb-admin", "certificate", "ran out", "danger");
  s.mem("certificates", "3 to look after", "error");
  s.step({
    title: "One certificate is forgotten",
    narrative: "Every door has its own certificate and its own settings. The one for admin runs out on a Sunday, and the staff see a big **security warning**.",
    insight: "Three copies of the same job means three chances to forget it.",
    code: "certs",
    active: ["shopper", "lb-admin"],
    packet: { edge: "shopper-lb-admin-x", label: "not safe!", tone: "danger", reverse: true },
  });

  s.metric("load balancers", "12", { tone: "danger", bar: 1 }).metric("cost per month", "$240", { tone: "danger", bar: 1 });
  s.mem("next year", "12 services = 12 doors", "error");
  s.step({
    title: "A year later: twelve doors",
    narrative: "The shop grows to **12 services**. That's 12 load balancers, 12 certificates and $240 a month. A new login check has to be added 12 times.",
    insight: "A building with twelve front doors needs twelve receptionists.",
    code: "bill",
    active: ["lb", "lb-api", "lb-admin"],
  });
  return s.steps;
}

export const ingress: PatternDefinition = {
  ...lessonInfo("ingress"),
  intent: "Give the cluster one public address. Rules say which name and path go to which Service, and an ingress controller reads the rules and does the work.",
  controls: [
    { type: "toggle", key: "https", label: "HTTPS at the door", icon: "lock" },
    { type: "toggle", key: "noRule", label: "No rule fits (404)", icon: "signpost" },
    { type: "toggle", key: "noPods", label: "No pod is ready (503)", icon: "power" },
  ],
  defaultConfig: { https: true, noRule: false, noPods: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/ingress"),
  anti: { title: "One cloud load balancer per service", build: buildAnti },
  guide: {
    useWhen: [
      "Several web services in one cluster should share **one address**, one set of certificates and one place for logs and limits.",
      "You want to split one website over several services by **name** (`admin.shop.com`) or **path** (`shop.com/api`).",
      "**New project?** Look at the **Gateway API** first. The Kubernetes project recommends it over Ingress. It does the same job, with more features and clear roles for platform and app teams.",
    ],
    avoidWhen: [
      "Don't start with **ingress-nginx** (`kubernetes/ingress-nginx`). It was the most used controller, but it was retired in March 2026 and gets no more security fixes. If you run it, plan the move.",
      "Not for traffic that isn't HTTP, like a database. Ingress only knows names and paths. Use a `LoadBalancer` Service or a Gateway API `TCPRoute`.",
      "One small service: a single `LoadBalancer` Service, or the address your cloud platform gives you, is simpler.",
    ],
    related: [
      { id: "k8sBasics", note: "The Services and pods that wait behind the door." },
      { id: "apiGateway", note: "The same front-door idea with more duties: login checks, limits, joining answers." },
      { id: "dns", note: "How a name like shop.com turns into the address of the door." },
      { id: "loadBalancer", note: "What the box on the street does, and how it picks a server." },
    ],
  },
  interview: {
    pitch:
      "An **Ingress** gives many services one public address. DNS points all names to one cloud load balancer, which passes everything to an **ingress controller**, a proxy running in the cluster. The Ingress object is only the **rules**: this host and this path go to that Service. The controller reads them, handles HTTPS, and sends each request to a ready pod. For a new project I'd use the **Gateway API**, the newer way to write the same rules.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between an Ingress and an ingress controller?",
        a: "The **Ingress** is a list of rules saved in Kubernetes. The **controller** is the program that reads the list and moves the traffic. Without a controller, the rules do nothing.",
      },
      {
        level: "beginner",
        q: "Service or Ingress: why do I need both?",
        a: "A **Service** gives a group of pods one steady name inside the cluster. An **Ingress** brings outside web traffic in and picks the right Service by name and path.",
      },
      {
        level: "experienced",
        q: "Users get a 404 or a 503. Where do you look?",
        a: "First find out who answered, from the controller's access log. **404 from the door**: no rule fits, so check host, path and `ingressClassName`. **404 from the app**: wrong path, or the app doesn't expect the `/api` part, because Ingress doesn't cut it off. **503**: no ready pods, so check `kubectl get endpointslices` and the readiness probe.",
      },
      {
        level: "experienced",
        q: "How does HTTPS work here?",
        a: "The certificate sits in a **Secret** named in the `tls` part of the Ingress, and the controller uses it. **cert-manager** gets it from a provider such as Let's Encrypt, proves that you own the name, and renews it in time. From the door to the pod it's plain HTTP unless you also encrypt that part.",
      },
      {
        level: "experienced",
        q: "Ingress or Gateway API?",
        a: "The Ingress API still works and won't be removed, but it is **frozen**: no new features. The **Gateway API** splits the job: the platform team owns the `Gateway` (the door), app teams own their `HTTPRoute` (their rules). Splitting traffic by weight and matching on headers are part of the standard, not special annotations.",
      },
      {
        level: "senior",
        q: "You still run ingress-nginx. How do you move off it with no downtime?",
        a: "It's archived, so new security holes stay open. List every Ingress and its `nginx.ingress.kubernetes.io` annotations, since those are the hard part. Install the new controller **next to** the old one with its own address. Convert the rules (`ingress2gateway` helps), and test against the new address. Then move one name at a time in DNS, with a short TTL, and keep the old one until its traffic is zero.",
      },
      {
        level: "senior",
        q: "One door for everything. Isn't that a single point of failure?",
        a: "Yes, so run several controller pods on different nodes and zones, and give them limits and a disruption budget. A bad rule can also hurt everyone, so check changes before they go in. Large companies use separate doors for public and internal traffic, or for each big team.",
      },
    ],
    tradeoffs: [
      "One door is cheaper and simpler to protect, but everyone shares its limits and its bad days.",
      "Ingress is simple and works everywhere. Anything special needs annotations that differ for each controller, which makes switching hard.",
      "A cloud's own controller is less work to run. One you run yourself behaves the same in every cloud.",
    ],
    numbers: [
      "12 services behind one door: 11 load balancers less. At, for example, $20 each, that is $220 a month",
      "Let's Encrypt certificates last 90 days or less, so renewing must be automatic",
    ],
  },
  refactor: [
    {
      title: "Write the rules in one place",
      narrative: "Add an Ingress with three rules, and a controller that reads them. The three pods stay exactly as they are.",
      insight: "The knowledge of who goes where moves out of the cloud settings and into one file.",
      code: "rules",
      add: ["rules", "ctrl", "cluster"],
      wire: ["rules-ctrl", "ctrl-admin", "ctrl-api1", "ctrl-api2", "ctrl-web"],
    },
    {
      title: "Close two doors",
      narrative: "One load balancer stays and sends everything to the controller. The other two are deleted, and DNS points every name to the one that's left.",
      insight: "One address, one bill. The api is now `shop.com/api`, so the CORS rules can go too.",
      code: "address",
      cut: ["lb-api", "lb-admin", "lb-web", "shopper-lb-x"],
      add: ["dns", "lb"],
      wire: ["shopper-dns", "shopper-lb", "lb-ctrl"],
    },
    {
      title: "One lock for all names",
      narrative: "cert-manager gets the certificate for every name and renews it. The controller uses it for all three services.",
      insight: "Nobody has to remember a date any more.",
      code: "tls",
      add: ["cert"],
      wire: ["cert-ctrl"],
    },
  ],
};
