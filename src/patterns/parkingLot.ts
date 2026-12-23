import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const HOURS = 3;
const VEHICLES = {
  bike: { name: "bike", size: 1, sizeName: "small" },
  car: { name: "car", size: 2, sizeName: "medium" },
  truck: { name: "truck", size: 3, sizeName: "large" },
} as const;
const SPOTS = [
  { id: "s1", title: "Spot 1", size: 1, sizeName: "small" },
  { id: "s2", title: "Spot 2", size: 2, sizeName: "medium" },
  { id: "s3", title: "Spot 3", size: 3, sizeName: "large" },
] as const;

function gates(s: Scene) {
  s.uml("north", 0, 0, { title: "NorthGate", stereotype: "client", icon: "car", note: "Cars drive in" });
  s.uml("south", 0, 0, { title: "SouthGate", stereotype: "client", icon: "car", note: "Cars drive in" });
}

function build(config: PatternConfig): SimStep[] {
  const vehicle = VEHICLES[readString(config, "vehicle", ["bike", "car", "truck"], "car")];
  const both = readBool(config, "both");
  const flat = readBool(config, "flat");
  const spot = SPOTS[vehicle.size - 1];
  const next = SPOTS.find((x) => x.size > vehicle.size);
  const fee = flat ? 100 : HOURS * 40;
  const s = new Scene();

  gates(s);
  s.uml("lot", 0, 0, {
    title: "ParkingLot",
    stereotype: "class",
    icon: "parking",
    props: [{ key: "free spots", value: "3" }],
    methods: ["park(size)", "leave(ticket)"],
  });
  s.edge("north-lot", "north", "lot").edge("south-lot", "south", "lot");
  s.mem("must do", "3 sizes, pay by the hour", "ref");
  s.step({
    title: "Ask first, code later",
    narrative: "Start with questions. Which vehicles? How do they pay? How many gates? Here: **three sizes**, **pay by the hour**, **two gates**.",
    insight: "Interviewers leave things out on purpose. Good questions also keep the design small.",
    code: "lot",
    active: ["north", "south", "lot"],
  });

  for (const x of SPOTS) {
    s.uml(x.id, 0, 0, { title: x.title, stereotype: "class", icon: "parking", props: [{ key: "size", value: x.sizeName }, { key: "taken by", value: "nobody" }] });
    s.edge(`lot-${x.id}`, "lot", x.id, { variant: "compose" });
  }
  s.step({
    title: "The things you name become classes",
    narrative: "Say the story aloud: *a **parking lot** has **spots**, and a driver gets a **ticket***. Those words are your classes. A `Spot` knows its number and size.",
    insight: "A bike spot and a truck spot differ only by a **number**. You don't need a class for each.",
    code: "spot",
    active: ["lot", "s1", "s2", "s3"],
  });

  s.step({
    title: `A ${vehicle.name} drives in`,
    narrative: `The north gate calls \`park(${vehicle.size})\`. It passes only the size, because the lot doesn't care about anything else.`,
    insight: "The gate knows two methods. How a spot is found is the lot's own business.",
    code: "park",
    active: ["north", "lot"],
    packet: { edge: "north-lot", label: `park(${vehicle.sizeName})` },
    calls: { lot: "park(size)" },
  });

  s.prop(spot.id, "taken by", `the ${vehicle.name}`, "success");
  s.prop("lot", "free spots", "2");
  s.step({
    title: "Take the smallest spot that fits",
    narrative: `The free spots are sorted from small to large. The lot takes the first one that is big enough: **${spot.title}**.`,
    insight: "If a bike took the large spot, the next truck would have to drive away.",
    code: "fits",
    active: ["lot", spot.id],
    packet: { edge: `lot-${spot.id}`, label: "take", tone: "success" },
    calls: { lot: "park(size)" },
  });

  if (both) {
    s.prop("south", "waits for", "the lock", "warning");
    s.mem("lock", "held by NorthGate", "new");
    s.step({
      title: "Both gates ask at the same moment",
      narrative: `A second ${vehicle.name} is at the south gate. Finding and taking a spot happens **under a lock**, so this gate waits its turn.`,
      insight: "Without the lock, both gates could see Spot " + spot.size + " free, and both would take it.",
      code: "lock",
      active: ["north", "south", "lot"],
      packet: { edge: "south-lot", label: `park(${vehicle.sizeName})`, tone: "warning" },
      calls: { lot: "park(size)" },
    });
    s.prop("south", "waits for", "nothing");
    s.free("lock");
    if (next) {
      s.prop(next.id, "taken by", `${vehicle.name} number 2`, "success");
      s.prop("lot", "free spots", "1");
      s.step({
        title: `The second one gets ${next.title}`,
        narrative: `Now it's the south gate's turn. The ${spot.sizeName} spot is gone, so the lot looks further and finds **${next.title}**. It's bigger than needed, but it fits.`,
        insight: "The lock is held only for a moment. Printing the ticket and opening the gate happen outside it.",
        code: "fits",
        active: ["south", "lot", next.id],
        packet: { edge: "south-lot", label: next.title, tone: "success", reverse: true },
        calls: { lot: "park(size)" },
      });
    } else {
      s.prop("south", "answer", "lot is full", "danger");
      s.step({
        title: "The second one is told: full",
        narrative: "Now it's the south gate's turn. No spot is big enough for a second truck. The lot answers **full**, and the gate stays closed.",
        insight: "\"Full\" is a normal answer, not a crash. Decide early how your code says it.",
        code: "full",
        active: ["south", "lot"],
        packet: { edge: "south-lot", label: "full", tone: "danger", reverse: true },
        calls: { lot: "park(size)" },
      });
    }
  }

  s.uml("ticket", 0, 0, { title: "Ticket", stereotype: "class", icon: "code", props: [{ key: "spot", value: spot.title }, { key: "came in", value: "09:00" }] });
  s.edge("lot-ticket", "lot", "ticket", { label: "creates" });
  s.mem("ticket", `${spot.title}, 09:00`, "new");
  s.step({
    title: "Hand out a ticket",
    narrative: `The ticket remembers **which spot** and **when**. Later, that's all we need to free the spot and work out the price.`,
    insight: "The ticket never changes after it's made. Such objects are easy to trust and to save.",
    code: "ticket",
    active: ["lot", "ticket", "north"],
    packet: { edge: "lot-ticket", label: "09:00", tone: "success" },
  });

  s.uml("rule", 0, 0, { title: "FeeRule", stereotype: "interface", icon: "network", methods: ["fee(hours)"] });
  s.uml("hourly", 0, 0, { title: "HourlyFee", stereotype: "class", icon: "timer", props: [{ key: "price", value: "₹40 an hour" }], methods: ["fee(hours)"] });
  s.edge("lot-rule", "lot", "rule", { variant: "compose", label: "uses" });
  s.edge("hourly-rule", "hourly", "rule", { variant: "inherit" });
  if (flat) {
    s.uml("flat", 0, 0, { title: "FlatFee", stereotype: "class", icon: "wallet", tone: "success", props: [{ key: "price", value: "₹100 a day" }], methods: ["fee(hours)"] });
    s.edge("flat-rule", "flat", "rule", { variant: "inherit" });
  }
  s.step({
    title: "Keep prices out of the lot",
    narrative: flat
      ? "At weekends you pay one price for the whole day. That's one new class, `FlatFee`. `ParkingLot` doesn't change."
      : "Prices change more often than anything else. So the price is its own small class behind the `FeeRule` interface.",
    insight: "This is the **Strategy** pattern. Say its name in the interview, and say why you use it here.",
    code: flat ? "flat" : "rule",
    active: flat ? ["lot", "rule", "flat"] : ["lot", "rule", "hourly"],
  });

  s.mem("time parked", `${HOURS} hours`);
  s.step({
    title: `${HOURS} hours later, the ${vehicle.name} leaves`,
    narrative: "The driver shows the ticket at the gate, and the gate calls `leave(ticket)`. The time on the ticket says **09:00**. It's now **12:00**.",
    insight: "The lot doesn't search for the vehicle. The ticket points straight to the spot.",
    code: "leave",
    active: ["north", "lot", "ticket"],
    packet: { edge: "north-lot", label: "leave(ticket)" },
    calls: { lot: "leave(ticket)" },
  });

  const payer = flat ? "flat" : "hourly";
  s.prop(payer, "answer", `₹${fee}`, "success");
  s.mem("to pay", `₹${fee}`, "new");
  s.step({
    title: `The rule says ₹${fee}`,
    narrative: flat ? `\`FlatFee\` doesn't look at the hours. It answers **₹${fee}**.` : `\`HourlyFee\` multiplies: ${HOURS} hours × ₹40 = **₹${fee}**.`,
    insight: "The maths sits in one tiny class, so you can test it without any parking lot.",
    code: flat ? "flat" : "hourly",
    active: ["lot", "rule", payer],
    packet: { edge: "lot-rule", label: `fee(${HOURS})` },
    traffic: [{ edge: `${payer}-rule`, label: `₹${fee}`, tone: "success", delay: 0.6 }],
    calls: { rule: "fee(hours)", [payer]: "fee(hours)" },
  });

  s.prop(spot.id, "taken by", "nobody");
  s.prop("lot", "free spots", both && next ? "2" : "3", "success");
  s.step({
    title: "The spot is free again",
    narrative: `${spot.title} goes back on the free list, and the next ${vehicle.name} can have it. The design is complete.`,
    insight: "Finish by saying what could come next: more floors, booking ahead, electric chargers. Then show where each would fit.",
    code: "free",
    active: ["lot", spot.id],
    packet: { edge: `lot-${spot.id}`, label: "free", tone: "success" },
    calls: { lot: "leave(ticket)" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  gates(s);
  s.uml("lot", 0, 0, {
    title: "ParkingLot",
    stereotype: "god",
    icon: "parking",
    tone: "danger",
    props: [{ key: "keeps", value: "spots, times, prices", tone: "danger" }],
    methods: ["park(type)", "leave(type, hours)"],
  });
  s.edge("north-lot-x", "north", "lot", { variant: "chaos" }).edge("south-lot-x", "south", "lot", { variant: "chaos" });
  s.step({
    title: "One class does it all",
    narrative: "`ParkingLot` counts spots, keeps times **and** works out prices. It's quick to write, and it passes the first test.",
    insight: "In an interview, this leaves you with nothing to talk about.",
    code: "all",
    active: ["lot"],
  });
  s.prop("lot", "if / else", "bike, car, truck", "danger");
  s.step({
    title: "An if for every kind of vehicle",
    narrative: "`park()` asks *is it a bike? is it a car?* So does `leave()`. The interviewer says: **now add electric cars**.",
    insight: "You have to find and edit every one of those `if` lines. Miss one, and it's a bug.",
    code: "ifs",
    active: ["north", "lot"],
    packet: { edge: "north-lot-x", label: "park(\"electric\")", tone: "danger" },
    calls: { lot: "park(type)" },
  });
  s.prop("lot", "free car spots", "-1", "danger");
  s.mem("free car spots", "-1", "error");
  s.step({
    title: "Two cars, one spot",
    narrative: "One spot is left. Both gates look, both see **1**, and both let a car in. Now the lot has **-1** free spots.",
    insight: "Looking first and taking later leaves a gap. It's called a race condition.",
    code: "race",
    active: ["north", "south", "lot"],
    packet: { edge: "north-lot-x", label: "1 free", tone: "danger", reverse: true },
    traffic: [{ edge: "south-lot-x", label: "1 free", tone: "danger", reverse: true, delay: 0.1 }],
    calls: { lot: "park(type)" },
  });
  s.prop("lot", "price", "40, 60 or 100?", "danger");
  s.mem("weekend price", "edited inside leave()", "error");
  s.step({
    title: "Prices are hidden in the middle",
    narrative: "The owner wants a weekend price. It has to go **inside** `leave()`, between the code that frees the spot and the code that counts.",
    insight: "To test one price, you must first fill a whole parking lot.",
    code: "price",
    active: ["lot"],
    calls: { lot: "leave(type, hours)" },
  });
  return s.steps;
}

export const parkingLot: PatternDefinition = {
  ...lessonInfo("parkingLot"),
  intent: "A favourite interview question about classes. Name the things, give each one a job, take a spot safely when two gates ask at once, and keep the price in a class of its own.",
  controls: [
    {
      type: "select",
      key: "vehicle",
      label: "Who drives in",
      options: [
        { value: "bike", label: "Bike", icon: "bike" },
        { value: "car", label: "Car", icon: "car" },
        { value: "truck", label: "Truck", icon: "truck" },
      ],
    },
    { type: "toggle", key: "both", label: "Both gates at once", icon: "lock" },
    { type: "toggle", key: "flat", label: "Weekend price", icon: "wallet" },
  ],
  defaultConfig: { vehicle: "car", both: false, flat: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/parkingLot"),
  anti: { title: "One class with every rule inside", build: buildAnti },
  guide: {
    useWhen: [
      "The question is about a place with limited seats: a car park, a cinema, a hotel, a locker wall.",
      "Things are borrowed and given back, and you pay for the time in between.",
      "Two people may ask for the last one at the same moment.",
    ],
    avoidWhen: [
      "You're asked for millions of users in many cities. That's a **system design** question: start with servers and data, not classes.",
      "You'd make a class for each vehicle that only holds a size. A number does that job.",
      "You'd add floors, bookings and chargers before anyone asks. Make the small version work first.",
    ],
    related: [
      { id: "strategy", note: "`FeeRule` is the Strategy pattern: each price rule is a class behind one interface." },
      { id: "solid", note: "The lot, the ticket and the price each have one job." },
      { id: "distributedLock", note: "Here the lock is inside one program. With many servers, you need one they can all see." },
      { id: "elevator", note: "The next object design question. There, choosing well is the hard part." },
    ],
  },
  interview: {
    pitch:
      "I ask about sizes, payment and gates first. Then I name four things: a `ParkingLot` with a list of free `Spot`s, a `Ticket` with the spot and the time, and a `FeeRule` for the price. `park(size)` takes the **smallest free spot that fits**, under a lock, so two gates never get the same one. `leave(ticket)` asks the rule for the price and frees the spot. A new price is a new class.",
    followUps: [
      {
        level: "beginner",
        q: "How do you decide which classes to make?",
        a: "I say the story in plain words and look at the **nouns**: lot, spot, ticket. Then I ask what each one must remember or do. If it has nothing to do, it doesn't need a class.",
      },
      {
        level: "beginner",
        q: "Should `Bike`, `Car` and `Truck` be subclasses of `Vehicle`?",
        a: "Only if they **behave** differently. Here they differ by size alone, so a number or an enum is enough. If electric cars later need charging, that's new behaviour, and I'd look at it again.",
      },
      {
        level: "beginner",
        q: "What happens when the lot is full?",
        a: "`park()` returns \"no ticket\", and the gate shows *full*. It happens every day, so I treat it as a normal answer and not as an exception.",
      },
      {
        level: "experienced",
        q: "How do you stop two gates from taking the same spot?",
        a: "Finding and taking must be **one step**. I put both under one lock, and keep the lock short: no printing, no payment inside. In Java that's a `synchronized` method; in Go, a mutex.",
      },
      {
        level: "experienced",
        q: "The lot has 10,000 spots. Is searching a list fast enough?",
        a: "It's fine, but it's easy to do better. Keep one **queue of free spots per size**. Taking a spot is then the first item of the queue, whatever the size of the lot. If drivers want the *nearest* spot, use a priority queue sorted by distance.",
      },
      {
        level: "experienced",
        q: "How would you add several floors?",
        a: "Each `Floor` holds its own spots and can answer `take(size)`. The lot asks the floors in order. The gate and the ticket don't change. A nice extra: each floor has its own lock, so they don't wait for each other.",
      },
      {
        level: "senior",
        q: "The company has 200 car parks and an app. What changes?",
        a: "The free spots move from memory into a **database**, because many servers need them. Taking a spot becomes an update that only works if the spot is still free: `… SET taken = true WHERE id = 7 AND taken = false`. If it changes 0 rows, try the next spot.",
      },
      {
        level: "senior",
        q: "People want to book a spot ahead. What's hard about it?",
        a: "Spots now have a **calendar** and not just *free* or *taken*. I'd hold a spot for a few minutes while the driver pays, and give it back if they don't. I'd also book by size and not by exact spot, because someone will always stay too long.",
      },
    ],
    tradeoffs: [
      "One lock for the whole lot is simple and safe. A lock per floor lets more cars in at once, but it's easier to get wrong.",
      "The smallest spot that fits wastes no space. The nearest free spot is nicer for the driver.",
      "A size number keeps the code short. Classes for each vehicle pay off only when they behave differently.",
    ],
  },
  refactor: [
    {
      title: "Give each spot its own object",
      narrative: "The counters `freeBikes` and `freeCars` go away. The lot holds a list of `Spot`s, and each knows its size.",
      insight: "The `if` for each vehicle is gone: *is it big enough?* works for all of them.",
      code: "spot",
      add: ["lot", "s1", "s2", "s3"],
      wire: ["lot-s1", "lot-s2", "lot-s3"],
    },
    {
      title: "Find and take in one step",
      narrative: "Both gates now go through one locked method. The old calls, which looked first and took later, are cut.",
      insight: "Only one gate at a time can be inside, so nobody sees an old count.",
      code: "lock",
      cut: ["north-lot-x", "south-lot-x"],
      wire: ["north-lot", "south-lot"],
    },
    {
      title: "Write it on a ticket",
      narrative: "The driver no longer tells us the type and the hours. The `Ticket` knows the spot and the time.",
      insight: "The driver could be wrong about the time. The ticket can't.",
      code: "ticket",
      add: ["ticket"],
      wire: ["lot-ticket"],
    },
    {
      title: "Move the price out",
      narrative: "The numbers inside `leave()` become a `FeeRule`, with `HourlyFee` as the first one.",
      insight: "A weekend price is now a new class, and you can test it alone.",
      code: "rule",
      add: ["rule", "hourly"],
      wire: ["lot-rule", "hourly-rule"],
    },
  ],
};
