import { Scene, readBool } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

/** Milliseconds each part takes, besides the trips to the server. */
const DNS = 30;
const WORK = 60;
const FILES = 90;
const DRAW = 60;

function build(config: PatternConfig): SimStep[] {
  const again = readBool(config, "again");
  const down = readBool(config, "down");
  const far = readBool(config, "far");
  const trip = far ? 200 : 20;
  const half = trip / 2;
  const firstVisit = DNS + trip * 3 + WORK + FILES + DRAW;
  const s = new Scene();
  let time = 0;
  let trips = 0;
  const spend = (ms: number) => {
    time += ms;
    s.metric("time so far", `${time} ms`, { tone: time > 500 ? "warning" : "success", bar: Math.min(1, time / firstVisit) });
    s.metric("this step", `+${ms} ms`, { tone: ms >= 150 ? "warning" : "accent" });
    s.metric("trips to the shop", trips, { tone: trips > 2 && far ? "warning" : "accent" });
  };

  s.infra("browser", 0, 0, {
    caption: "browser",
    title: "Maya's laptop",
    icon: "globe",
    props: [{ key: "screen", value: "blank" }, { key: "saved", value: again ? "address, CSS, images" : "nothing yet" }],
  });
  s.infra("dns", 0, 0, { caption: "phone book", title: "DNS", icon: "book", props: [{ key: "www.shop.com", value: "203.0.113.10" }] });
  s.infra("lb", 0, 0, { caption: "load balancer", title: "Front door", icon: "split", status: "up", props: [{ key: "address", value: "203.0.113.10" }] });
  s.infra("app", 0, 0, { caption: "server", title: "Shop app", icon: "server", status: "up", props: [{ key: "job", value: "build the page" }] });
  s.infra("db", 0, 0, { caption: "database", title: "Products", icon: "database", props: [{ key: "holds", value: "names, prices" }] });
  s.infra("cdn", 0, 0, { caption: "CDN · 10 ms away", title: "File copies", icon: "cloud", props: [{ key: "holds", value: "CSS, JS, images" }] });
  s.group("shop", { title: "The shop's computers", members: ["lb", "app", "db"], icon: "server" });
  s.edge("browser-dns", "browser", "dns");
  s.edge("browser-lb", "browser", "lb", { label: `${trip} ms there and back` });
  s.edge("lb-app", "lb", "app");
  s.edge("app-db", "app", "db");
  s.edge("browser-cdn", "browser", "cdn");

  if (again) {
    s.mem("www.shop.com", "203.0.113.10 (saved)", "ref").mem("connection", "still open, still locked", "ref").mem("page", "not loaded yet", "null");
    spend(0);
    s.metric("first visit took", `${firstVisit} ms`);
    s.step({
      title: "Come back a minute later",
      narrative: "Maya types `www.shop.com` again. The browser **still knows the number**, the line is **still open**, and the pictures are still on her laptop.",
      insight: "Looking up, connecting and checking the certificate all disappear. The fastest step is the one you skip.",
      code: "cache",
      active: ["browser"],
    });
  } else {
    s.mem("www.shop.com", "address unknown", "null").mem("connection", "none", "null").mem("page", "not loaded yet", "null");
    spend(0);
    s.step({
      title: "Type the address, press Enter",
      narrative: "Maya types `www.shop.com`. The browser turns it into `https://www.shop.com/`: talk **safely** (https), to **this shop** (www.shop.com), about the **front page** (/).",
      insight: "Think of phoning a shop. You know its name. To call, you need its number.",
      code: "enter",
      active: ["browser"],
    });

    spend(DNS);
    s.mem("www.shop.com", "203.0.113.10", "new");
    s.prop("browser", "saved", "the address", "accent");
    s.step({
      title: "Look up the number",
      narrative: "The browser checks its own notes first. Nothing there, so it asks **DNS**, the internet's phone book. The answer is an **IP address**: `203.0.113.10`.",
      insight: "People remember names, computers need numbers. The answer is saved, so the next visit skips this step.",
      code: "dns",
      active: ["browser", "dns"],
      packet: { edge: "browser-dns", label: "www.shop.com?" },
      traffic: [{ edge: "browser-dns", label: "203.0.113.10", tone: "success", reverse: true, delay: 0.6 }],
    });

    trips++;
    spend(trip);
    s.mem("connection", "open, but not private yet", "new");
    s.step({
      title: "Hello? Hello back! Let's talk",
      narrative: "The browser calls that number. Three tiny messages open the line: **hello** (SYN), **hello back** (SYN-ACK), **let's talk** (ACK). This is a **TCP** connection.",
      insight: `Now both sides know the other one hears them. It costs one full trip, ${trip} ms, before any real work starts.`,
      code: "tcp",
      active: ["browser", "lb"],
      packet: { edge: "browser-lb", label: "SYN: hello" },
      traffic: [
        { edge: "browser-lb", label: "SYN-ACK: hello back", reverse: true, delay: 0.5 },
        { edge: "browser-lb", label: "ACK: let's talk", delay: 1 },
      ],
    });

    trips++;
    spend(trip);
    s.mem("connection", "open and locked (HTTPS)", "new");
    s.step({
      title: "Check who it is, then lock the line",
      narrative: "Anyone could pick up the phone. So the shop shows its **certificate**, like an ID card. The browser checks it, and both agree on a secret key. This is **TLS**, the S in HTTPS.",
      insight: "From here on, nobody on the way can read or change what they say.",
      code: "tls",
      active: ["browser", "lb"],
      packet: { edge: "browser-lb", label: "who are you?" },
      traffic: [{ edge: "browser-lb", label: "my certificate", tone: "success", reverse: true, delay: 0.6 }],
    });
  }

  trips++;
  spend(half);
  s.step({
    title: "Ask for the page",
    narrative: "Now the real question: `GET /`. It means *please give me the front page*. The browser adds a few notes, such as its language and any cookies.",
    insight: again
      ? "This part still happens. Prices may have changed, so the browser asks for a fresh page."
      : far
        ? `The line was opened, checked and locked. That took two long trips, and only now can Maya ask for something.`
        : "That's an **HTTP request**: a verb, a path and some headers. All the steps before only made it possible.",
    code: "request",
    active: ["browser", "lb"],
    packet: { edge: "browser-lb", label: "GET /" },
  });

  if (down) {
    s.patchInfra("app", { status: "down" });
    spend(0);
    s.step({
      title: "The app doesn't answer",
      narrative: "The front door passes the request on, but the shop app has **crashed**. Nobody opens.",
      insight: "The lookup, the call and the certificate were all fine. Only the last part is broken.",
      code: "down",
      active: ["lb", "app"],
      packet: { edge: "lb-app", label: "GET /", tone: "danger" },
    });
    spend(half);
    s.prop("browser", "screen", "502 Bad Gateway", "danger");
    s.mem("page", "502: an error page", "error");
    s.step({
      title: "Maya sees an error page",
      narrative: "The front door can't leave her waiting, so it answers itself: **502 Bad Gateway**. That means *I'm here, but the app behind me isn't*.",
      insight: "Numbers starting with **5** mean the shop's side failed. Numbers starting with **4** mean the request was wrong, like 404 for a page that doesn't exist.",
      code: "down",
      active: ["browser", "lb"],
      packet: { edge: "browser-lb", label: "502", tone: "danger", reverse: true },
    });
    s.step({
      title: "The error tells you where it broke",
      narrative: "*Server not found*: the phone book has no number. *Took too long*: nobody picked up. *Not private*: the ID card is wrong. *5xx*: the shop answered, but its own system failed.",
      insight: "Go through the steps in order: name, line, lock, answer. You'll find the broken one quickly.",
      code: "down",
      active: ["browser", "dns", "lb", "app"],
    });
    return s.steps;
  }

  spend(WORK);
  s.patchInfra("app", { status: "busy" });
  s.step({
    title: "The shop builds the page",
    narrative: "The front door, a **load balancer**, picks a free server. The **app** asks the **database** for today's products and prices, and puts them into the page.",
    insight: `This is the part your own code does: ${WORK} ms. ${far ? "Making it faster won't help much here, because the trips take far longer." : "It's the biggest single wait before the first answer, so it's worth making fast."}`,
    code: "server",
    active: ["lb", "app", "db"],
    packet: { edge: "lb-app", label: "GET /" },
    traffic: [
      { edge: "app-db", label: "products?", delay: 0.4 },
      { edge: "app-db", label: "24 products", tone: "success", reverse: true, delay: 1 },
    ],
  });

  spend(half);
  s.patchInfra("app", { status: "up" });
  s.prop("browser", "screen", again ? "blank, HTML is here" : "blank, reading HTML", "accent");
  s.mem("page", "HTML is here (200 OK)", "new");
  s.step({
    title: "The answer comes back: 200 OK",
    narrative: "The app sends the **HTML**. The number in front, **200**, means *all good*. Other answers are 301 (moved), 404 (no such page) and 500 (something broke).",
    insight: again
      ? "One trip instead of three. On a first visit, the browser needs two extra trips just to open and lock the line."
      : `Maya has waited ${time} ms and has seen nothing yet. This wait is called **time to first byte**.`,
    code: "response",
    active: ["browser", "lb", "app"],
    packet: { edge: "lb-app", label: "HTML", tone: "success", reverse: true },
    traffic: [{ edge: "browser-lb", label: "200 OK + HTML", tone: "success", reverse: true, delay: 0.6 }],
  });

  if (again) {
    spend(0);
    s.prop("browser", "screen", "blank, files ready", "accent");
    s.mem("CSS, JS, images", "taken from the laptop", "ref");
    s.step({
      title: "All the files are already here",
      narrative: "The HTML asks for a style sheet, a script and some pictures. All of them are in the **browser's cache**, so nothing has to be fetched.",
      insight: "On the first visit, the files came with a note: *you may keep this for a year*. That note is the `Cache-Control` header.",
      code: "cache",
      active: ["browser"],
    });
  } else {
    spend(FILES);
    s.prop("browser", "saved", "address, CSS, images", "accent");
    s.mem("CSS, JS, images", "fetched from the CDN, saved", "new");
    s.step({
      title: "The HTML is a shopping list",
      narrative: "The browser reads the HTML and finds more things to fetch: **CSS** (the looks), **JavaScript** (the behaviour) and **images**. It asks a **CDN**, which keeps copies close to Maya.",
      insight: far
        ? "The shop is far away, but the copies are near. This step takes just as long as for a neighbour of the shop."
        : "It asks for all of them at once instead of one by one. One page often needs 50 or more files.",
      code: "files",
      active: ["browser", "cdn"],
      packet: { edge: "browser-cdn", label: "CSS, JS, images?" },
      traffic: [
        { edge: "browser-cdn", label: "style.css", tone: "success", reverse: true, delay: 0.4 },
        { edge: "browser-cdn", label: "app.js", tone: "success", reverse: true, delay: 0.7 },
        { edge: "browser-cdn", label: "images", tone: "success", reverse: true, delay: 1 },
      ],
    });
  }

  spend(DRAW);
  s.prop("browser", "screen", "the shop", "success");
  s.mem("page", "on the screen", "new");
  s.step({
    title: "Draw the page",
    narrative: `The browser works out what goes where, paints it, and runs the script so the buttons work. Maya sees the shop after **${time} ms**.`,
    insight: again
      ? `${time} ms instead of ${firstVisit}. Good caching makes the second visit feel instant.`
      : far
        ? `The three trips to the shop took ${trip * 3} of the ${time} ms. **Distance** hurts more than slow code.`
        : "Lookup, call, lock, ask, answer, fetch, draw. If you can tell this story, you can answer the most common interview question about the web.",
    code: "draw",
    active: ["browser"],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("browser", 0, 0, { caption: "browser", title: "Maya's laptop", icon: "globe", props: [{ key: "screen", value: "blank" }, { key: "saved", value: "nothing, ever", tone: "danger" }] });
  s.infra("server", 0, 0, { caption: "one server, far away", title: "Everything box", icon: "server", status: "up", load: 0.2, props: [{ key: "does", value: "page, files, data" }] });
  s.edge("browser-server", "browser", "server", { variant: "chaos", label: "200 ms there and back" });
  s.metric("time so far", "0 ms").metric("connections opened", "0");
  s.mem("kept by the browser", "nothing", "null").mem("page", "not loaded yet", "null");
  s.step({
    title: "One far-away server does it all",
    narrative: "The page, the files and the data all live on **one server**, 200 ms away. The browser is told to save **nothing**.",
    insight: "It works on the developer's own computer, where every trip takes less than 1 ms.",
    code: "one",
    active: ["browser", "server"],
  });
  s.metric("time so far", "660 ms", { tone: "warning", bar: 0.18 }).metric("connections opened", "1");
  s.mem("page", "HTML is here, no pictures", "value");
  s.step({
    title: "Three trips for the HTML",
    narrative: "Say hello, lock the line, ask for the page. That is **three trips**, plus 60 ms of work. Maya still sees a blank page.",
    insight: "3 × 200 + 60 = 660 ms. That's the price for one file.",
    code: "html",
    active: ["browser", "server"],
    packet: { edge: "browser-server", label: "GET /", tone: "warning" },
    traffic: [{ edge: "browser-server", label: "200 + HTML", tone: "warning", reverse: true, delay: 0.7 }],
  });
  s.metric("time so far", "3,660 ms", { tone: "danger", bar: 0.98 }).metric("connections opened", "31", { tone: "danger" });
  s.mem("connection", "closed after every file", "error");
  s.step({
    title: "Hang up and call again, 30 times",
    narrative: "The page needs 30 files. The server **hangs up after each one**, so every file pays for a new hello and a new lock. The browser makes 6 calls at a time.",
    insight: "5 rounds × 3 trips × 200 ms = 3,000 ms. It's like phoning a shop again for each item on your list.",
    code: "reconnect",
    active: ["browser", "server"],
    packet: { edge: "browser-server", label: "hello again", tone: "danger" },
    traffic: [
      { edge: "browser-server", label: "style.css", tone: "warning", reverse: true, delay: 0.3 },
      { edge: "browser-server", label: "hello again", tone: "danger", delay: 0.6 },
      { edge: "browser-server", label: "logo.png", tone: "warning", reverse: true, delay: 0.9 },
    ],
  });
  s.metric("time so far", "3,720 ms", { tone: "danger", bar: 1 });
  s.prop("browser", "screen", "the shop, at last", "warning");
  s.mem("kept by the browser", "still nothing", "error").mem("page", "on the screen, slowly", "value");
  s.step({
    title: "Come back, and wait again",
    narrative: "After **3.7 seconds** the page is there. Maya opens it again a minute later. Nothing was saved, so it takes **3.7 seconds again**.",
    insight: "Many people leave a page that takes longer than about 3 seconds.",
    code: "nocache",
    active: ["browser", "server"],
    packet: { edge: "browser-server", label: "all of it, again", tone: "danger" },
  });
  s.patchInfra("server", { status: "down", load: 1 });
  s.prop("browser", "screen", "can't be reached", "danger");
  s.metric("requests per visitor", "31", { tone: "danger" });
  s.mem("page", "no answer", "error");
  s.step({
    title: "A busy day takes everything down",
    narrative: "1,000 people arrive together. That's **31,000 requests** for one machine. It stops answering, and there is nothing else to ask.",
    insight: "Most of those requests were for files that never change. A copy nearby could have answered them.",
    code: "melt",
    active: ["browser", "server"],
    packet: { edge: "browser-server", label: "no answer", tone: "danger", reverse: true },
  });
  return s.steps;
}

export const openWebsite: PatternDefinition = {
  ...lessonInfo("openWebsite"),
  intent: "Follow one press of the Enter key: find the server, connect, lock the line, ask for the page, fetch the rest, and draw it. Each step is a place where a site can be slow or broken.",
  controls: [
    { type: "toggle", key: "again", label: "Second visit", icon: "reset" },
    { type: "toggle", key: "far", label: "Shop is far away", icon: "globe" },
    { type: "toggle", key: "down", label: "The app is down", icon: "power" },
  ],
  defaultConfig: { again: false, far: false, down: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/openWebsite"),
  anti: { title: "One far server, nothing saved", build: buildAnti },
  guide: {
    useWhen: [
      "**A page is slow.** Go through the steps and measure each one. The browser's Network tab shows exactly these parts.",
      "**A site doesn't open.** Check in order: the name, the connection, the certificate, the answer.",
      "**You design a system.** Every design starts with a user, a name, a front door and a server.",
    ],
    avoidWhen: [
      "Don't make your code faster before you know which step is slow. It's often the distance or the pictures.",
      "Don't let the browser save personal pages in a shared place. Send `Cache-Control: private` or `no-store` for those.",
      "Don't put every file on a different domain. Each new domain needs its own lookup, hello and lock.",
    ],
    related: [
      { id: "dns", note: "Step 2 in detail: who the browser asks, and why an old address can hang around." },
      { id: "https", note: "Step 4 in detail: how the certificate is checked and the line gets locked." },
      { id: "cdn", note: "Where the pictures and scripts come from, and why that is so fast." },
      { id: "loadBalancer", note: "The front door: how one address can lead to many servers." },
    ],
  },
  interview: {
    pitch:
      "The browser first checks its caches. If it doesn't know the address, it asks **DNS** for the IP. Then it opens a **TCP** connection and does a **TLS** handshake, which checks the certificate and agrees on a key. It sends an **HTTP request**. A load balancer passes it to an app server, which asks the database and returns HTML with a status code. The browser reads the HTML, fetches CSS, scripts and images, often from a **CDN**, and draws the page.",
    followUps: [
      {
        level: "beginner",
        q: "What is the difference between an IP address and a domain name?",
        a: "The **IP address** is the number computers use to find each other, such as `203.0.113.10`. The **domain name** is the name people remember. DNS turns the name into the number. The number can change while the name stays the same.",
      },
      {
        level: "beginner",
        q: "What do 200, 301, 404 and 500 mean?",
        a: "**200**: here is your page. **301**: it has moved, look there. **404**: there is no such page. **500**: the server had a problem. The first digit tells you the kind: 2 is fine, 3 is go elsewhere, 4 is your request, 5 is the server.",
      },
      {
        level: "experienced",
        q: "Why is the second visit so much faster?",
        a: "The address is saved, the connection may still be open, and files marked with `Cache-Control: max-age` are already on the computer. For files without a time, the browser can ask *has it changed?* with an `ETag`, and gets a tiny **304 Not Modified**.",
      },
      {
        level: "experienced",
        q: "What do HTTP/2 and HTTP/3 change?",
        a: "**HTTP/2** sends many files over one connection at the same time. **HTTP/3** uses QUIC, which runs on UDP and does the hello and the lock together, so a new connection costs one trip instead of two. If one packet is lost, only its own file has to wait.",
      },
      {
        level: "experienced",
        q: "Why can a script make the page stay white?",
        a: "The browser waits for CSS before it paints. A normal `<script>` also stops it from reading the rest of the HTML. Put `defer` on scripts so they run after the HTML has been read, and keep the CSS for the first screen small.",
      },
      {
        level: "senior",
        q: "Users in another country say the site is slow. Where do you look?",
        a: "First measure the steps for real users in that country, not from your desk. If connecting is slow, it's the **distance**: end connections at a CDN edge near them, and reuse open connections to the origin. If the first byte is slow, look at the app and database. If drawing is slow, look at image sizes and scripts. A server in their region is the last step, because then the data must live there too.",
      },
      {
        level: "senior",
        q: "The site is down. How do you find the broken part?",
        a: "Follow the request. Does the name resolve (`dig`)? Does the connection open? Is the certificate still good (`curl -v` shows both)? Which status comes back? A **502** or **504** means the front door is up but the app isn't answering. Also check whether it fails for everyone, or only for one region or one network.",
      },
    ],
    tradeoffs: [
      "Longer caching makes visits faster, but changes take longer to show. Put a version in the file name and you get both.",
      "A CDN brings files close to users, but it's one more part to pay for, to set up and to clear after a mistake.",
      "Building the page on the server shows text sooner. Building it in the browser saves server work, but the first screen comes later.",
    ],
    numbers: [
      "One trip there and back: about 1 ms in a data centre, 20 ms in a country, 150–300 ms between continents",
      "New HTTPS connection: 2 trips with TCP + TLS 1.3, 1 trip with HTTP/3",
      "Good time to first byte: under about 800 ms for most visits",
    ],
  },
  refactor: [
    {
      title: "Give the shop a name and a front door",
      narrative: "The browser looks the address up once and saves it. Behind that address stands a **load balancer**, not one single machine.",
      insight: "The name and the front door stay. What's behind them can change at any time.",
      code: "dns",
      cut: ["server"],
      add: ["dns", "lb", "shop"],
      wire: ["browser-dns", "browser-lb"],
    },
    {
      title: "Keep the line open",
      narrative: "The browser says hello and locks the line **once**. All its requests then use the same connection.",
      insight: "Two trips are paid once, not 31 times.",
      code: "tls",
    },
    {
      title: "Split the work",
      narrative: "App servers build the page, and a separate database keeps the data. If one app server stops, another one answers.",
      insight: "Now you can add app servers on a busy day.",
      code: "server",
      add: ["app", "db"],
      wire: ["lb-app", "app-db"],
    },
    {
      title: "Move the files closer",
      narrative: "Styles, scripts and images come from a **CDN**, 10 ms away. The shop's own servers no longer send them.",
      insight: "30 of the 31 requests never reach the shop.",
      code: "files",
      add: ["cdn"],
      wire: ["browser-cdn"],
    },
    {
      title: "Let the browser keep things",
      narrative: "Each file says how long it may be kept. On the next visit it's read from Maya's own disk.",
      insight: "The best request is the one nobody has to send.",
      code: "cache",
      add: ["browser"],
    },
  ],
};
