import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const OLD = "203.0.113.10";
const NEW = "203.0.113.99";
const EDGE = "198.51.100.7";

function build(config: PatternConfig): SimStep[] {
  const alias = readBool(config, "alias");
  const move = readBool(config, "move");
  const missing = readBool(config, "missing");
  const name = missing ? "ww.shop.com" : "www.shop.com";
  // Who owns the final address: the shop itself, or the CDN its alias points to.
  const ip = alias ? EDGE : OLD;
  const ttl = alias ? 60 : 300;
  const s = new Scene();
  let time = 0;
  let asked = 0;
  const spend = (ms: number, question = false) => {
    time += ms;
    if (question) asked++;
    s.metric("lookup time", `${time} ms`, { tone: time > 20 ? "warning" : "success", bar: Math.min(1, time / 100) });
    s.metric("phone books asked", asked);
  };

  s.infra("browser", 0, 0, { caption: "browser", title: "Maya's laptop", icon: "globe", props: [{ key: "wants", value: name }, { key: "knows", value: "nothing yet" }] });
  s.infra("resolver", 0, 0, { caption: "resolver · the helper", title: "Resolver", icon: "search", props: [{ key: "remembers", value: "nothing yet" }] });
  s.infra("root", 0, 0, { caption: "root servers", title: "The root", icon: "signpost", props: [{ key: "knows", value: "who runs .com" }] });
  s.infra("com", 0, 0, { caption: "servers for .com", title: "Book of .com", icon: "book", props: [{ key: "shop.com", value: "→ ns1.shop.com" }] });
  s.infra("ns", 0, 0, {
    caption: "name server",
    title: "ns1.shop.com",
    icon: "book",
    props: alias ? [{ key: "www", value: "= shop.cdn.net" }] : [{ key: "www", value: OLD }],
  });
  if (alias) s.infra("cdnNs", 0, 0, { caption: "the CDN's name server", title: "ns.cdn.net", icon: "book", props: [{ key: "shop", value: EDGE }] });
  s.group("books", { title: "Who knows what", members: ["root", "com", "ns", ...(alias ? ["cdnNs"] : [])], icon: "book" });
  if (!missing) {
    s.infra("site", 0, 0, alias
      ? { caption: "CDN server near Maya", title: "CDN edge", icon: "cloud", status: "up", props: [{ key: "address", value: EDGE }] }
      : { caption: "web server", title: move ? "Old server" : "The shop", icon: "server", status: "up", props: [{ key: "address", value: OLD }] });
  }
  s.edge("browser-resolver", "browser", "resolver");
  s.edge("resolver-root", "resolver", "root");
  s.edge("resolver-com", "resolver", "com");
  s.edge("resolver-ns", "resolver", "ns");
  if (alias) s.edge("resolver-cdnNs", "resolver", "cdnNs");
  if (!missing) s.edge("browser-site", "browser", "site");

  s.mem(name, "address unknown", "null");
  spend(0);
  s.step({
    title: "Look in your own notes first",
    narrative: `Maya types \`${name}\`${missing ? " (one **w** is missing)" : ""}. Her browser needs a number to call. It checks its own notes and those of the laptop. Both are empty.`,
    insight: "Names are for people, numbers are for computers. **DNS** is the phone book that turns one into the other.",
    code: "cache",
    active: ["browser"],
  });

  spend(5);
  s.step({
    title: "Ask the helper",
    narrative: `The laptop asks its **resolver**: *what is the address of ${name}?* The resolver does all the running around, and Maya's laptop just waits.`,
    insight: "Your internet provider runs one. There are also public ones, such as `1.1.1.1` and `8.8.8.8`.",
    code: "ask",
    active: ["browser", "resolver"],
    packet: { edge: "browser-resolver", label: `${name}?` },
  });

  spend(15, true);
  s.step({
    title: "The root knows who to ask next",
    narrative: "The resolver doesn't know either, so it starts at the top. The **root** says: *I don't know that shop, but the .com servers might. Ask them.*",
    insight: "No single book has every name. Each one only knows **who knows more**. That's how DNS can hold hundreds of millions of names.",
    code: "root",
    active: ["resolver", "root"],
    packet: { edge: "resolver-root", label: `${name}?` },
    traffic: [{ edge: "resolver-root", label: "ask .com", tone: "success", reverse: true, delay: 0.6 }],
  });

  spend(20, true);
  s.step({
    title: "The book of .com points to the shop",
    narrative: "The **.com** servers know every name that ends in .com, but not the details. They answer: *for shop.com, ask* `ns1.shop.com`. That's an **NS record**.",
    insight: "NS means *name server*. When you buy a domain, this is the line that says who may answer for it.",
    code: "tld",
    active: ["resolver", "com"],
    packet: { edge: "resolver-com", label: `${name}?` },
    traffic: [{ edge: "resolver-com", label: "ask ns1.shop.com", tone: "success", reverse: true, delay: 0.6 }],
  });

  spend(25, true);
  if (missing) {
    s.step({
      title: "\"There is no such name\"",
      narrative: "The shop's own name server looks for `ww` and finds nothing. It answers **NXDOMAIN**: *this name doesn't exist*.",
      insight: "This is a real answer, not a failure. The shop's own server has the final word on its names.",
      code: "missing",
      active: ["resolver", "ns"],
      packet: { edge: "resolver-ns", label: "ww.shop.com?" },
      traffic: [{ edge: "resolver-ns", label: "NXDOMAIN", tone: "danger", reverse: true, delay: 0.6 }],
    });
    spend(5);
    s.prop("resolver", "remembers", "ww: no such name", "warning");
    s.prop("browser", "knows", "no such name", "danger");
    s.mem(name, "doesn't exist, for 300 s", "error");
    s.step({
      title: "The browser gives up",
      narrative: "Maya sees **This site can't be reached**. No connection was even tried, because there is no number to call.",
      insight: "If you see this for your own site, look at the name and the records. The web server isn't the problem.",
      code: "missing",
      active: ["browser", "resolver"],
      packet: { edge: "browser-resolver", label: "NXDOMAIN", tone: "danger", reverse: true },
    });
    s.prop("ns", "ww", OLD, "success");
    s.step({
      title: "\"No\" is remembered too",
      narrative: "The shop adds `ww` right away, to catch the typo. Maya looks again and **still** gets *no such name*. The resolver keeps a \"no\" as well, here for 300 seconds.",
      insight: "So create the record **before** you open the new address. Looking too early makes you wait.",
      code: "store",
      active: ["browser", "resolver", "ns"],
      packet: { edge: "browser-resolver", label: "ww.shop.com?" },
      traffic: [{ edge: "browser-resolver", label: "no such name", tone: "danger", reverse: true, delay: 0.6 }],
    });
    return s.steps;
  }

  if (alias) {
    s.mem("www.shop.com", "= shop.cdn.net", "ref");
    s.step({
      title: "The answer is another name",
      narrative: "The shop uses a CDN. So its name server doesn't give a number. It says: `www.shop.com` *is really* `shop.cdn.net`. That's a **CNAME**, an alias.",
      insight: "Like a contact card that says *same number as Tom*. If Tom gets a new number, your card is still right.",
      code: "cname",
      active: ["resolver", "ns"],
      packet: { edge: "resolver-ns", label: "www.shop.com?" },
      traffic: [{ edge: "resolver-ns", label: "= shop.cdn.net", tone: "success", reverse: true, delay: 0.6 }],
    });
    spend(30, true);
    s.mem("shop.cdn.net", `${EDGE} · for 60 s`, "new");
    s.step({
      title: "Look up the second name",
      narrative: `Now the resolver has to find \`shop.cdn.net\`. It asks the **CDN's own name server** and finally gets a number: \`${EDGE}\`.`,
      insight: "The CDN can pick a server close to Maya, and change it at any time. The shop never has to touch its records.",
      code: "address",
      active: ["resolver", "cdnNs"],
      packet: { edge: "resolver-cdnNs", label: "shop.cdn.net?" },
      traffic: [{ edge: "resolver-cdnNs", label: EDGE, tone: "success", reverse: true, delay: 0.6 }],
    });
  } else {
    s.mem(name, `${OLD} · for 300 s`, "new");
    s.step({
      title: "The shop's own server has the answer",
      narrative: `\`ns1.shop.com\` holds the real list. It answers with an **A record**: \`www\` is at \`${OLD}\`. It adds a **TTL** of 300: *you may remember this for 300 seconds*.`,
      insight: "**A** gives a normal address (IPv4). **AAAA** gives a longer, newer one (IPv6). Many sites have both.",
      code: "address",
      active: ["resolver", "ns"],
      packet: { edge: "resolver-ns", label: "www.shop.com?" },
      traffic: [{ edge: "resolver-ns", label: `A ${OLD}`, tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  spend(5);
  s.prop("resolver", "remembers", ip, "success").prop("resolver", "for", `${ttl} s`, "accent");
  s.prop("browser", "knows", ip, "success");
  s.step({
    title: "Pass it on and remember it",
    narrative: `The resolver gives the number to Maya's laptop. **Both write it down**, but only for ${ttl} seconds. That limit is the TTL.`,
    insight: `${asked} books and ${time} ms for the first person. Almost nobody pays that price again, as you'll see.`,
    code: "store",
    active: ["browser", "resolver"],
    packet: { edge: "browser-resolver", label: ip, tone: "success", reverse: true },
  });

  s.step({
    title: "Now make the call",
    narrative: `The browser connects to \`${ip}\`${alias ? ", a CDN server near Maya" : ""}. DNS is done. It only gave out the number. The page itself never goes through DNS.`,
    insight: alias
      ? "The browser still asks for `www.shop.com`, not for `shop.cdn.net`. An alias changes where the call goes, not what's in the address bar."
      : "If DNS is down, your server may be fine and still nobody can find it.",
    code: "connect",
    active: ["browser", "site"],
    packet: { edge: "browser-site", label: "GET /" },
    traffic: [{ edge: "browser-site", label: "200 OK", tone: "success", reverse: true, delay: 0.7 }],
  });

  time = 0;
  asked = 0;
  spend(10);
  s.infra("neighbour", 0, 0, { caption: "same provider", title: "Ravi's phone", icon: "phone", props: [{ key: "knows", value: ip, tone: "success" }] });
  s.edge("neighbour-resolver", "neighbour", "resolver");
  s.step({
    title: "The next person gets it at once",
    narrative: "Ravi uses the same resolver and wants the same shop. The resolver **still remembers** the number, so nobody else is asked. It takes 10 ms.",
    insight: `${alias ? "The CDN's" : "The shop's"} name server gets one question every ${ttl} seconds from this resolver, even if a million people ask.`,
    code: "hit",
    active: ["neighbour", "resolver"],
    packet: { edge: "neighbour-resolver", label: "www.shop.com?" },
    traffic: [{ edge: "neighbour-resolver", label: ip, tone: "success", reverse: true, delay: 0.6 }],
  });

  if (alias) {
    s.prop("ns", "shop.com", EDGE, "accent");
    s.mem("shop.com", "ALIAS: answered as a number", "ref");
    s.step({
      title: "The bare name can't be an alias",
      narrative: "`www.shop.com` may be a CNAME. Plain `shop.com` may not. It already holds other records, like NS, and a CNAME must be the **only** one at its name.",
      insight: "Many DNS providers offer **ALIAS**, also called *CNAME flattening*. They look up the number themselves and hand it out as a normal A record.",
      code: "apex",
      active: ["ns", "cdnNs"],
    });
  }

  if (move) {
    const owner = alias ? "cdnNs" : "ns";
    const next = alias ? "198.51.100.42" : NEW;
    s.prop(owner, alias ? "shop" : "www", next, "accent");
    s.infra("newSite", 0, 0, { caption: alias ? "another CDN server" : "web server", title: alias ? "New edge" : "New server", icon: alias ? "cloud" : "server", status: "up", props: [{ key: "address", value: next }] });
    s.edge("browser-newSite", "browser", "newSite");
    s.mem(alias ? "shop.cdn.net" : "www.shop.com", `now ${next}`, "new");
    s.metric("old number still used", `up to ${ttl} s`, { tone: "warning", bar: 1 });
    s.step({
      title: alias ? "The CDN moves, you do nothing" : "The shop moves to a new server",
      narrative: alias
        ? "The CDN changes the address behind `shop.cdn.net`. The shop's alias still points to the same name, so the shop changes **nothing**."
        : `The owner changes one line on the name server: \`www\` is now \`${NEW}\`. It takes a second.`,
      insight: "Only the name server knows the new number. **Nobody is told.** The resolver and the laptops still have the old one in their notes.",
      code: "change",
      active: [owner, "resolver"],
    });
    s.metric("old number still used", "yes", { tone: "danger", bar: 0.6 });
    s.step({
      title: "Old notes still lead to the old server",
      narrative: `Maya comes back. Her notes still say \`${ip}\`, so she lands on the **old server**. It has to keep running for now.`,
      insight: "People call this *waiting for DNS propagation*. Nothing is being sent around. Old notes just have to **run out**.",
      code: "stale",
      active: ["browser", "site"],
      packet: { edge: "browser-site", label: "GET /", tone: "warning" },
      traffic: [{ edge: "browser-site", label: "200, old one", tone: "warning", reverse: true, delay: 0.6 }],
    });
    time = 0;
    asked = 0;
    spend(alias ? 40 : 35, true);
    s.prop("resolver", "remembers", next, "success").prop("browser", "knows", next, "success");
    s.patchInfra("site", { status: "down" });
    s.metric("old number still used", "no", { tone: "success", bar: 0 });
    s.step({
      title: `After ${ttl} seconds, everyone asks again`,
      narrative: `The time is up, so the notes are thrown away. The resolver asks again, gets \`${next}\`, and Maya reaches the **new server**. Now the old one can be switched off.`,
      insight: "Before a move, lower the TTL to about 60 seconds. Do it at least one **old** TTL ahead, so every long-lived note is gone in time.",
      code: "expire",
      active: ["browser", "resolver", owner, "newSite"],
      packet: { edge: alias ? "resolver-cdnNs" : "resolver-ns", label: next, tone: "success", reverse: true },
      traffic: [
        { edge: "browser-resolver", label: next, tone: "success", reverse: true, delay: 0.5 },
        { edge: "browser-newSite", label: "GET /", delay: 1 },
      ],
    });
  }
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("app", 0, 0, { caption: "phone app", title: "Shop app", icon: "phone", props: [{ key: "number inside", value: OLD, tone: "danger" }] });
  s.infra("browser", 0, 0, { caption: "file on the laptop", title: "Maya's laptop", icon: "globe", props: [{ key: "number inside", value: OLD, tone: "danger" }] });
  s.infra("partner", 0, 0, { caption: "another company", title: "Delivery partner", icon: "truck", props: [{ key: "number inside", value: OLD, tone: "danger" }] });
  s.infra("site", 0, 0, { caption: "web server", title: "The shop", icon: "server", status: "up", props: [{ key: "address", value: OLD }] });
  for (const who of ["app", "browser", "partner"]) s.edge(`${who}-site-x`, who, "site", { variant: "chaos" });
  s.metric("places with the number", "3", { tone: "warning" });
  s.metric("who can reach the shop", "3 of 3", { tone: "success", bar: 1 });
  s.mem("who keeps the list", "everyone, on their own", "error");
  s.step({
    title: "Everyone writes the number down",
    narrative: `There is no phone book. The app has \`${OLD}\` **in its code**. Maya has it in a file on her laptop. A delivery partner has it in a settings page.`,
    insight: "The early internet really worked like this. One text file with all the names was copied to every computer.",
    code: "hardcode",
    active: ["app", "browser", "partner"],
  });
  s.step({
    title: "It works, so nobody worries",
    narrative: "All three call the number and get an answer. It's even a bit faster, because nothing has to be looked up.",
    insight: "A number in the code feels simple. It's a promise that the server will **never** move.",
    code: "works",
    active: ["app", "browser", "partner", "site"],
    packet: { edge: "browser-site-x", label: "GET /" },
    traffic: [
      { edge: "app-site-x", label: "GET /", delay: 0.2 },
      { edge: "partner-site-x", label: "GET /", delay: 0.4 },
    ],
  });
  s.patchInfra("site", { status: "down" });
  s.infra("newSite", 0, 0, { caption: "web server", title: "New server", icon: "server", status: "up", props: [{ key: "address", value: NEW }] });
  s.metric("who can reach the shop", "0 of 3", { tone: "danger", bar: 0 });
  s.mem("new address", NEW, "new");
  s.step({
    title: "The server moves",
    narrative: `The shop gets a new machine at \`${NEW}\` and switches the old one off. All three still call the **old number**, and nobody picks up.`,
    insight: "The new server is fine. It just sits there with no visitors, because nobody knows its number.",
    code: "moved",
    active: ["app", "browser", "partner", "site"],
    packet: { edge: "browser-site-x", label: "hello?", tone: "danger" },
    traffic: [
      { edge: "app-site-x", label: "hello?", tone: "danger", delay: 0.2 },
      { edge: "partner-site-x", label: "hello?", tone: "danger", delay: 0.4 },
    ],
  });
  s.prop("browser", "number inside", NEW, "success");
  s.unedge("browser-site-x").edge("browser-newSite-x", "browser", "newSite", { variant: "chaos" });
  s.metric("who can reach the shop", "1 of 3", { tone: "danger", bar: 0.33 });
  s.step({
    title: "Fix every copy by hand",
    narrative: "Maya edits her file. The app needs a **new release**, and many people update late or never. The partner says: *next week*.",
    insight: "You can't change a number that sits on other people's machines.",
    code: "byhand",
    active: ["browser", "newSite"],
    packet: { edge: "browser-newSite-x", label: "GET /", tone: "success" },
  });
  s.infra("site", 0, 0, { caption: "somebody else's server", title: "A stranger", icon: "server", status: "up", tone: "danger", props: [{ key: "address", value: OLD }, { key: "receives", value: "your users' data", tone: "danger" }] });
  s.mem("old address", "given to a stranger", "error");
  s.step({
    title: "The old number gets a new owner",
    narrative: "Addresses are used again. A month later, **somebody else** has the old one. Old apps still send names and addresses of customers there.",
    insight: "With a name, you change one line in one place, and everyone follows within minutes.",
    code: "stranger",
    active: ["app", "partner", "site"],
    packet: { edge: "app-site-x", label: "customer data", tone: "danger" },
    traffic: [{ edge: "partner-site-x", label: "customer data", tone: "danger", delay: 0.3 }],
  });
  return s.steps;
}

export const dns: PatternDefinition = {
  ...lessonInfo("dns"),
  intent: "Give a server a name that never changes, and keep the number behind it in one place. Whoever asks for the name gets the number, and remembers it for a short time.",
  controls: [
    { type: "toggle", key: "alias", label: "CNAME alias", icon: "link" },
    { type: "toggle", key: "move", label: "New address", icon: "truck" },
    { type: "toggle", key: "missing", label: "Unknown name", icon: "search" },
  ],
  defaultConfig: { alias: false, move: false, missing: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/dns"),
  anti: { title: "The address is written everywhere", build: buildAnti },
  guide: {
    useWhen: [
      "**A or AAAA record**: the name points to a server whose address you know.",
      "**CNAME**: the name points to something another company runs, such as a CDN or a hosted shop. They can change the address, and you do nothing.",
      "**Low TTL** (60 seconds): shortly before a move, or when you must be able to switch quickly.",
    ],
    avoidWhen: [
      "Don't put a CNAME on the bare domain (`shop.com`). Use your provider's ALIAS record, or their CNAME flattening.",
      "Don't use DNS as your only way to switch servers in an emergency. Some notes live longer than the TTL says. A load balancer reacts at once.",
      "Don't leave a CNAME that points to a service you cancelled. Somebody else may claim that name and answer for you.",
    ],
    related: [
      { id: "openWebsite", note: "The whole trip. DNS is its second step." },
      { id: "cdn", note: "The most common reason for a CNAME: the CDN's DNS then picks a server near the user." },
      { id: "ingress", note: "In Kubernetes, the record points to the ingress, and the ingress picks the service by its name." },
      { id: "https", note: "DNS says where to call. The certificate proves that the right one picked up." },
    ],
  },
  interview: {
    pitch:
      "DNS turns a name into an address. My computer checks its own **cache** and then asks a **resolver**. If the resolver doesn't know, it asks the **root**, then the **.com** servers, then the domain's own **name server**, which has the real answer. Each answer has a **TTL**, so everyone may keep it for a while. That makes DNS fast and lets it grow very large. The price is that a change isn't seen everywhere at once.",
    followUps: [
      {
        level: "beginner",
        q: "What's the difference between an A record and a CNAME?",
        a: "An **A record** gives an address: `www` is at `203.0.113.10`. A **CNAME** gives another name: `www` is the same as `shop.cdn.net`. The resolver then has to look up that name too. **AAAA** is like A, but for the longer IPv6 addresses.",
      },
      {
        level: "beginner",
        q: "What is a TTL?",
        a: "*Time to live*: how many seconds others may remember an answer. With 300, a change can take up to 5 minutes to reach everyone. A long TTL means fewer questions. A short one means faster changes.",
      },
      {
        level: "experienced",
        q: "Why can't shop.com itself be a CNAME?",
        a: "A name with a CNAME may have **no other records**. The bare domain always has some: NS and SOA, and often MX for email. So `www` can be an alias, but the bare name can't. Providers solve it with **ALIAS** or **CNAME flattening**: they look up the target themselves and answer with an A record.",
      },
      {
        level: "experienced",
        q: "You changed a record and still see the old site. What do you do?",
        a: "Ask the domain's own name server: `dig @ns1.shop.com www.shop.com`. If it's right there, the change is done and old notes are running out. Compare with a public resolver, and look at the TTL that counts down. Your browser and laptop have notes of their own, so clear those as well.",
      },
      {
        level: "experienced",
        q: "How do you move a site to a new server without downtime?",
        a: "Lower the TTL to 60 seconds and wait until the **old** TTL has passed. Start the new server and test it. Change the record. Keep the old server running, and watch its traffic fall to nearly zero before you stop it. Then raise the TTL again.",
      },
      {
        level: "senior",
        q: "Would you use DNS to switch to another region when one fails?",
        a: "As one part of it. Health checks can make DNS stop giving out the broken region, and a 60 second TTL makes that fairly quick. But some resolvers and apps keep answers for longer, so a few users stay stuck. For a faster switch, use **anycast** or a global load balancer, where the address stays the same.",
      },
      {
        level: "senior",
        q: "Your DNS provider has an outage. What happens, and how do you prepare?",
        a: "Resolvers that still remember your names keep working until the TTL runs out. After that, your site can't be found, although every server is healthy. Longer TTLs buy time for names that rarely change. For very important domains, use **two providers** with the same records, and keep both in sync from one source, such as Terraform.",
      },
    ],
    tradeoffs: [
      "A long TTL gives fast answers and few questions, but a change (or a mistake) stays around for longer.",
      "A CNAME lets another company change the address for you, but it adds a lookup, and you depend on their DNS as well.",
      "Remembered answers make DNS strong and quick, but you can never be sure that everyone sees the same address right now.",
    ],
    numbers: [
      "Remembered answer: 0–10 ms. Full walk: about 20–120 ms",
      "Usual TTL: 300 s for web servers, 60 s before a move, hours for things that rarely change",
      "13 root server names (a to m), run from well over 1,000 places",
    ],
  },
  refactor: [
    {
      title: "Write the number down once",
      narrative: "The shop keeps its address in **one** place: its own name server. Everyone else only knows the name.",
      insight: "Now a move means changing one line.",
      code: "address",
      cut: ["app", "partner", "newSite", "site"],
      add: ["ns", "books"],
    },
    {
      title: "Make it findable",
      narrative: "The .com servers say which name server belongs to shop.com. The root says who looks after .com.",
      insight: "Anyone can start at the top and find any name, without one giant list.",
      code: "root",
      add: ["root", "com"],
    },
    {
      title: "Let a helper do the walking",
      narrative: "Laptops and phones ask one **resolver**. It asks the books, one after the other.",
      insight: "Every app only needs one simple question: *what's the address of this name?*",
      code: "ask",
      add: ["browser", "resolver"],
      wire: ["browser-resolver", "resolver-root", "resolver-com", "resolver-ns"],
    },
    {
      title: "Remember answers for a while",
      narrative: "The resolver keeps each answer until its TTL runs out, and gives it to everyone who asks.",
      insight: "Most lookups now take a few milliseconds.",
      code: "store",
      add: ["neighbour"],
      wire: ["neighbour-resolver"],
    },
    {
      title: "Call the number you were given",
      narrative: "The browser connects to whatever address it got. If the shop moves, the next answer is a new number.",
      insight: "The name stays. The server behind it is free to change.",
      code: "connect",
      add: ["site"],
      wire: ["browser-site"],
    },
  ],
};
