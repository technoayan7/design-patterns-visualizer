import { Scene, readBool } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

function build(config: PatternConfig): SimStep[] {
  const declines = readBool(config, "declines");
  const race = readBool(config, "race");
  const quiet = readBool(config, "quiet");
  // Ravi is nearest unless Ravi's phone went quiet; the ride goes to Meena when Ravi can't take it.
  const first = quiet ? "Meena" : "Ravi";
  const s = new Scene();

  s.infra("rider", 0, 0, { caption: "rider", title: "Asha", icon: "phone", props: [{ key: "ride", value: "—" }] });
  s.infra("match", 0, 0, { caption: "app servers", title: "Matching", icon: "workflow", status: "up", props: [{ key: "nearby", value: "—" }], load: 0.1 });
  s.infra("trips", 0, 0, {
    caption: "database · source of truth",
    title: "Trips",
    icon: "database",
    status: "up",
    props: [{ key: "trip 901", value: "—" }],
    load: 0.05,
  });
  s.infra("ravi", 0, 0, {
    caption: "driver",
    title: "Ravi",
    icon: "truck",
    status: "up",
    props: [
      { key: "distance", value: "0.4 km" },
      { key: "state", value: "free" },
    ],
  });
  s.infra("meena", 0, 0, {
    caption: "driver",
    title: "Meena",
    icon: "truck",
    status: "up",
    props: [
      { key: "distance", value: "0.9 km" },
      { key: "state", value: "free" },
    ],
  });
  s.group("drivers", { title: "Drivers nearby", members: ["ravi", "meena"], icon: "users" });
  s.infra("loc", 0, 0, { caption: "app servers", title: "Location service", icon: "radio", status: "up", load: 0.5 });
  s.infra("geo", 0, 0, {
    caption: "redis · in memory",
    title: "Driver map",
    icon: "zap",
    status: "up",
    props: [
      { key: "ravi", value: "—" },
      { key: "meena", value: "—" },
      { key: "locks", value: "none" },
    ],
    load: 0.3,
  });
  s.edge("rider-match", "rider", "match", { label: "request ride" });
  s.edge("match-trips", "match", "trips", { label: "save trip" });
  s.edge("match-ravi", "match", "ravi", { label: "offer" });
  s.edge("match-meena", "match", "meena", { label: "offer" });
  s.edge("ravi-loc", "ravi", "loc", { label: "GPS" });
  s.edge("meena-loc", "meena", "loc", { label: "GPS" });
  s.edge("loc-geo", "loc", "geo", { label: "newest spot" });
  s.edge("match-geo", "match", "geo", { label: "who is near?" });

  s.metric("location updates", "50,000 / s", { tone: "warning", bar: 0.5 }).metric("ride requests", "100 / s", { tone: "success", bar: 0.02 }).metric("time to match", "—");
  s.prop("geo", "ravi", "cell A7", "accent").prop("geo", "meena", "cell A7", "accent");
  s.mem("ravi", "cell A7 · 0 s ago", "new").mem("meena", "cell A7 · 0 s ago", "new");
  s.step({
    title: "Drivers report where they are",
    narrative: "Every free driver's phone sends its position **every 4 seconds**. With 200,000 drivers, that's **50,000 updates a second**.",
    insight: "Only the newest position matters, so it's kept in memory and overwritten. The trips database never sees it.",
    code: "update",
    active: ["ravi", "meena", "loc", "geo"],
    packet: { edge: "ravi-loc", label: "I'm here" },
    traffic: [
      { edge: "meena-loc", label: "I'm here", delay: 0.2 },
      { edge: "loc-geo", label: "ravi", tone: "success", delay: 0.6 },
      { edge: "loc-geo", label: "meena", tone: "success", delay: 0.8 },
    ],
  });

  s.mem("map", "cut into small squares (cells)", "ref");
  s.step({
    title: "The map is cut into squares",
    narrative: "The map is split into small **cells**, and each driver is filed under the cell they're in. Ravi and Meena are both in cell **A7**.",
    insight: "To find who is near, look in one cell and its neighbours instead of measuring the distance to every driver.",
    code: "cell",
    active: ["geo"],
  });

  if (quiet) {
    s.patchInfra("ravi", { status: "down" });
    s.prop("ravi", "state", "no signal", "danger").prop("geo", "ravi", "expired", "warning");
    s.mem("ravi", "last seen 30 s ago: removed", "null");
    s.step({
      title: "Ravi's phone goes quiet",
      narrative: "Ravi drives into a car park and the updates stop. After **30 seconds** without news, Ravi is taken off the map.",
      insight: "A position that nobody refreshes expires by itself, so riders are never matched with a driver who has vanished.",
      code: "stale",
      active: ["ravi", "geo"],
    });
  }

  s.prop("rider", "ride", "looking…", "warning");
  s.step({
    title: race ? "Two riders ask at the same moment" : "Asha asks for a ride",
    narrative: race
      ? "Asha and another rider, Ben, stand on the same street and press **Request** at the same moment."
      : "Asha presses **Request**. The app sends the pickup point to the matching service.",
    insight: race ? "Both will find the same nearest driver. Only one of them can have that driver." : "Requests are rare compared to location updates, so the two are handled by separate services.",
    code: "request",
    active: ["rider", "match"],
    packet: { edge: "rider-match", label: "pickup: cell A7" },
    traffic: race ? [{ edge: "rider-match", label: "Ben: cell A7", delay: 0.15 }] : undefined,
  });

  s.prop("match", "nearby", quiet ? "Meena" : "Ravi, Meena", "accent");
  s.mem("nearby, closest first", quiet ? "Meena 0.9 km" : "Ravi 0.4 km, Meena 0.9 km", "new");
  s.step({
    title: "Who is near?",
    narrative: quiet
      ? "The service looks in cell A7 and the cells around it. Only **Meena** (0.9 km) is there."
      : "The service looks in cell A7 and the cells around it, and finds **Ravi** (0.4 km) and **Meena** (0.9 km).",
    insight: "It checks a handful of drivers instead of all 200,000, so it takes about a millisecond.",
    code: "nearby",
    active: ["match", "geo"],
    packet: { edge: "match-geo", label: "near A7?" },
    traffic: [{ edge: "match-geo", label: quiet ? "Meena" : "Ravi, Meena", tone: "success", reverse: true, delay: 0.6 }],
  });

  const edgeOf = (name: string) => `match-${name.toLowerCase()}`;
  const lock = (name: string, extra = "") => {
    s.prop("geo", "locks", `${name.toLowerCase()} → Asha${extra}`, "warning");
    s.mem(`lock:${name.toLowerCase()}`, "Asha · 15 s", "new");
  };

  lock(first);
  s.step({
    title: race ? `Only one rider can hold ${first}` : `Reserve ${first} first`,
    narrative: race
      ? `Both requests try to lock ${first}. Redis lets **exactly one** through: Asha gets the lock, and Ben's request has to look for someone else.`
      : `Before asking, the service puts a **15-second lock** on ${first}, so nobody else can be offered the same driver.`,
    insight: race
      ? "Checking *is this driver free?* and then taking them leaves a gap. *Take if free*, in one step, doesn't."
      : "The lock ends by itself after 15 seconds, so a crashed server can't block a driver forever.",
    code: "lock",
    active: ["match", "geo"],
    packet: { edge: "match-geo", label: `lock ${first}: Asha ✓`, tone: "success" },
    traffic: race ? [{ edge: "match-geo", label: `lock ${first}: Ben ✗`, tone: "danger", delay: 0.3 }] : undefined,
  });

  s.prop(first.toLowerCase(), "state", "offered", "warning");
  s.step({
    title: `Offer the ride to ${first}`,
    narrative: `${first}'s phone rings: *pickup ${quiet ? "0.9" : "0.4"} km away*. There are 15 seconds to answer.`,
    insight: "The offer goes over an open connection to the driver's phone, just like a chat message.",
    code: "offer",
    active: ["match", first.toLowerCase()],
    packet: { edge: edgeOf(first), label: "ride for you?" },
  });

  let driver = first;
  if (declines) {
    s.prop(first.toLowerCase(), "state", "free");
    s.prop("geo", "locks", "none");
    s.mem(`lock:${first.toLowerCase()}`, "released", "null");
    s.step({
      title: `${first} says no`,
      narrative: quiet
        ? "Meena declines, and nobody else is near. The service releases the lock and searches a **wider circle** of cells."
        : `${first} declines (or doesn't answer in time). The service releases the lock and moves to the next driver on the list.`,
      insight: "Declining is normal, so trying the next driver is part of the main path, not an error.",
      code: "next",
      active: ["match", first.toLowerCase()],
      packet: { edge: edgeOf(first), label: "no thanks", tone: "danger", reverse: true },
    });
    driver = "Meena";
    lock("Meena");
    s.prop("meena", "state", "offered", "warning");
    s.step({
      title: quiet ? "Ask again a minute later" : "Offer it to Meena",
      narrative: quiet
        ? "Still nobody else, so Meena gets a second offer. This time Meena is ready."
        : "Meena is next, 0.9 km away. The same two steps again: lock, then offer.",
      insight: "Asking one driver at a time avoids ten phones ringing for one ride.",
      code: "offer",
      active: ["match", "meena", "geo"],
      packet: { edge: "match-meena", label: "ride for you?" },
    });
  }

  const id = driver.toLowerCase();
  s.prop(id, "state", "on trip", "success").prop("trips", "trip 901", `Asha + ${driver}`, "success").prop("geo", "locks", "none");
  s.mem("trip 901", `Asha + ${driver} · accepted`, "new").free("lock:ravi").free("lock:meena");
  s.step({
    title: `${driver} accepts: save the trip`,
    narrative: `${driver} taps **Accept**. Now, and only now, a row is written to the database: **trip 901**, Asha with ${driver}.`,
    insight: "Trips involve money, so they go in a real database with transactions. There are few of them, so it copes easily.",
    code: "accept",
    active: ["match", id, "trips"],
    packet: { edge: edgeOf(driver), label: "accept", tone: "success", reverse: true },
    traffic: [{ edge: "match-trips", label: "INSERT trip 901", tone: "success", delay: 0.6 }],
  });

  s.prop("rider", "ride", `${driver}, ${driver === "Ravi" ? "2" : "4"} min`, "success");
  s.metric("time to match", declines ? "20 s" : "5 s", { tone: declines ? "warning" : "success", bar: declines ? 0.6 : 0.15 });
  s.step({
    title: "Asha watches the car arrive",
    narrative: `Asha sees *${driver} is ${driver === "Ravi" ? "2" : "4"} minutes away*. ${driver}'s position updates keep coming, and now they're also passed on to Asha.`,
    insight: "Most of the waiting is a person deciding whether to accept. The computers need only milliseconds.",
    code: "track",
    active: ["rider", "match", id],
    packet: { edge: "rider-match", label: `${driver} is coming`, tone: "success", reverse: true },
    traffic: [{ edge: `${id}-loc`, label: "I'm here", delay: 0.4 }],
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.infra("rider", 0, 0, { caption: "rider", title: "Asha", icon: "phone", props: [{ key: "ride", value: "—" }] });
  s.infra("match", 0, 0, { caption: "one app server", title: "Ride service", icon: "server", status: "up", load: 0.2 });
  s.infra("trips", 0, 0, {
    caption: "drivers + trips",
    title: "Database",
    icon: "database",
    status: "up",
    props: [
      { key: "writes", value: "0" },
      { key: "rows per search", value: "0" },
    ],
    load: 0.2,
  });
  s.infra("ravi", 0, 0, { caption: "driver", title: "Ravi", icon: "truck", status: "up", props: [{ key: "state", value: "free" }] });
  s.infra("meena", 0, 0, { caption: "driver", title: "Meena", icon: "truck", status: "up", props: [{ key: "state", value: "free" }] });
  s.edge("rider-match", "rider", "match", { label: "request ride" });
  s.edge("match-trips", "match", "trips", { label: "SQL for everything", variant: "chaos" });
  s.edge("ravi-gps", "match", "ravi", { label: "GPS + offers", variant: "chaos" });
  s.edge("meena-gps", "match", "meena", { label: "GPS + offers", variant: "chaos" });
  s.metric("time to match", "—").metric("db load", "medium", { tone: "warning", bar: 0.4 });

  s.prop("trips", "writes", "50,000 / s", "danger").patchInfra("trips", { load: 0.7 });
  s.metric("db load", "high", { tone: "warning", bar: 0.7 });
  s.step({
    title: "Every position is a database write",
    narrative: "Each driver sends a position every 4 seconds, and each one runs `UPDATE drivers SET lat, lng`. That's **50,000 writes a second**.",
    insight: "The database carefully stores positions on disk that are useless 4 seconds later.",
    code: "write",
    active: ["ravi", "meena", "match", "trips"],
    packet: { edge: "ravi-gps", label: "GPS", reverse: true },
    traffic: [
      { edge: "meena-gps", label: "GPS", reverse: true, delay: 0.2 },
      { edge: "match-trips", label: "UPDATE", tone: "warning", delay: 0.5 },
      { edge: "match-trips", label: "UPDATE", tone: "warning", delay: 0.7 },
    ],
  });

  s.prop("trips", "rows per search", "200,000", "danger").patchInfra("trips", { status: "busy", load: 0.9 });
  s.prop("rider", "ride", "looking…", "warning");
  s.metric("time to match", "3 s to search", { tone: "danger", bar: 0.6 }).metric("db load", "very high", { tone: "danger", bar: 0.9 });
  s.step({
    title: "Measure the distance to everyone",
    narrative: "Asha asks for a ride. The database works out the distance to **all 200,000 drivers** and sorts them, just to find the nearest one.",
    insight: "A driver 500 km away is measured just as carefully as one around the corner.",
    code: "scan",
    active: ["rider", "match", "trips"],
    packet: { edge: "rider-match", label: "request ride" },
    traffic: [{ edge: "match-trips", label: "ORDER BY distance", tone: "danger", delay: 0.5 }],
  });

  s.prop("ravi", "state", "Asha? Ben?", "warning");
  s.step({
    title: "Two riders get the same driver",
    narrative: "Asha and Ben ask at the same moment. Both searches see **Ravi: free**, so both riders are given Ravi.",
    insight: "Between *is Ravi free?* and *take Ravi* there's a small gap, and with many riders someone always lands in it.",
    code: "race",
    active: ["rider", "match", "ravi"],
    packet: { edge: "ravi-gps", label: "ride: Asha" },
    traffic: [{ edge: "ravi-gps", label: "ride: Ben", tone: "danger", delay: 0.25 }],
  });

  s.prop("ravi", "state", "double booked", "danger").prop("rider", "ride", "cancelled ✗", "danger");
  s.patchInfra("trips", { status: "down", load: 1 });
  s.metric("time to match", "errors", { tone: "danger", bar: 1 }).metric("db load", "overloaded", { tone: "danger", bar: 1 });
  s.mem("database", "GPS writes block ride requests", "error");
  s.step({
    title: "Rush hour stops everything",
    narrative: "More drivers mean more writes, and more riders mean more full searches. The database gives up, and nobody can book a ride.",
    insight: "Throwaway positions and valuable trips share one database, so the first takes down the second.",
    code: "overload",
    active: ["rider", "match", "trips"],
    packet: { edge: "match-trips", label: "timeout", tone: "danger", reverse: true },
    traffic: [{ edge: "rider-match", label: "no ride, sorry", tone: "danger", reverse: true, delay: 0.5 }],
  });
  return s.steps;
}

export const rideSharing: PatternDefinition = {
  id: "rideSharing",
  name: "Design a Ride-Sharing App",
  category: "caseStudies",
  tagline: "Uber: live locations, nearest driver, no double booking",
  intent: "Find a free driver nearby in seconds, while hundreds of thousands of cars keep moving.",
  controls: [
    { type: "toggle", key: "declines", label: "First driver declines", icon: "userMinus" },
    { type: "toggle", key: "race", label: "Two riders, one driver", icon: "users" },
    { type: "toggle", key: "quiet", label: "Ravi loses signal", icon: "unplug" },
  ],
  defaultConfig: { declines: false, race: false, quiet: false },
  build,
  layout: "auto",
  preview: {
    nodes: [[7, 45], [29, 45], [52, 12], [52, 48], [52, 80], [75, 62], [94, 40]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [3, 5], [4, 5], [5, 6]],
  },
  snippets: () => import("./snippets/rideSharing"),
  anti: {
    title: "One database for everything",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "The interviewer asks for **Uber, food delivery or *find nearby***.",
      "Things move all the time and only their **newest position** matters.",
      "Many people compete for one thing (a driver, a seat, a room) and only one can win.",
    ],
    avoidWhen: [
      "The places don't move (restaurants, shops): a normal database with a geo index is enough.",
      "There are a few hundred drivers in one city: comparing the distance to all of them takes no time.",
      "You need the full route history: keep that too, but stream it to cheap storage instead of the live map.",
    ],
    related: [
      { id: "sharding", note: "The live map is split by city or region, so one busy city can't slow down the others." },
      { id: "chatSystem", note: "Offers and live positions reach phones over the same kind of open connection." },
      { id: "saga", note: "A trip has several steps (book, drive, pay), each with its own undo." },
      { id: "state", note: "A trip is a state machine: requested → accepted → on the way → finished." },
    ],
  },
  interview: {
    pitch:
      "There are two very different loads. **Positions**: 50,000 updates a second that are worthless after a few seconds, so I keep them in memory, filed by **map cell**. **Trips**: few, but valuable, so they go in a transactional database. To match, I look up drivers in the rider's cell and its neighbours, sort them by distance, **lock** the best one for 15 seconds and send the offer. If they decline, I try the next.",
    followUps: [
      {
        level: "beginner",
        q: "Why not save every driver position in the database?",
        a: "200,000 drivers send a position every 4 seconds. That's 50,000 writes a second, and each one is useless a few seconds later. Memory is much faster, and nothing important is lost if it's wiped.",
      },
      {
        level: "experienced",
        q: "How do you find nearby drivers quickly?",
        a: "Cut the map into cells (**geohash**, or hexagons like Uber's H3) and file drivers by cell. Search the rider's cell **plus its neighbours**, because the nearest driver may be just across a border. Redis does this for you with `GEOSEARCH`.",
      },
      {
        level: "experienced",
        q: "How do you stop two riders from getting the same driver?",
        a: "Reserve in one atomic step: `SET lock:ravi asha NX EX 15` succeeds for only one request. The trips table also allows just one active trip per driver, as a last safety net.",
      },
      {
        level: "experienced",
        q: "Is the nearest driver always the best choice?",
        a: "No. Someone 300 m away across a river may need 15 minutes. Use the distance to pick about 10 candidates, then sort those by **driving time**.",
      },
      {
        level: "senior",
        q: "What if the live map crashes?",
        a: "Every phone sends its position again within 4 seconds, so a new, empty server fills itself up. That's why positions don't need to be on disk.",
      },
    ],
    tradeoffs: [
      "Positions in memory are fast, but gone after a crash. That's fine, since they're refreshed every 4 seconds.",
      "Small cells mean fewer drivers to compare but more neighbours to check; large cells are the other way round.",
      "One offer at a time is fair and simple; offering to several drivers at once is faster but annoys the ones who lose.",
    ],
    numbers: [
      "200,000 drivers ÷ 4 s = 50,000 updates/s",
      "One position ≈ 100 bytes, so all drivers fit in about 20 MB",
      "A 6-character geohash cell is about 1.2 km × 0.6 km",
    ],
  },
  refactor: [
    {
      title: "Give positions their own service",
      narrative: "Drivers stop sending GPS to the ride service. A separate location service takes the 50,000 updates a second.",
      insight: "A flood of GPS updates can't slow down booking a ride any more.",
      code: "update",
      cut: ["ravi-gps", "meena-gps"],
      add: ["ravi", "meena", "drivers", "loc"],
      wire: ["ravi-loc", "meena-loc"],
    },
    {
      title: "Keep a live map in memory",
      narrative: "Store only the newest position per driver, filed by map cell, in Redis.",
      insight: "Fixes the slow search: look in a few cells instead of measuring 200,000 distances.",
      code: "nearby",
      add: ["geo", "match"],
      wire: ["loc-geo", "match-geo"],
    },
    {
      title: "Lock, then offer",
      narrative: "Reserve one driver for 15 seconds, send one offer, and move to the next driver if it's declined.",
      insight: "Fixes double booking: only one request can hold the lock.",
      code: "lock",
      wire: ["match-ravi", "match-meena"],
    },
    {
      title: "Keep the database for trips",
      narrative: "The database now stores only accepted trips: about 100 writes a second instead of 50,000.",
      insight: "Use the careful, slower store only for data you can't afford to lose.",
      code: "accept",
      add: ["trips", "rider"],
      wire: ["match-trips"],
    },
  ],
};
