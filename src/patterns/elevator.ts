import { Scene, readBool, readString } from "./scene";
import { lessonInfo } from "./catalog";
import type { PatternConfig, PatternDefinition, SimStep } from "./types";

const CALL = 6;
const CARS = {
  a: { title: "Elevator A", floor: 2, end: 8, going: "up" },
  b: { title: "Elevator B", floor: 7, end: 1, going: "down" },
} as const;

/** How many floors a car travels before it can open at the call floor. */
function floorsAway(car: (typeof CARS)[keyof typeof CARS], dir: "up" | "down"): number {
  const onTheWay = car.going === dir;
  return onTheWay ? Math.abs(CALL - car.floor) : Math.abs(car.end - car.floor) + Math.abs(car.end - CALL);
}

function person(s: Scene, dir: "up" | "down") {
  s.uml("person", 0, 0, { title: "HallButton", stereotype: "client", icon: "users", note: "Outside, on floor 6", props: [{ key: "wants to go", value: dir }] });
}

function build(config: PatternConfig): SimStep[] {
  const dir = readString(config, "dir", ["up", "down"], "up");
  const broken = readBool(config, "broken");
  const best = dir === "up" ? "a" : "b";
  const other = best === "a" ? "b" : "a";
  const id = broken ? other : best;
  const car = CARS[id];
  const inside = dir === "up" ? 9 : 3;
  const rest = (broken ? [inside] : [car.end, inside]).sort((x, y) => (dir === "up" ? x - y : y - x));
  const s = new Scene();

  person(s, dir);
  s.uml("system", 0, 0, {
    title: "ElevatorSystem",
    stereotype: "class",
    icon: "workflow",
    props: [{ key: "job", value: "choose a car" }],
    methods: ["call(floor, dir)"],
  });
  s.edge("person-system", "person", "system");
  s.mem("building", "10 floors, 2 cars", "ref");
  s.step({
    title: "Ask how big the building is",
    narrative: "One car or many? How many floors? Here: **two cars**, **ten floors**. So something has to **choose** which car comes.",
    insight: "With one car there is nothing to choose. The number of cars decides the design, so ask first.",
    code: "system",
    active: ["person", "system"],
  });

  for (const [key, c] of Object.entries(CARS)) {
    s.uml(key, 0, 0, {
      title: c.title,
      stereotype: "class",
      icon: "upDown",
      props: [
        { key: "floor", value: String(c.floor) },
        { key: "going", value: c.going },
        { key: "stops", value: String(c.end) },
      ],
      methods: ["add(floor)", "move()"],
    });
    s.edge(`system-${key}`, "system", key, { variant: "compose" });
  }
  s.step({
    title: "A car knows three things",
    narrative: "Its **floor**, its **direction**, and the **stops** it still has to make. A is on 2, going up to 8. B is on 7, going down to 1.",
    insight: "Each car moves by itself. The system never tells it *go up one floor*. It only adds stops.",
    code: "car",
    active: ["a", "b"],
  });

  s.step({
    title: `Someone on floor ${CALL} presses ${dir}`,
    narrative: `The button outside sends two things: the floor and the direction. That's \`call(${CALL}, ${dir})\`.`,
    insight: "Outside, you say where you **are** and which way you want to go. Inside, you say where you want to **get out**.",
    code: "call",
    active: ["person", "system"],
    packet: { edge: "person-system", label: `call(${CALL}, ${dir})` },
    calls: { system: "call(floor, dir)" },
  });

  s.uml("rule", 0, 0, { title: "PickRule", stereotype: "interface", icon: "network", methods: ["pick(cars, floor, dir)"] });
  s.uml("fewest", 0, 0, {
    title: "FewestFloors",
    stereotype: "class",
    icon: "gauge",
    props: [
      { key: "A travels", value: `${floorsAway(CARS.a, dir)} floors`, tone: best === "a" ? "success" : "danger" },
      { key: "B travels", value: `${floorsAway(CARS.b, dir)} floors`, tone: best === "b" ? "success" : "danger" },
    ],
    methods: ["pick(cars, floor, dir)"],
  });
  s.edge("system-rule", "system", "rule", { variant: "compose", label: "uses" });
  s.edge("fewest-rule", "fewest", "rule", { variant: "inherit" });
  s.mem("A travels", `${floorsAway(CARS.a, dir)} floors`).mem("B travels", `${floorsAway(CARS.b, dir)} floors`);
  s.step({
    title: "Which car gets there first?",
    narrative:
      dir === "up"
        ? "B is only **one floor** away, but it's going down. It would finish at 1 and then come back up: **11 floors**. A passes by on its way up: **4 floors**."
        : "B is one floor away and already going down: **1 floor**. A must finish at 8 first and then come back down: **8 floors**.",
    insight: dir === "up" ? "The nearest car is not always the fastest one. The direction matters too." : "This time the nearest car is also the fastest, because it goes the right way.",
    code: "pick",
    active: ["system", "rule", "fewest"],
    packet: { edge: "system-rule", label: `pick(${CALL}, ${dir})` },
    calls: { rule: "pick(cars, floor, dir)", fewest: "pick(cars, floor, dir)" },
  });

  if (broken) {
    s.patch(best, { tone: "danger" });
    s.prop(best, "going", "out of order", "danger");
    s.step({
      title: `${CARS[best].title} is out of order`,
      narrative: `The rule skips cars that don't work. Only **${car.title}** is left, so it wins, although it takes longer.`,
      insight: "Leave a broken car out in **one** place: where the choice is made. Nothing else has to check for it.",
      code: "skip",
      active: ["system", best, "rule", "fewest"],
    });
  }

  s.prop(id, "stops", broken ? `${car.end}, ${CALL}` : `${CALL}, ${car.end}`, "accent");
  s.mem("stops", broken ? `${car.end}, then ${CALL}` : `${CALL}, then ${car.end}`, "new");
  s.step({
    title: `${car.title} gets a new stop`,
    narrative: broken
      ? `The car keeps going ${car.going} to **${car.end}** first. Floor **${CALL}** is behind it, so it waits for the way back.`
      : `The stops are kept **in order**: first **${CALL}**, then **${car.end}**. It doesn't matter which button was pressed first.`,
    insight: "This is why nobody drives past your floor. The car picks people up **on the way**.",
    code: "add",
    active: ["system", id],
    packet: { edge: `system-${id}`, label: `add(${CALL})`, tone: "success" },
    calls: { [id]: "add(floor)" },
  });

  if (broken) {
    s.prop(id, "floor", String(car.end)).prop(id, "going", dir, "accent").prop(id, "stops", String(CALL));
    s.step({
      title: `Finish at ${car.end}, then turn around`,
      narrative: `Nothing is left in this direction, so the car **turns**. Now it goes ${dir} to ${CALL}.`,
      insight: "Go one way until there are no more stops, then turn. It's called SCAN, and hard disks used it too.",
      code: "turn",
      active: [id],
      calls: { [id]: "move()" },
    });
  }

  s.prop(id, "floor", String(CALL), "success").prop(id, "stops", broken ? "none" : String(car.end));
  s.step({
    title: `Stop at ${CALL}, and open the doors`,
    narrative: `The car arrives, takes ${CALL} off its list, and opens. The person steps in.`,
    insight: "Moving with open doors must be impossible. One **state** for the car (moving, open, waiting) is safer than three true/false flags.",
    code: "open",
    active: [id, "person"],
    calls: { [id]: "move()" },
  });

  s.uml("panel", 0, 0, { title: "InsideButtons", stereotype: "client", icon: "grid", note: "Inside the car", props: [{ key: "pressed", value: String(inside), tone: "accent" }] });
  s.edge(`panel-${id}`, "panel", id);
  s.prop(id, "stops", rest.join(", "), "accent");
  s.mem("stops", rest.join(", then "), "new");
  s.step({
    title: `Inside, they press ${inside}`,
    narrative: `This button belongs to **one** car, so there is nothing to choose. It calls \`add(${inside})\` on that car directly.`,
    insight: "Two kinds of buttons, one method. The car doesn't care who added the stop.",
    code: "inside",
    active: ["panel", id],
    packet: { edge: `panel-${id}`, label: `add(${inside})`, tone: "success" },
    calls: { [id]: "add(floor)" },
  });

  const last = rest[rest.length - 1];
  s.prop(id, "floor", String(last), "success").prop(id, "going", "waiting").prop(id, "stops", "none");
  s.mem("stops", "none", "null");
  s.step({
    title: "No stops left, so it waits",
    narrative: `The car stops at ${rest.join(" and ")}. Its list is empty now, so it **waits** for the next call.`,
    insight: "Good follow-up: where should an empty car wait? In the morning, at the ground floor.",
    code: "idle",
    active: [id],
    calls: { [id]: "move()" },
  });
  return s.steps;
}

