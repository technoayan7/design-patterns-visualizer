import { Scene, readString } from "./scene";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";
import type { IconName } from "../components/flow/icons";

const FAILS = ["none", "hotel", "cab"] as const;
type Fail = (typeof FAILS)[number];
type BookingId = "flight" | "hotel" | "cab";

const BOOKINGS: Array<{ id: BookingId; title: string; icon: IconName; what: string; price: string }> = [
  { id: "flight", title: "Flight", icon: "send", what: "Delhi → Goa, Fri 9am", price: "₹4,500" },
  { id: "hotel", title: "Hotel", icon: "key", what: "Sea View, 2 nights", price: "₹6,000" },
  { id: "cab", title: "Cab", icon: "truck", what: "airport → hotel", price: "₹800" },
];

function build(config: PatternConfig): SimStep[] {
  const fail: Fail = readString(config, "fail", FAILS, "cab");
  const s = new Scene();
  const done: BookingId[] = [];

  s.uml("planner", 0, 0, {
    title: "TripPlanner",
    stereotype: "class",
    icon: "layers",
    note: "remembers what it booked",
    props: [
      { key: "booked so far", value: "none" },
      { key: "trip", value: "planning" },
    ],
    methods: ["plan()"],
  });
  for (const b of BOOKINGS) {
    s.uml(b.id, 0, 0, {
      title: b.title,
      stereotype: "external",
      icon: b.icon,
      props: [
        { key: "what", value: b.what },
        { key: "status", value: "not booked" },
      ],
      methods: ["book()", "cancel()"],
    });
    s.edge(`planner-${b.id}`, "planner", b.id, { label: "book / cancel" });
  }

  s.mem("trip", "[flight, hotel, cab]", "new");
  s.step({
    title: "Write down the trip, step by step",
    narrative: "A weekend in Goa needs three bookings: a **flight**, a **hotel** and a **cab**. Each one also knows how to *cancel* itself.",
    insight: "Every step comes with its own undo, which is the whole trick.",
    code: "trip",
    active: ["planner", "flight", "hotel", "cab"],
  });

  s.mem("done", "[]", "new");
  s.step({
    title: "Hand the list to the TripPlanner",
    narrative: "`plan(trip)` books them one by one, keeping a list of everything that succeeded so far.",
    insight: "The planner is the only one who knows the whole trip.",
    code: "plan",
    active: ["planner"],
    calls: { planner: "plan()" },
  });

  for (const b of BOOKINGS) {
    if (b.id === fail) {
      s.prop(b.id, "status", "FULL", "danger");
      s.mem("problem", `${b.title.toLowerCase()} is full`, "error");
      s.step({
        title: `${b.title} fails: no rooms`,
        narrative: `\`book()\` on the ${b.title.toLowerCase()} returns *false*: ${b.id === "hotel" ? "the hotel is full that weekend" : "no cabs are available at that hour"}. The trip can't happen as planned.`,
        insight: `But ${done.map((d) => d).join(" and ")} ${done.length > 1 ? "are" : "is"} already booked. Something has to undo ${done.length > 1 ? "them" : "it"}.`,
        code: "book",
        active: ["planner", b.id],
        packet: { edge: `planner-${b.id}`, label: "full!", tone: "danger", reverse: true },
        calls: { planner: "plan()", [b.id]: "book()" },
      });
      break;
    }
    done.push(b.id);
    s.prop(b.id, "status", `booked · ${b.price}`, "success");
    s.prop("planner", "booked so far", done.join(", "), "accent");
    s.mem("done", `[${done.join(", ")}]`);
    s.step({
      title: `Book the ${b.title.toLowerCase()}`,
      narrative: `${b.title}: ${b.what}, **${b.price}**. Booked, so the planner adds it to its *done* list.`,
      insight: "Remembering each success is what makes a clean undo possible later.",
      code: "remember",
      active: ["planner", b.id],
      packet: { edge: `planner-${b.id}`, label: "book()" },
      calls: { planner: "plan()", [b.id]: "book()" },
    });
  }

  if (fail === "none") {
    s.prop("planner", "trip", "booked!", "success");
    s.step({
      title: "Trip booked!",
      narrative: "All three bookings worked. Nothing to undo. Pack your bags.",
      insight: "Switch *Which booking fails* to cab to see the undo steps.",
      code: "success",
      active: ["planner", "flight", "hotel", "cab"],
      calls: { planner: "plan()" },
    });
    return s.steps;
  }

  const undo = [...done].reverse();
  undo.forEach((id, i) => {
    const b = BOOKINGS.find((x) => x.id === id)!;
    done.pop();
    s.prop(id, "status", `cancelled · ${b.price} refunded`, "warning");
    s.prop("planner", "booked so far", done.length ? done.join(", ") : "none");
    s.mem("done", `[${done.join(", ")}]`);
    s.step({
      title: `Cancel the ${b.title.toLowerCase()}`,
      narrative: i === 0 ? `Undo in **reverse order**: the last thing booked is cancelled first. ${b.title} cancelled, ${b.price} back.` : `Then the ${b.title.toLowerCase()}. ${b.price} back.`,
      insight: i === 0 ? "Reverse order mirrors how you'd unpack: last in, first out." : "Each cancel only undoes its own step, so no step needs to know about the others.",
      code: i === 0 ? "undo" : "cancel",
      active: ["planner", id],
      packet: { edge: `planner-${id}`, label: "cancel()", tone: "warning" },
      calls: { planner: "plan()", [id]: "cancel()" },
    });
  });

  s.prop("planner", "trip", "cancelled cleanly", "warning");
  s.free("problem");
  s.step({
    title: "Nothing left half-booked",
    narrative: "You get *trip cancelled, nothing left half-booked*. No flight to a city with no hotel, no money stuck anywhere.",
    insight: "Switch *Which booking fails* to see how the undo list grows or shrinks.",
    code: "rolled-back",
    active: ["planner"],
    calls: { planner: "plan()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  s.uml("you", 0, 0, {
    title: "You",
    stereotype: "god",
    icon: "phone",
    tone: "danger",
    note: "books each one by hand",
    props: [{ key: "spent", value: "₹0" }],
    methods: ["bookTrip()"],
  });
  for (const b of BOOKINGS) {
    s.uml(b.id, 0, 0, {
      title: b.title,
      stereotype: "external",
      icon: b.icon,
      props: [{ key: "status", value: "not booked" }],
      methods: ["book()"],
    });
    s.edge(`you-${b.id}`, "you", b.id, { variant: "chaos" });
  }

  s.prop("flight", "status", "booked · ₹4,500", "success").prop("you", "spent", "₹4,500");
  s.step({
    title: "Book the flight",
    narrative: "You book the flight straight away. Done, ₹4,500.",
    insight: "So far so good. Nobody is keeping track of the trip as a whole.",
    code: "flight",
    active: ["you", "flight"],
    packet: { edge: "you-flight", label: "book()" },
  });
  s.prop("hotel", "status", "booked · ₹6,000", "success").prop("you", "spent", "₹10,500");
  s.step({
    title: "Book the hotel",
    narrative: "Then the hotel, another ₹6,000.",
    insight: "Each booking is its own separate call with no undo plan.",
    code: "hotel",
    active: ["you", "hotel"],
    packet: { edge: "you-hotel", label: "book()" },
  });
  s.prop("cab", "status", "FULL", "danger");
  s.step({
    title: "The cab fails",
    narrative: "No cabs at that hour. The trip doesn't work, but the code just prints a message and moves on.",
    insight: "A failure halfway through leaves the earlier steps hanging.",
    code: "cab",
    active: ["you", "cab"],
    packet: { edge: "you-cab", label: "full!", tone: "danger", reverse: true },
  });
  s.prop("you", "spent", "₹10,500 wasted", "danger");
  s.mem("stuck", "flight + hotel still booked", "error");
  s.step({
    title: "Stuck with half a trip",
    narrative: "The flight and hotel are still booked and paid for. Nobody cancels them, because nobody remembered what was booked.",
    insight: "Without an undo for each step, one failure leaves a mess that someone must clean up by hand.",
    code: "stuck",
    active: ["you", "flight", "hotel"],
  });
  return s.steps;
}

export const saga: PatternDefinition = {
  id: "saga",
  name: "Saga",
  category: "distributed",
  tagline: "Book a trip; if one part fails, cancel the rest",
  intent:
    "Do a big job as a series of small steps, where each step has a matching undo. If a step fails, run the undos for the steps already done, in reverse order, so nothing is left half-finished.",
  defaultConfig: { fail: "cab" },
  controls: [
    {
      type: "select",
      key: "fail",
      label: "Which booking fails",
      options: [
        { value: "none", label: "None", icon: "sparkles" },
        { value: "hotel", label: "Hotel", icon: "key" },
        { value: "cab", label: "Cab", icon: "truck" },
      ],
    },
  ],
  build,
  layout: "auto",
  preview: {
    nodes: [[10, 30], [80, 8], [80, 30], [80, 52]],
    edges: [[0, 1], [0, 2], [0, 3]],
  },
  snippets: () => import("./snippets/saga"),
  anti: {
    title: "Book each one directly",
    build: buildAnti,
  },
  guide: {
    useWhen: [
      "A job spans several separate places that each say yes or no on their own (airline, hotel, cab company).",
      "Every step has a sensible **undo**: cancel, refund, release.",
      "You need *all or nothing*, like an online order that charges, reserves stock and books delivery.",
    ],
    avoidWhen: [
      "Everything lives in one place that can save it all at once; a single save is simpler.",
      "A step can't be undone (an email already sent, food already cooked); think twice or move it to the end.",
      "There's only one or two steps: a plain if/else with a cleanup is enough.",
    ],
    related: [
      { id: "command", note: "Each step with its do/undo pair is basically a command object." },
      { id: "memento", note: "Memento rolls back by restoring a snapshot; a saga rolls back by running undo actions." },
      { id: "outbox", note: "Sagas often use an outbox so the message that starts the next step is never lost." },
    ],
  },
  interview: {
    pitch:
      "A saga does a big job as **small steps, each with its own undo**. For the Goa trip, I book the flight, then the hotel, then the cab. If there's no cab, I cancel the hotel and then the flight, **in reverse order**. I need this because three companies can't share one database transaction. The result is all or nothing in the end, but not at every moment.",
    followUps: [
      {
        level: "beginner",
        q: "Why not book all three at once?",
        a: "Each company has its own system. No single *save* covers all three, and each can say no. So you book one by one, remember what worked, and undo that if a later step fails.",
      },
      {
        level: "beginner",
        q: "Why undo in reverse order?",
        a: "Later steps may depend on earlier ones. Taking them back from last to first is like undoing your clothes: shoes before socks. It's the safest default.",
      },
      {
        level: "experienced",
        q: "Orchestration or choreography?",
        a: "**Orchestration**: one planner tells each service what to do. The flow is easy to follow and debug. **Choreography**: each service listens for events and reacts, with no boss. That's fine for 2 or 3 steps. With more, people lose track, so I'd use an orchestrator.",
      },
      {
        level: "experienced",
        q: "What if the undo itself fails?",
        a: "You can't give up, or the customer pays for a hotel they don't need. **Retry** until it works, so each undo must be **idempotent**. After many failures, put it on a list and alert a person. Also log every step, so they can see what's left to do.",
      },
      {
        level: "senior",
        q: "What can other people see in the middle of a saga?",
        a: "Half-done work. The flight is booked before the trip is certain, so a seat looks taken and may come back. A saga has no **isolation**. You reduce this with a *pending* status, with short **reservations** that expire, and by putting the step that can't be undone **last**.",
      },
      {
        level: "senior",
        q: "Saga or two-phase commit?",
        a: "**Two-phase commit** asks everyone *are you ready?* and then says *go*. It gives a true all-or-nothing, but everyone holds **locks** and waits, and a crash at the wrong time blocks them. Outside companies rarely support it. Use a normal transaction inside one database, and a saga between services.",
      },
      {
        level: "senior",
        q: "The planner crashes after booking the hotel. How does it recover?",
        a: "Save the progress **before and after** each step in a durable store. On restart, read it and go on, or undo. The planner may not know if the last call worked, so it repeats that call with the same **idempotency key**. Workflow engines such as Temporal do this for you.",
      },
    ],
    tradeoffs: [
      "It works across separate systems, but others can see half-finished work for a while.",
      "Every step needs an undo, and undo code is rarely run, so test it on purpose.",
      "If everything lives in one database, a normal transaction is much simpler.",
    ],
  },
  refactor: [
    {
      title: "Let a `TripPlanner` do the booking",
      narrative: "You stop calling each company yourself. You hand the list to `plan()`, which books the flight first.",
      insight: "One place now owns the whole trip.",
      code: "plan",
      cut: ["you"],
      add: ["planner"],
      wire: ["planner-flight"],
    },
    {
      title: "Book in order and remember each success",
      narrative: "The planner books hotel and cab next, adding each success to a *done* list.",
      insight: "You can only undo what you remembered doing.",
      code: "remember",
      wire: ["planner-hotel", "planner-cab"],
    },
    {
      title: "Give every booking a `cancel()`",
      narrative: "Flight, hotel and cab each learn to cancel themselves. When a step fails, the planner cancels the done list in reverse.",
      insight: "Pairing every step with an undo is what makes all-or-nothing possible.",
      code: "undo",
      add: ["flight", "hotel", "cab"],
    },
  ],
};
