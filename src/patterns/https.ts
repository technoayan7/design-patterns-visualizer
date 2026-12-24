import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const expired = readBool(config, "expired");
  const fake = readBool(config, "fake");
  const s = new Scene();
  const checks = (done: number, failed?: string) =>
    s.metric("checks passed", failed ?? `${done} of 4`, { tone: failed ? "danger" : done === 4 ? "success" : "accent", bar: done / 4 });

  s.infra("browser", 0, 0, { caption: "browser", title: "Maya's laptop", icon: "globe", props: [{ key: "trusts", value: "Root CA (built in)" }, { key: "lock key", value: "none yet" }] });
  s.infra("wifi", 0, 0, { caption: "café wi-fi", title: "Someone listening", icon: "eye", props: [{ key: "sees", value: "nothing yet" }] });
  s.infra("site", 0, 0, { caption: "web server", title: "www.shop.com", icon: "server", status: "up", props: [{ key: "ID card", value: "none yet" }, { key: "private key", value: "never sent" }] });
  s.infra("root", 0, 0, { caption: "top signer", title: "Root CA", icon: "badge", props: [{ key: "signs", value: "other signers" }] });
  s.infra("inter", 0, 0, { caption: "everyday signer", title: "Intermediate CA", icon: "badge", props: [{ key: "signed by", value: "Root CA" }] });
  s.group("chain", { title: "Chain of trust", members: ["root", "inter"], icon: "link" });
  s.edge("browser-wifi", "browser", "wifi");
  s.edge("wifi-site", "wifi", "site");
  s.edge("root-inter", "root", "inter", { label: "signs" });
  s.edge("inter-site", "inter", "site", { label: "signs" });

  s.metric("trips for the lock", "0", { tone: "accent" });
  checks(0);
  s.metric("who can read it", "everyone", { tone: "danger" });
  s.prop("site", "ID card", expired ? "ran out yesterday" : "90 days left", expired ? "danger" : "success");
  s.mem("certificate", expired ? "www.shop.com · too old" : "www.shop.com · 90 days", "ref").mem("shared key", "none yet", "null");
  s.step({
    title: expired ? "Months ago: get an ID card" : "Before anything: get an ID card",
    narrative: "The shop makes two keys. The **private key** never leaves the server. The **public key** goes to a **certificate authority** (CA). The CA checks that the shop owns the name, and signs a **certificate**.",
    insight: "It works like a passport office. The certificate says: *this public key belongs to www.shop.com*, with a stamp nobody can fake.",
    code: "issue",
    active: ["inter", "site"],
    packet: { edge: "inter-site", label: "signed certificate", tone: "success" },
  });

  s.metric("trips for the lock", "½", { tone: "accent" });
  s.prop("wifi", "sees", "half of a key");
  s.step({
    title: "Hello, here is my half of a key",
    narrative: "Maya's browser opens the talk. It sends the locks it knows and **its half** of a new key. All of this passes through the café Wi-Fi, and someone is listening.",
    insight: "This half is safe to show. On its own it's useless, even to someone who writes everything down.",
    code: "hello",
    active: fake ? ["browser", "wifi"] : ["browser", "wifi", "site"],
    packet: { edge: "browser-wifi", label: "hello + my half" },
    traffic: fake ? [] : [{ edge: "wifi-site", label: "hello + my half", delay: 0.6 }],
  });

  if (fake) {
    s.infra("trap", 0, 0, { caption: "attacker's server", title: "Fake shop", icon: "bug", tone: "danger", props: [{ key: "looks like", value: "www.shop.com" }, { key: "ID card", value: "for evil.example", tone: "danger" }] });
    s.edge("wifi-trap", "wifi", "trap", { variant: "chaos" });
    s.prop("wifi", "sees", "a chance to cheat", "danger");
    checks(0, "wrong name");
    s.mem("certificate", "evil.example, signed by a real CA", "error");
    s.step({
      title: "The Wi-Fi sends her to a fake shop",
      narrative: "The café's network is run by a thief. It passes Maya's hello to **its own server**. That one shows a real, signed certificate, but for `evil.example`.",
      insight: "The browser wanted `www.shop.com`. The **name** doesn't fit, so it stops. A real stamp on the wrong passport doesn't help.",
      code: "cert",
      active: ["browser", "wifi", "trap"],
      packet: { edge: "wifi-trap", label: "hello + my half", tone: "danger" },
      traffic: [
        { edge: "wifi-trap", label: "evil.example", tone: "danger", reverse: true, delay: 0.5 },
        { edge: "browser-wifi", label: "evil.example", tone: "danger", reverse: true, delay: 1 },
      ],
    });
    s.prop("trap", "ID card", "home-made", "danger");
    checks(2, "unknown signer");
    s.mem("certificate", "www.shop.com, signed by nobody", "error");
    s.step({
      title: "Next idea: print your own ID card",
      narrative: "The thief makes a certificate with the **right name** and signs it himself. The browser looks for a signer it trusts, up to a root on its own list. There is none.",
      insight: "Anyone can write a name on a card. Only a CA that browsers trust can stamp it, and a CA first checks who owns the name.",
      code: "chain",
      active: ["browser", "wifi", "trap", "root"],
      packet: { edge: "wifi-trap", label: "home-made", tone: "danger", reverse: true },
      traffic: [{ edge: "browser-wifi", label: "home-made", tone: "danger", reverse: true, delay: 0.6 }],
    });
    s.prop("trap", "ID card", "copy of the real one", "danger");
    checks(3, "can't sign");
    s.mem("certificate", "the real one, but copied", "error");
    s.step({
      title: "Last idea: copy the real card",
      narrative: "Certificates are public, so he copies the shop's real one. Now the browser wants a **signature over this very talk**. That needs the shop's **private key**, and he doesn't have it.",
      insight: "This is why the private key must never leave the server. Whoever has it can be the shop.",
      code: "proof",
      active: ["browser", "wifi", "trap"],
      packet: { edge: "wifi-trap", label: "copied card", tone: "danger", reverse: true },
      traffic: [{ edge: "browser-wifi", label: "bad signature", tone: "danger", reverse: true, delay: 0.6 }],
    });
    s.prop("trap", "gets", "nothing", "success");
    s.metric("who can read it", "nothing was sent", { tone: "success" });
    s.mem("password", "never sent", "ref");
    s.step({
      title: "Maya sees a big warning",
      narrative: "**Your connection is not private.** The browser refuses to go on. It hasn't sent the thief any password or cookie.",
      insight: "Never click past this warning on a shop or a bank. It's the one moment where the padlock does its job.",
      code: "fake",
      active: ["browser", "trap"],
    });
    return s.steps;
  }

  s.metric("trips for the lock", "1", { tone: "success" });
  s.metric("who can read it", "only the two ends", { tone: "success" });
  s.prop("browser", "lock key", "blue-7f3a", "success").prop("site", "lock key", "blue-7f3a", "success");
  s.prop("wifi", "sees", "both halves, no key", "success");
  s.mem("shared key", "blue-7f3a, on both sides", "new");
  s.step({
    title: "Two halves make one secret",
    narrative: "The shop sends **its half** back. Each side mixes the other's half with its own secret, and both get **the same key**. The listener saw both halves and still can't make it.",
    insight: "This is **Diffie-Hellman**. The key itself is never sent, so there's nothing to steal. A new one is made for every connection.",
    code: "share",
    active: ["browser", "wifi", "site"],
    packet: { edge: "wifi-site", label: "my half", tone: "success", reverse: true },
    traffic: [{ edge: "browser-wifi", label: "my half", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (expired) {
    checks(1, "too old");
    s.metric("days left", "0", { tone: "danger", bar: 0 });
    s.metric("who can read it", "nothing was sent", { tone: "accent" });
    s.step({
      title: "The ID card ran out yesterday",
      narrative: "In the same reply, the shop shows its certificate. The name fits, but the **end date** was yesterday. The browser stops and shows *Your connection is not private*.",
      insight: "The lock would work fine. But the browser can no longer be sure who is on the other side, so it won't use it.",
      code: "expired",
      active: ["browser", "wifi", "site"],
      packet: { edge: "wifi-site", label: "certificate", tone: "danger", reverse: true },
      traffic: [{ edge: "browser-wifi", label: "too old!", tone: "danger", reverse: true, delay: 0.6 }],
    });
    s.metric("days left", "90", { tone: "success", bar: 1 });
    s.prop("site", "ID card", "90 days left", "success");
    s.mem("certificate", "www.shop.com · 90 days", "new");
    s.prop("browser", "lock key", "none yet").prop("site", "lock key", "none yet").mem("shared key", "none yet", "null");
    checks(0);
    s.step({
      title: "Get a new one, without a human",
      narrative: "A small program on the server asks the CA for a new certificate. The CA says: *put this code on your site*. It finds the code there, so the shop owns the name. A **fresh certificate** arrives in seconds.",
      insight: "This is **ACME**, made popular by Let's Encrypt, and it's free. The outage came from doing it by hand and forgetting the date.",
      code: "renew",
      active: ["inter", "site"],
      packet: { edge: "inter-site", label: "new certificate?", reverse: true },
      traffic: [
        { edge: "inter-site", label: "show this code", delay: 0.4 },
        { edge: "inter-site", label: "new certificate", tone: "success", delay: 1 },
      ],
    });
  }

  checks(2);
  if (expired) {
    s.metric("who can read it", "only the two ends", { tone: "success" });
    s.prop("browser", "lock key", "gold-2b8e", "success").prop("site", "lock key", "gold-2b8e", "success").mem("shared key", "gold-2b8e, a new one", "new");
  }
  s.step({
    title: expired ? "Maya reloads: name and dates fit" : "Look at the ID card: name and dates",
    narrative: `${expired ? "They swap new halves, and then" : "In the same reply"} the shop shows its **certificate**, already locked with the new key. The browser checks two simple things: is it for **www.shop.com**, and is **today** between its two dates?`,
    insight: "A certificate can be for one name, for several, or for all of `*.shop.com`. It must match what's in the address bar.",
    code: "cert",
    active: ["browser", "wifi", "site"],
    packet: { edge: "wifi-site", label: "certificate 🔒", tone: "success", reverse: true },
    traffic: [{ edge: "browser-wifi", label: "certificate 🔒", tone: "success", reverse: true, delay: 0.6 }],
  });

  checks(3);
  s.step({
    title: "Who signed it? And who signed them?",
    narrative: "The card was signed by an **intermediate** CA. That one was signed by a **root** CA. The root is on a list that came with Maya's laptop, so the browser trusts the whole chain.",
    insight: "The root key is so valuable that it's kept offline. The intermediate does the daily signing, and it can be replaced if something goes wrong.",
    code: "chain",
    active: ["browser", "root", "inter", "site"],
    packet: { edge: "inter-site", label: "signed by?", reverse: true },
    traffic: [{ edge: "root-inter", label: "signed by?", reverse: true, delay: 0.6 }],
  });

  checks(4);
  s.step({
    title: "Prove the card is really yours",
    narrative: "A certificate is public, and anyone could copy it. So the shop also **signs this very conversation** with its private key. The browser checks that signature with the public key on the card.",
    insight: "In TLS 1.3 the certificate only proves **who** is talking. It doesn't make the key. The two halves did that.",
    code: "proof",
    active: ["browser", "wifi", "site"],
    packet: { edge: "wifi-site", label: "signature 🔒", tone: "success", reverse: true },
    traffic: [{ edge: "browser-wifi", label: "signature 🔒", tone: "success", reverse: true, delay: 0.6 }],
  });

  s.prop("wifi", "sees", "x9f$k2…q#", "success");
  s.mem("Maya sends", "password=sunshine1", "value").mem("the Wi-Fi sees", "x9f$k2…q#", "ref");
  s.step({
    title: "Now everything is locked",
    narrative: "Maya logs in. Both sides lock and open every message with the **shared key**. The listener in the café gets scrambled letters, and any change he makes is noticed.",
    insight: "Locking with a shared key is very fast. The slow public-key maths is needed only once, at the start.",
    code: "data",
    active: ["browser", "wifi", "site"],
    packet: { edge: "browser-wifi", label: "x9f$k2…q#", tone: "success" },
    traffic: [
      { edge: "wifi-site", label: "x9f$k2…q#", tone: "success", delay: 0.4 },
      { edge: "wifi-site", label: "m4!t8…z@", tone: "success", reverse: true, delay: 0.7 },
      { edge: "browser-wifi", label: "m4!t8…z@", tone: "success", reverse: true, delay: 1 },
    ],
  });

  if (!expired) {
    s.metric("days left", "30, so renew now", { tone: "warning", bar: 0.33 });
    s.prop("site", "ID card", "renewed: 90 days", "success");
    s.mem("certificate", "a new one, 90 days", "new");
    s.step({
      title: "Renew before it runs out",
      narrative: "Two months later, a small program on the server asks for a new certificate. The CA checks again that the shop owns the name and signs a **fresh one**. No human is needed.",
      insight: "This is **ACME**, made popular by Let's Encrypt. Certificates live shorter and shorter, so doing this by hand no longer works.",
      code: "renew",
      active: ["inter", "site"],
      packet: { edge: "inter-site", label: "new certificate?", reverse: true },
      traffic: [{ edge: "inter-site", label: "new certificate", tone: "success", delay: 0.7 }],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("browser", 0, 0, { caption: "browser", title: "Maya's laptop", icon: "globe", props: [{ key: "uses", value: "http://, no lock", tone: "danger" }] });
  s.infra("wifi", 0, 0, { caption: "café wi-fi", title: "Someone listening", icon: "eye", props: [{ key: "sees", value: "nothing yet" }] });
  s.infra("site", 0, 0, { caption: "web server", title: "www.shop.com", icon: "server", status: "up", props: [{ key: "ID card", value: "none", tone: "danger" }] });
  s.edge("browser-wifi-x", "browser", "wifi", { variant: "chaos" });
  s.edge("wifi-site-x", "wifi", "site", { variant: "chaos" });
  s.metric("who can read it", "everyone on the way", { tone: "danger" });
  s.mem("connection", "open text, no lock", "error");
  s.step({
    title: "Like a postcard, not a letter",
    narrative: "Maya opens `http://www.shop.com` in a café. The page travels as **plain text** through the Wi-Fi, the provider and every machine on the way.",
    insight: "Everyone who carries a postcard can read it. With http it's the same.",
    code: "plain",
    active: ["browser", "wifi", "site"],
    packet: { edge: "browser-wifi-x", label: "GET /", tone: "danger" },
    traffic: [{ edge: "wifi-site-x", label: "GET /", tone: "danger", delay: 0.6 }],
  });
  s.prop("wifi", "sees", "maya / sunshine1", "danger");
  s.mem("password", "sunshine1, read on the way", "error");
  s.step({
    title: "Someone reads the password",
    narrative: "Maya logs in. The person at the next table watches the Wi-Fi traffic and reads her name and **password**, letter by letter.",
    insight: "Maya can't notice. Reading leaves no trace.",
    code: "read",
    active: ["browser", "wifi", "site"],
    packet: { edge: "browser-wifi-x", label: "sunshine1", tone: "danger" },
    traffic: [{ edge: "wifi-site-x", label: "sunshine1", tone: "danger", delay: 0.6 }],
  });
  s.prop("wifi", "changes", "the bank details", "danger");
  s.mem("invoice", "account number was changed", "error");
  s.step({
    title: "Someone changes the page",
    narrative: "The shop sends *pay to account 1111*. On the way it becomes *pay to account 9999*. Maya's browser shows the **changed page** as if it came from the shop.",
    insight: "Without a lock there's also no seal. Nobody can tell that a message was opened and rewritten.",
    code: "change",
    active: ["browser", "wifi", "site"],
    packet: { edge: "wifi-site-x", label: "pay to 1111", reverse: true },
    traffic: [{ edge: "browser-wifi-x", label: "pay to 9999", tone: "danger", reverse: true, delay: 0.7 }],
  });
  s.metric("who can read it", "the thief, as Maya", { tone: "danger" });
  s.metric("money lost", "$240", { tone: "danger", bar: 1 });
  s.step({
    title: "The thief shops as Maya",
    narrative: "That evening the thief logs in with her password and orders things for **$240**. To the shop, everything looks normal.",
    insight: "HTTPS would have stopped all of it: he couldn't read, he couldn't change, and he couldn't pretend to be the shop.",
    code: "pain",
    active: ["wifi", "site"],
    packet: { edge: "wifi-site-x", label: "login as maya", tone: "danger" },
    traffic: [{ edge: "wifi-site-x", label: "welcome, Maya", tone: "danger", reverse: true, delay: 0.7 }],
  });
  return s.steps;
}

export const https: PatternDefinition = {
  ...lessonInfo("https"),
  intent: "Before a browser sends anything private, it checks the site's ID card and agrees on a secret key with it. After that, nobody on the way can read or change what they say.",
  controls: [
    { type: "toggle", key: "expired", label: "Certificate ran out", icon: "timer" },
    { type: "toggle", key: "fake", label: "Fake shop", icon: "bug" },
  ],
  defaultConfig: { expired: false, fake: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/https"),
  anti: { title: "Plain HTTP on café Wi-Fi", build: buildAnti },
  guide: {
    useWhen: [
      "**Every website**, also a small one without a login. Without it, others can still change your pages, and browsers mark the site *Not secure*.",
      "**Every API**, including calls between your own services when they cross a network you don't fully control.",
      "**Automatic renewal** from day one: certbot, Caddy, your cloud's certificate service, or cert-manager in Kubernetes.",
    ],
    avoidWhen: [
      "Don't switch off certificate checks in code (`verify=False`). It keeps the lock, but you no longer know who is on the other side.",
      "Don't think a padlock means *honest*. A thief can get a real certificate for `shop-sale.example`. It only proves the name.",
      "Don't use old versions. Allow TLS 1.2 and 1.3, and turn off everything before that.",
    ],
    related: [
      { id: "openWebsite", note: "The whole trip. This is the step where the line gets locked." },
      { id: "dns", note: "DNS finds the address. The certificate proves that the right server answers there." },
      { id: "authTokens", note: "HTTPS shows the browser who the **site** is. A login shows the site who the **user** is." },
      { id: "vault", note: "Where to keep private keys, so they don't end up in code or on laptops." },
    ],
  },
  interview: {
    pitch:
      "HTTPS is HTTP inside **TLS**. It gives three things: nobody can **read** the traffic, nobody can **change** it, and I know **who** I'm talking to. In TLS 1.3 the browser and the server swap halves of a key in one trip and work out the same secret. The server sends a **certificate** and signs the talk with its private key. The browser checks the name, the dates, and the chain of signatures up to a root it trusts. Then all data is locked with the fast shared key.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between a public and a private key?",
        a: "They are a pair. The **private key** stays secret on the server and makes signatures. The **public key** is given to everyone and can only **check** them. So anyone can see that a message came from the shop, but nobody else can sign like the shop.",
      },
      {
        level: "beginner",
        q: "What is inside a certificate?",
        a: "The site's **names**, its **public key**, a start and an end **date**, who **signed** it, and the signature. It contains no secret, so anyone may see it.",
      },
      {
        level: "experienced",
        q: "Why use two kinds of encryption?",
        a: "Public-key maths solves a hard problem: two strangers agree on a secret while others listen. But it's slow. A **shared key** (such as AES) is very fast, but both sides need it first. So TLS uses the slow kind once, to get a shared key, and the fast kind for all the data.",
      },
      {
        level: "experienced",
        q: "It works in my browser, but curl or a Java client says \"unable to verify\". Why?",
        a: "The server probably sends only its own certificate and **forgets the intermediate**. Browsers can often find the missing one by themselves, other clients can't. Install the full chain (`fullchain.pem`). Check it with `openssl s_client -connect host:443 -servername host`.",
      },
      {
        level: "experienced",
        q: "What changed from TLS 1.2 to 1.3?",
        a: "The lock is ready after **one trip** instead of two. The server's private key is never used to send the secret, so a key stolen later can't open old recordings. This is called **forward secrecy**. The certificate itself is now sent locked, and old, weak ciphers are gone.",
      },
      {
        level: "senior",
        q: "A private key has leaked. What do you do?",
        a: "Make a **new key pair** and get a new certificate for it, roll it out everywhere, then ask the CA to **revoke** the old one. Many clients don't check for revoked certificates well, which is one reason why certificates now live so short. Old recordings stay safe thanks to forward secrecy. Then find out how the key got out.",
      },
      {
        level: "senior",
        q: "How do you run certificates for hundreds of services?",
        a: "Automate all of it. Renew when a third of the time is left, spread the renewals out, and **reload** the servers afterwards, because many outages come from a new file that nobody loaded. Watch the end date **from outside**, by connecting like a user. Inside the system, use your own CA with certificates that live for hours or days.",
      },
    ],
    tradeoffs: [
      "Short-lived certificates limit the damage of a leaked key, but they only work if renewing is fully automatic.",
      "Ending TLS at the load balancer is simple and lets it read the requests, but the traffic behind it is open unless you lock it again.",
      "TLS 1.3 can send data with the very first message when you return. That saves a trip, but such a message can be sent again by an attacker, so use it only for reads.",
    ],
    numbers: [
      "TLS 1.3: 1 trip for the lock. TLS 1.2: 2 trips",
      "Longest allowed life of a public certificate: 200 days since March 2026, 100 days from March 2027, 47 days from March 2029",
      "Let's Encrypt: 90 days, going down to 45 days by 2028",
    ],
  },
  refactor: [
    {
      title: "Get an ID card",
      narrative: "The shop makes a key pair and gets a certificate for `www.shop.com`. An intermediate CA signs it, and a root CA stands behind that one.",
      insight: "Now the shop can prove its name to a stranger.",
      code: "issue",
      add: ["site", "root", "inter", "chain"],
      wire: ["root-inter", "inter-site"],
    },
    {
      title: "Agree on a secret key",
      narrative: "Browser and shop swap two halves and work out the same key. The listener sees both halves and learns nothing.",
      insight: "The postcard becomes a locked box.",
      code: "share",
      cut: ["browser-wifi-x", "wifi-site-x"],
      add: ["browser", "wifi"],
      wire: ["browser-wifi", "wifi-site"],
    },
    {
      title: "Check who is on the other side",
      narrative: "The browser checks the name, the dates, the chain, and a signature made just now with the private key.",
      insight: "A lock without this check could lock you in with the thief.",
      code: "chain",
    },
    {
      title: "Renew by itself",
      narrative: "A small program gets a new certificate well before the old one runs out.",
      insight: "The most common HTTPS outage is a date that nobody was watching.",
      code: "renew",
    },
  ],
};