function buildAnti(): SimStep[] {
  const s = new Scene();
  person(s, "up");
  s.uml("system", 0, 0, {
    title: "ElevatorSystem",
    stereotype: "god",
    icon: "workflow",
    tone: "danger",
    props: [{ key: "calls", value: "8, 3, 9", tone: "danger" }],
    methods: ["call(floor)", "run()"],
  });
  s.uml("a", 0, 0, { title: "Elevator A", stereotype: "class", icon: "upDown", props: [{ key: "floor", value: "2" }] });
  s.uml("b", 0, 0, { title: "Elevator B", stereotype: "class", icon: "upDown", props: [{ key: "floor", value: "7" }] });
  s.edge("person-system-x", "person", "system", { variant: "chaos" });
  s.edge("system-a-x", "system", "a", { variant: "chaos", label: "moves it" });
  s.edge("system-b-x", "system", "b", { variant: "chaos" });
  s.mem("calls", "8, 3, 9");
  s.step({
    title: "First come, first served",
    narrative: "The system keeps the calls in the order they came: **8, 3, 9**. It sounds fair, so why not?",
    insight: "A queue is the first idea most people have. It's worth saying aloud why it fails.",
    code: "queue",
    active: ["system"],
  });
  s.prop("a", "floor", "8 → 3 → 9", "danger");
  s.mem("travelled", "17 floors, not 7", "error");
  s.step({
    title: "The car drives past people",
    narrative: "From 2 it goes up to 8, **past** the person on 3. Then down to 3, then up to 9. That's **17 floors**. In order, it would be 7.",
    insight: "Everybody waits longer, even the person who called first.",
    code: "past",
    active: ["system", "a"],
    packet: { edge: "system-a-x", label: "8, 3, 9", tone: "danger" },
    calls: { system: "run()" },
  });
  s.prop("b", "used", "never", "danger");
  s.step({
    title: "Car B just stands there",
    narrative: "The code always takes the first free car in the list. That's **A**, every time. B waits on floor 7 all day.",
    insight: "The choice is hidden inside a loop, so nobody noticed it was a choice.",
    code: "first",
    active: ["system", "b"],
    calls: { system: "run()" },
  });
  s.prop("a", "moving", "true", "danger").prop("a", "doors open", "true", "danger");
  s.mem("car A", "moving with open doors", "error");
  s.step({
    title: "Moving with open doors",
    narrative: "The car has separate flags: `moving`, `doorsOpen`. One line is forgotten, and both are **true**.",
    insight: "Flags allow combinations that must never happen. One state value can't be two things at once.",
    code: "flags",
    active: ["a"],
  });
  return s.steps;
}

