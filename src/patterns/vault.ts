import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const leak = readBool(config, "leak");
  const sealed = readBool(config, "sealed");
  const expire = readBool(config, "expire");
  const s = new Scene();
  let lines = 0;
  const log = (key: string, value: string) => {
    lines++;
    if (s.has("audit")) s.prop("audit", key, value).metric("lines in the log", lines);
  };

  s.infra("app", 0, 0, { caption: "container", title: "shop-api", icon: "box", status: "up", props: [{ key: "needs", value: "the database" }] });
  s.infra("secret", 0, 0, { caption: "kubernetes secret", title: "shop-db", icon: "key", props: [{ key: "password", value: "c2hvcC1mYWtl…" }] });
  s.infra("db", 0, 0, { caption: "database", title: "Postgres", icon: "database", status: "up", props: [{ key: "users", value: "shop" }] });
  s.group("pod", { title: "pod · shop-api", members: ["app"], icon: "container" });
  s.edge("app-secret", "app", "secret", { label: "read" });
  s.edge("app-db", "app", "db", { label: "log in" });
  s.metric("password ends", "never", { tone: "danger" });
  s.mem("password", "shop-fake-pw", "value");
  s.step({
    title: "First try: a Kubernetes Secret",
    narrative: "The shop needs a password for its database. You keep it out of the code and put it in a **Secret**. Kubernetes hands it to the pod when it starts.",
    insight: "This is already much better than a password in Git. For many small teams it's a fair start.",
    code: "secret",
    active: ["app", "secret", "db"],
    packet: { edge: "app-secret", label: "password", reverse: true },
    traffic: [{ edge: "app-db", label: "shop + password", delay: 0.7 }],
  });

  s.prop("secret", "is really", "shop-fake-pw", "danger");
  s.mem("c2hvcC1mYWtlLXB3", "= shop-fake-pw", "error");
  s.step({
    title: "It looks locked, but it isn't",
    narrative: "The strange letters are **base64**: the same text, written in another way. One command turns it back. Everyone who may read Secrets, or start a pod here, can get it.",
    insight: "So limit who may read Secrets (RBAC), and turn on **encryption at rest**. Even then, the password never ends, and you can't see which copy was used.",
    code: "base64",
    active: ["secret"],
    packet: { edge: "app-secret", label: "turn it back", tone: "warning" },
    traffic: [{ edge: "app-secret", label: "shop-fake-pw", tone: "danger", reverse: true, delay: 0.6 }],
  });

  s.patchInfra("secret", { ghost: true });
  s.prop("secret", "password", "taken out").prop("secret", "is really", "the old way");
  s.unedge("app-secret");
  s.infra("agent", 0, 0, { caption: "helper container", title: "Vault Agent", icon: "bot", status: "up", props: [{ key: "badge", value: "shop-api", tone: "accent" }] });
  s.groupMembers("pod", ["app", "agent"]);
  s.infra("vault", 0, 0, { caption: "HashiCorp Vault", title: "The front desk", icon: "lock", status: "up", props: [{ key: "safe", value: "open" }] });
  s.edge("agent-vault", "agent", "vault", { label: "ask" });
  s.free("c2hvcC1mYWtlLXB3").mem("password", "none yet", "null");
  s.metric("password ends", "—");
  s.step({
    title: "Go to the front desk and show your badge",
    narrative: "**Vault** works like a hotel desk with a safe behind it. A small helper in the pod goes there and shows the pod's badge: its **service account token**, which Kubernetes gave it.",
    insight: "The pod needs no password to get its first password. Who it *is* counts, not what it knows.",
    code: "login",
    active: ["agent", "vault"],
    packet: { edge: "agent-vault", label: "I'm shop-api" },
  });

  s.remove("secret");
  s.infra("k8s", 0, 0, { caption: "Kubernetes API", title: "Who is who", icon: "badge", props: [{ key: "knows", value: "every badge" }] });
  s.edge("vault-k8s", "vault", "k8s", { label: "is it real?" });
  log("0 min", "logged in");
  s.prop("vault", "shop-api may", "use shop-db", "success");
  s.step({
    title: "Is this badge real?",
    narrative: "Vault asks **Kubernetes**: *did you make this badge, and for whom?* The answer is yes, for shop-api. Vault then looks at its own rules, to see what shop-api may have.",
    insight: "Two questions again: *who are you?* and *what may you do?* Another pod with a real badge still gets nothing it isn't allowed.",
    code: "check",
    active: ["agent", "vault", "k8s"],
    packet: { edge: "vault-k8s", label: "real badge?" },
    traffic: [
      { edge: "vault-k8s", label: "yes: shop-api", tone: "success", reverse: true, delay: 0.5 },
      { edge: "agent-vault", label: "you may ask", tone: "success", reverse: true, delay: 1 },
    ],
  });

  s.edge("vault-db", "vault", "db", { label: "make a user" });
  s.prop("db", "users", "vault, v-…-x7Q", "success").prop("agent", "holds", "v-…-x7Q", "success");
  log("1 min", "got v-…-x7Q");
  s.metric("password ends", "in 60 min", { tone: "success", bar: 1 });
  s.mem("password", "v-…-x7Q · for this pod only", "new").mem("lease", "60 min left", "new");
  s.step({
    title: "A key card made just for you",
    narrative: "Vault doesn't hand out an old password. It **creates a new user** in Postgres, only for this pod, that works for 60 minutes. Like a hotel key card that ends at check-out.",
    insight: "The time it's good for is called a **lease**. Vault remembers every lease, so it can end it.",
    code: "lease",
    active: ["agent", "vault", "db"],
    packet: { edge: "vault-db", label: "new user, 60 min" },
    traffic: [{ edge: "agent-vault", label: "v-…-x7Q", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.edge("agent-app", "agent", "app", { label: "a file" });
  s.prop("app", "reads", "/vault/secrets/db", "success");
  s.step({
    title: "The app just reads a file",
    narrative: "The helper writes the name and password into a small file in the pod's **memory**. The app reads it and logs in to Postgres. It doesn't even know that Vault exists.",
    insight: "The password is in no image, no Git and no settings file. When the pod goes, the file goes.",
    code: "use",
    active: ["agent", "app", "db"],
    packet: { edge: "agent-app", label: "name + password" },
    traffic: [
      { edge: "app-db", label: "v-…-x7Q", delay: 0.5 },
      { edge: "app-db", label: "welcome", tone: "success", reverse: true, delay: 1 },
    ],
  });

  log("40 min", "renewed");
  s.mem("lease", "60 min left (renewed once)", "new");
  s.step({
    title: "Still here? Then one more hour",
    narrative: "After 40 of the 60 minutes the helper asks for more time, and the lease is **renewed**. After one day at most, no more renewing: it gets a completely new user and password.",
    insight: "Your app must be ready for that: read the file again and open new connections. This is the part that teams forget.",
    code: "renew",
    active: ["agent", "vault"],
    packet: { edge: "agent-vault", label: "one more hour?" },
    traffic: [{ edge: "agent-vault", label: "60 min", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.infra("audit", 0, 0, {
    caption: "audit log",
    title: "The guest book",
    icon: "book",
    props: [
      { key: "0 min", value: "logged in" },
      { key: "1 min", value: "got v-…-x7Q" },
      { key: "40 min", value: "renewed" },
    ],
  });
  s.edge("vault-audit", "vault", "audit", { label: "write down" });
  s.metric("lines in the log", lines);
  s.step({
    title: "Everything is in the guest book",
    narrative: "Vault has written down each request: who asked, for what, and when. The passwords themselves are scrambled in this log.",
    insight: "If something goes wrong, you can answer the question *who had this password?* in a minute.",
    code: "audit",
    active: ["vault", "audit"],
    packet: { edge: "vault-audit", label: "who, what, when" },
  });

  let user = "x7Q";
  if (leak) {
    s.infra("thief", 0, 0, { caption: "attacker", title: "Stranger", icon: "bug", tone: "danger", props: [{ key: "has", value: "v-…-x7Q", tone: "danger" }] });
    s.edge("thief-db", "thief", "db", { variant: "chaos" });
    s.mem("password", "v-…-x7Q · in the wrong hands", "error");
    s.step({
      title: "The password leaks",
      narrative: "The app prints its settings into a public error page, and a **stranger** copies the name and password. For the moment, they work for the stranger too.",
      insight: "Leaks happen in good teams as well. What counts is how long the stolen password is worth something.",
      code: "use",
      active: ["thief", "db"],
      packet: { edge: "thief-db", label: "v-…-x7Q", tone: "danger" },
      traffic: [{ edge: "thief-db", label: "welcome", tone: "danger", reverse: true, delay: 0.7 }],
    });

    user = "k2M";
    s.prop("db", "users", "vault, v-…-k2M", "success").prop("agent", "holds", "v-…-k2M", "success");
    s.prop("thief", "has", "nothing useful", "success");
    log("50 min", "revoked x7Q");
    log("51 min", "got v-…-k2M");
    s.mem("password", "v-…-k2M · for this pod only", "new").mem("lease", "60 min left", "new");
    s.step({
      title: "Cancel this one card",
      narrative: "Only one pod had this user, so you **revoke** its lease, and Vault deletes the user from Postgres at once. You restart the pod, and it gets a new one.",
      insight: "No other service notices, because nobody else had this password. The reaction takes minutes, not days.",
      code: "revoke",
      active: ["vault", "db", "thief", "agent", "audit"],
      packet: { edge: "vault-db", label: "delete x7Q", tone: "warning" },
      traffic: [
        { edge: "thief-db", label: "no such user", tone: "success", reverse: true, delay: 0.5 },
        { edge: "agent-vault", label: "v-…-k2M", tone: "success", reverse: true, delay: 0.8 },
        { edge: "vault-audit", label: "revoked", delay: 0.6 },
      ],
    });
    s.remove("thief");
  }

  if (sealed) {
    s.patchInfra("vault", { status: "down", tone: "danger" }).prop("vault", "safe", "sealed", "danger");
    s.metric("password ends", "in 20 min", { tone: "warning", bar: 0.33 });
    s.mem("lease", "20 min left, no renewing now", "error");
    s.step({
      title: "Vault restarts: the safe is shut",
      narrative: "After a restart Vault is **sealed**. It has its data but can't read it, because the key isn't stored next to it. Nobody gets anything, and nothing is renewed.",
      insight: "The shop still works: its database user is good for **20 more minutes**. That's your time to act, and the reason to run several Vault servers.",
      code: "sealed",
      active: ["agent", "vault", "app", "db"],
      packet: { edge: "agent-vault", label: "one more hour?" },
      traffic: [
        { edge: "agent-vault", label: "503 sealed", tone: "danger", reverse: true, delay: 0.6 },
        { edge: "app-db", label: "still works", tone: "success", delay: 0.4 },
      ],
    });

    s.patchInfra("vault", { status: "up", tone: undefined }).prop("vault", "safe", "open", "success").prop("vault", "keys used", "3 of 5");
    log("later", "renewed");
    s.metric("password ends", "in 60 min", { tone: "success", bar: 1 });
    s.mem("lease", "60 min left", "new");
    s.step({
      title: "Three of five people open it",
      narrative: "The key was split into **5 parts**, held by 5 people. Any **3** of them together unseal Vault. It opens, and the helper gets its extra hour.",
      insight: "No single person can open the safe alone. Most teams use **auto-unseal** instead, where a cloud key service does this step at 3 am.",
      code: "unseal",
      active: ["vault", "agent", "audit"],
      packet: { edge: "agent-vault", label: "one more hour?" },
      traffic: [
        { edge: "agent-vault", label: "60 min", tone: "success", reverse: true, delay: 0.6 },
        { edge: "vault-audit", label: "renewed", delay: 0.8 },
      ],
    });
  }

  if (expire) {
    for (const id of ["app", "agent"]) s.patchInfra(id, { status: "down" });
    s.prop("agent", "holds", "gone").prop("app", "reads", "gone");
    s.prop("db", "users", "vault");
    s.metric("password ends", "just now", { tone: "success", bar: 0 });
    s.mem("password", "deleted from Postgres", "null").mem("lease", "ended", "null");
    s.step({
      title: "The guest has left, the card stops working",
      narrative: `The pod is removed, and nobody asks for more time. When the hour is over, Vault **deletes v-…-${user}** from Postgres by itself.`,
      insight: "Nothing old is left lying around. Forgotten passwords are the ones that hurt you years later.",
      code: "expire",
      active: ["vault", "db", "agent", "app"],
      packet: { edge: "vault-db", label: `delete ${user}`, tone: "success" },
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("repo", 0, 0, { caption: "git", title: "shop code", icon: "branch", props: [{ key: "config.yaml", value: "shop-fake-pw", tone: "danger" }] });
  s.infra("app", 0, 0, { caption: "service", title: "shop-api", icon: "box", status: "up", props: [{ key: "password", value: "in the image", tone: "warning" }] });
  s.infra("db", 0, 0, { caption: "database", title: "Postgres", icon: "database", status: "up", props: [{ key: "users", value: "shop" }] });
  s.edge("repo-app", "repo", "app", { label: "build", variant: "chaos" });
  s.edge("app-db-x", "app", "db", { variant: "chaos" });
  s.metric("copies of the password", "2");
  s.metric("age", "1 day");
  s.step({
    title: "Just put it in the config file",
    narrative: "It's late, and the shop must go live. The password goes into `config.yaml`, is saved in **Git**, and is built into the image.",
    insight: "\"I'll clean it up tomorrow.\" Git never forgets, even if you delete the line later.",
    code: "git",
    active: ["repo", "app", "db"],
    packet: { edge: "repo-app", label: "shop-fake-pw", tone: "danger" },
    traffic: [{ edge: "app-db-x", label: "shop-fake-pw", delay: 0.6 }],
  });

  s.infra("others", 0, 0, { caption: "services", title: "11 more", icon: "boxes", status: "up", props: [{ key: "password", value: "the same one", tone: "danger" }] });
  s.edge("repo-others", "repo", "others", { label: "copy", variant: "chaos" });
  s.edge("others-db", "others", "db", { variant: "chaos" });
  s.metric("copies of the password", "30+", { tone: "warning", bar: 0.6 });
  s.step({
    title: "Everyone uses the same one",
    narrative: "Eleven more services need the database, so they copy the line. All **12** now log in as the same user, *shop*.",
    insight: "For the database they all look the same. It can't tell who did what.",
    code: "same",
    active: ["repo", "others", "db"],
    packet: { edge: "repo-others", label: "shop-fake-pw", tone: "danger" },
    traffic: [{ edge: "others-db", label: "I'm shop", delay: 0.6 }],
  });

  s.metric("age", "3 years", { tone: "danger", bar: 1 }).metric("copies of the password", "nobody knows", { tone: "danger", bar: 1 });
  s.mem("laptops with the code", "40, some sold", "error");
  s.step({
    title: "Three years later: the same password",
    narrative: "People have come and gone, each with the code on a laptop. Nobody dares to change the password, because nobody knows **what would break**.",
    insight: "A password that never ends gets more dangerous every day.",
    code: "years",
    active: ["repo"],
  });

  s.infra("thief", 0, 0, { caption: "attacker", title: "Stranger", icon: "bug", tone: "danger", props: [{ key: "has", value: "an old laptop", tone: "danger" }] });
  s.edge("thief-db", "thief", "db", { variant: "chaos" });
  s.prop("db", "log says", "shop, shop, shop", "danger");
  s.mem("who was it?", "everyone is \"shop\"", "error");
  s.step({
    title: "A stranger logs in",
    narrative: "An old laptop is sold with the code still on it. The stranger reads the password and copies all customers. The log says only: *shop logged in*.",
    insight: "You find out weeks later, and you can't say who it was or what else they saw.",
    code: "leak",
    active: ["thief", "db"],
    packet: { edge: "thief-db", label: "I'm shop", tone: "danger" },
    traffic: [{ edge: "thief-db", label: "all customers", tone: "danger", reverse: true, delay: 0.7 }],
  });

  s.patchInfra("others", { status: "down", tone: "danger" }).prop("others", "password", "8 have the old one", "danger");
  s.metric("services down", "8 of 12", { tone: "danger", bar: 0.67 });
  s.step({
    title: "Change it everywhere, right now",
    narrative: "You must change the password in 12 services **at the same moment**. Four are quick. The other **8 stay down** until someone finds, builds and ships them.",
    insight: "The attack hurt once. The repair takes the shop down as well.",
    code: "change",
    active: ["others", "app", "db"],
    packet: { edge: "others-db", label: "old password", tone: "danger" },
    traffic: [{ edge: "others-db", label: "refused", tone: "danger", reverse: true, delay: 0.6 }],
  });
  return s.steps;
}

export const vault: PatternDefinition = {
  ...lessonInfo("vault"),
  intent: "Don't store passwords in code. A safe checks who is asking, makes a short-lived password just for them, can cancel it at any time, and writes everything down.",
  controls: [
    { type: "toggle", key: "leak", label: "The password leaks", icon: "bug" },
    { type: "toggle", key: "sealed", label: "Vault is sealed", icon: "lock" },
    { type: "toggle", key: "expire", label: "The time runs out", icon: "timer" },
  ],
  defaultConfig: { leak: false, sealed: false, expire: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/vault"),
  anti: { title: "One password in Git, for years", build: buildAnti },
  guide: {
    useWhen: [
      "Many services and teams need many secrets, in several clusters or clouds, with **one place** for the rules and the log.",
      "You want passwords that are **made on demand and end by themselves**, for databases, cloud accounts or certificates.",
      "Rules or auditors ask you to show who used which secret, and when.",
    ],
    avoidWhen: [
      "You're in one cloud with a few secrets: **AWS Secrets Manager**, Google Secret Manager or Azure Key Vault is much less work. The **External Secrets Operator** copies them into Kubernetes.",
      "You have nobody to run it. If Vault is down, soon everything is. Take a hosted one instead.",
      "Don't use Vault as a reason to skip the basics: no secrets in Git, few people with access, encryption at rest turned on.",
    ],
    related: [
      { id: "https", note: "Certificates are secrets with an end date too. Vault can hand those out as well." },
      { id: "k8sBasics", note: "The pods and service accounts that show their badge here." },
      { id: "authTokens", note: "The same idea for people: check once, then give proof that ends soon." },
    ],
  },
  interview: {
    pitch:
      "Secrets don't belong in Git or in images. A Kubernetes **Secret** is a start, but it's only base64, so it needs encryption at rest and strict access rules. **Vault** goes further. The pod proves who it is with its **service account**, and Vault creates a **database user just for that pod**, with a lease of, say, one hour. It can renew it, cancel it at once, and logs every access. The cost: Vault is now a system that must always be up.",
    followUps: [
      {
        level: "beginner",
        q: "Is a Kubernetes Secret safe? It looks encrypted.",
        a: "It's **base64**, which anyone can turn back without a key. By default it's saved unencrypted in the cluster's database. Turn on encryption at rest (many managed clusters offer it or do it for you), and let very few people and pods read Secrets.",
      },
      {
        level: "beginner",
        q: "What's the difference between a fixed and a dynamic secret?",
        a: "**Fixed** (the KV engine): you put a value in, and Vault keeps it safe with its older versions. An API key from another company is like that. **Dynamic**: Vault *makes* the secret when you ask, and deletes it later. Database users are the usual example.",
      },
      {
        level: "experienced",
        q: "How does the pod prove who it is? Isn't that one more password?",
        a: "No. Kubernetes gives each pod a signed **service account token** that ends by itself. The pod sends it to Vault, and Vault asks Kubernetes if it's real. A Vault **role** then says: this service account in this namespace gets these policies.",
      },
      {
        level: "experienced",
        q: "How does the secret get into the pod?",
        a: "Four common ways. The **Agent** runs next to the app and writes a file. The **CSI provider** puts it in the pod as a volume. The **Vault Secrets Operator** and the **External Secrets Operator** copy it into a normal Kubernetes Secret, which is the simplest for apps, but then the secret is in the cluster again.",
      },
      {
        level: "experienced",
        q: "What does \"sealed\" mean?",
        a: "Vault's data is encrypted, and after a start it doesn't have the key. By default the key is split into 5 parts, and 3 are needed. While sealed, it answers nothing. With **auto-unseal**, a cloud key service such as AWS KMS does this step.",
      },
      {
        level: "senior",
        q: "Vault is down for an hour. What happens to 200 services?",
        a: "Running pods work until their leases end, so **longer leases buy time** and shorter ones are safer. New pods can't start, and that hurts most during a scale-up. So run 3 or 5 servers in different zones, use auto-unseal, watch for sealed servers, and practise restoring a backup. Also spread out the renewals, or all pods come back at the same second.",
      },
      {
        level: "senior",
        q: "How do you move 50 services with old passwords to this?",
        a: "First look for passwords in Git and **change** the ones you find, since deleting the line isn't enough. Move the values as they are into the safe, so there's one place. Then switch service by service to dynamic users, starting with one that isn't critical. Test that each app survives a new password while it runs. Check in CI that no new secrets get into Git.",
      },
    ],
    tradeoffs: [
      "Short leases limit the damage of a leak, but each app must cope with a password that changes while it runs.",
      "One safe for everything gives you control and a log, and it becomes the one thing that must never be down.",
      "Vault works in every cloud but needs people to run it. A cloud's own secret manager is simpler, and ties you to that cloud.",
      "HashiCorp changed Vault's licence in 2023. **OpenBao** is the open-source fork, with nearly the same commands.",
    ],
    numbers: [
      "Unseal key: 5 parts, any 3 open it (the default)",
      "A typical database lease: 1 hour, at most 24 hours. The Agent renews after about two thirds of it",
    ],
  },
  refactor: [
    {
      title: "Take the password out of the code",
      narrative: "The password leaves Git and the image. A small helper in the pod asks Vault for one instead.",
      insight: "Then change the old password too, because Git still remembers it.",
      code: "login",
      cut: ["repo", "thief"],
      add: ["app", "agent", "vault"],
      wire: ["agent-vault", "agent-app"],
    },
    {
      title: "Check the badge",
      narrative: "Vault asks Kubernetes if the pod is who it says it is, and then follows its own rules.",
      insight: "Only shop-api gets the shop's database. Each service has its own rule.",
      code: "check",
      add: ["k8s", "pod"],
      wire: ["vault-k8s"],
    },
    {
      title: "A new user for every pod",
      narrative: "Vault creates a user in Postgres for one hour. The shared user *shop* can be deleted, and the other 11 services move over one by one.",
      insight: "A leak now concerns one pod for a short time, not twelve services for years.",
      code: "lease",
      cut: ["others", "app-db-x"],
      add: ["db"],
      wire: ["vault-db", "app-db"],
    },
    {
      title: "Write everything down",
      narrative: "Each request to Vault goes into the audit log: who, what and when.",
      insight: "Next time, \"who had this password?\" has an answer.",
      code: "audit",
      add: ["audit"],
      wire: ["vault-audit"],
    },
  ],
};