export const elevator: PatternDefinition = {
  ...lessonInfo("elevator"),
  intent: "A classic interview question. The classes are simple; the thinking is in two choices: which car should come, and in what order should it stop?",
  controls: [
    {
      type: "select",
      key: "dir",
      label: "Button on floor 6",
      options: [
        { value: "up", label: "Up", icon: "trending" },
        { value: "down", label: "Down", icon: "upDown" },
      ],
    },
    { type: "toggle", key: "broken", label: "The best car is broken", icon: "power" },
  ],
  defaultConfig: { dir: "up", broken: false },
  build,
  layout: "auto",
  snippets: () => import("./snippets/elevator"),
  anti: { title: "One queue, first come first served", build: buildAnti },
  guide: {
    useWhen: [
      "Several workers can do a job, and you must pick the best one: elevators, taxis, delivery riders.",
      "Jobs can be done **on the way**, so the order you do them in saves time.",
      "The thing you model has clear states, such as moving, open and waiting.",
    ],
    avoidWhen: [
      "There is one worker and jobs can't be combined. A simple queue is right.",
      "Order must be strictly fair, such as tickets at a counter. Then first come, first served is the rule.",
      "You'd start with weight sensors, music and fire alarms. Get one trip working first.",
    ],
    related: [
      { id: "strategy", note: "`PickRule` is a Strategy: morning rush and quiet nights can use different rules." },
      { id: "state", note: "Moving, open and waiting are states. The State pattern keeps the rules of each together." },
      { id: "command", note: "Each button press is a small request that is saved and done later." },
      { id: "rideSharing", note: "Choosing a driver for a trip is the same question at the size of a city." },
    ],
  },
  interview: {
    pitch:
      "Each `Elevator` knows its floor, its direction and a **sorted list of stops**. It keeps going one way until there are no more stops there, then it turns. The `ElevatorSystem` only chooses a car. A `PickRule` counts how many floors each car travels before it can open at my floor, and takes the smallest number. Buttons inside a car add a stop to that car directly.",
    followUps: [
      {
        level: "beginner",
        q: "Why not serve calls in the order they came?",
        a: "The car would drive up and down and pass people who are waiting. With the calls 8, 3, 9 from floor 2, that's 17 floors. Sorted on the way up, it's 7.",
      },
      {
        level: "beginner",
        q: "What's the difference between the two kinds of buttons?",
        a: "**Outside** you give a floor and a direction, and the system chooses a car. **Inside** you give only a floor, and the car is already known.",
      },
      {
        level: "experienced",
        q: "How do you store the stops?",
        a: "In a sorted set. Asking *what's the next stop above me?* is then fast, and pressing the same button twice adds nothing. Some people keep two sets, one for up and one for down. That also stops the car from opening for someone who wants to go the other way.",
      },
      {
        level: "experienced",
        q: "Can someone wait forever?",
        a: "Not with this rule. The car always reaches the end and turns, so every stop on its list gets its turn. If I always took the **nearest** stop, then a busy lobby could keep the car low, and floor 10 could wait forever. That's called starvation.",
      },
      {
        level: "experienced",
        q: "How would you test this?",
        a: "I'd make time a method: `move()` goes to the next stop. No sleeping and no threads in the tests. Then I add stops, call `move()`, and check the floor. `PickRule` gets its own tests with a few cars in different places.",
      },
      {
        level: "senior",
        q: "Every morning, everyone goes up from the ground floor. What do you change?",
        a: "Empty cars should **wait at the ground floor**, not where they stopped last. I can also give each car its own range of floors, so one trip has fewer stops. Both are new rules, and the cars stay the same.",
      },
      {
        level: "senior",
        q: "Buttons, cars and doors all act at once. How do you keep that safe?",
        a: "Each car gets **one** thread or loop that owns its state. Others don't change the car; they put a message in its queue. So there are no locks inside the car, and it can't move and open at the same time.",
      },
      {
        level: "senior",
        q: "What if the central system stops?",
        a: "The cars must still work. Inside buttons go straight to the car, so people can always get out. For the outside buttons, each car can fall back to a simple plan: stop at every floor. Safety, such as doors and brakes, never depends on this software alone.",
      },
    ],
    tradeoffs: [
      "Fewest floors is easy to explain. Counting the stops as well gives a better guess, but needs more data.",
      "Going one way until the end is fair to everyone. The nearest stop first is quicker on average, but some people may wait very long.",
      "One system that chooses gives the best result. Cars that decide alone keep working when the system is down.",
    ],
  },
  refactor: [
    {
      title: "Let each car keep its own stops",
      narrative: "The one long queue is gone. Each car has a **sorted** list of stops and moves by itself.",
      insight: "The system no longer has to know what a car is doing right now.",
      code: "car",
      cut: ["system-a-x", "system-b-x"],
      add: ["system", "a", "b"],
      wire: ["system-a", "system-b"],
    },
    {
      title: "Say which way you want to go",
      narrative: "The button now sends the floor **and** the direction.",
      insight: "Without the direction, a car going down would stop for someone who wants to go up.",
      code: "call",
      cut: ["person-system-x"],
      add: ["person"],
      wire: ["person-system"],
    },
    {
      title: "Give the choice a name",
      narrative: "*Take the first car in the list* becomes a `PickRule`. `FewestFloors` counts how far each car has to travel.",
      insight: "Now the choice is easy to see, to test and to swap.",
      code: "rule",
      add: ["rule", "fewest"],
      wire: ["system-rule", "fewest-rule"],
    },
    {
      title: "Connect the buttons inside",
      narrative: "Inside buttons talk to their own car, without going through the system.",
      insight: "If the system fails, people inside can still get out.",
      code: "inside",
      add: ["panel"],
      wire: ["panel-a"],
    },
  ],
};
