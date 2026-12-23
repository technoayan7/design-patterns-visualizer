import { expect, test, type Page } from "@playwright/test";
import { lessonUrl } from "../src/lib/site";
import { READABLE_ZOOM } from "../src/lib/camera";
import { LESSONS } from "../src/patterns/catalog";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  return errors;
}

// Tests shouldn't depend on Google being reachable; the page falls back to system fonts.
test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

/** Opens a lesson and waits for its player, which loads separately, so key presses aren't missed. */
async function openLesson(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
}

const counter = (page: Page) => page.locator("text=/step \\d+\\/\\d+/").first();

for (const pattern of LESSONS) {
  test(`${pattern.id}: plays to the end in both modes without errors`, async ({ page }) => {
    const errors = trackErrors(page);
    for (const anti of [false, true]) {
      await page.goto(`${lessonUrl(pattern.id)}${anti ? "?anti=1" : ""}`);
      await expect(page.getByRole("heading", { level: 1, name: pattern.name, exact: true })).toBeVisible();
      await expect(page.locator(".react-flow__node").first()).toBeVisible();
      const total = Number((await counter(page).textContent())?.match(/\/(\d+)/)?.[1]);
      expect(total).toBeGreaterThan(1);
      for (let i = 1; i < total; i++) await page.keyboard.press("ArrowRight");
      await expect(counter(page)).toHaveText(`step ${total}/${total}`);
    }
    expect(errors).toEqual([]);
  });
}

test("landing page: lists every lesson, opens one and comes back", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await expect(page).toHaveTitle(/^Software Design Visualizer/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch software design work");
  const listed = await page.locator("main section[id] a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  expect(listed.toSorted()).toEqual(LESSONS.map((l) => lessonUrl(l.id)).toSorted());

  await expect(page.getByRole("link", { name: "Start your first lesson" })).toHaveAttribute("href", lessonUrl("solid"));
  for (const [name, href] of [["Answer real questions", "/practice"], ["Take a mock interview", "/mock-interview"], ["Draw it, then defend it", "/draw"], ["What happens when you order food", "/journeys/food-order"], ["Fly inside a payment system", "/zoom"], ["Your map of software design", "/map"]]) {
    await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveAttribute("href", href);
  }

  await page.getByRole("link", { name: /^Load Balancer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Load Balancer", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("Load Balancer · Software Design Visualizer");
  await page.getByRole("link", { name: "Home: all lessons" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch software design work");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Load Balancer", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("landing page: the lesson plays by itself, and survives a crash", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  const demo = page.getByRole("figure", { name: /^A lesson you can try/ });
  await expect(demo.getByText("Six requests arrive at once")).toBeVisible();
  await expect(demo.locator(".react-flow__edge")).toHaveCount(4);
  await expect(demo.getByText("Round robin: 1 → 2 → 3")).toBeVisible({ timeout: 10_000 });

  await demo.getByRole("button", { name: /^Break it/ }).click();
  await expect(demo.getByText("server-2 crashes")).toBeVisible();
  await expect(demo.getByText("healthy servers 2 / 3")).toBeVisible({ timeout: 10_000 });
  await expect(demo.getByText("Traffic flows around the hole")).toBeVisible({ timeout: 10_000 });
  await demo.getByRole("button", { name: "Restart the server" }).click();
  await expect(demo.getByText("healthy servers 3 / 3")).toBeVisible();

  // The diagram is only a picture: the wheel scrolls the page, not the diagram.
  await demo.locator(".react-flow").hover({ force: true });
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("*")].some((el) => el.scrollTop > 100))).toBe(true);
  expect(errors).toEqual([]);
});

test("landing page: with reduced motion, the lesson waits until you play it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Play the animation" })).toBeVisible();
  await page.getByRole("button", { name: "Play the animation" }).click();
  await expect(page.getByRole("button", { name: "Pause the animation" })).toBeVisible();
});

test("landing page: still works when the playing lesson can't be loaded", async ({ page }) => {
  await page.route(/\/LiveLesson\.tsx/, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("The animation didn't load.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Start your first lesson" })).toBeVisible();
});

test("pages open even when the web fonts never arrive", async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", () => {}); // never answered
  await page.goto("/", { timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch software design work");
});

test("an unknown lesson link says that the page doesn't exist", async ({ page }) => {
  for (const id of ["nope", "constructor"]) {
    await page.goto(lessonUrl(id));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page doesn't exist");
  }
});

test("language tabs swap the listing and keep a highlighted line", async ({ page }) => {
  await openLesson(page, "/lessons/observer?step=3");
  for (const label of ["C++", "Go", "Python", "Rust", "Java"]) {
    await page.getByRole("tab", { name: label }).click();
    await expect(page.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: /jump to the step/ }).first()).toBeVisible();
  }
});

test("clicking a code line seeks to its step", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  await page.getByRole("button", { name: /jump to the step/ }).last().click();
  await expect(counter(page)).not.toHaveText(/^step 1\//);
});

test("split compare shows two stages with coupling scores", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  await page.keyboard.press("s");
  await expect(page.getByRole("application")).toHaveCount(2);
  await expect(page.getByText("With pattern", { exact: true })).toBeVisible();
  await expect(page.getByText("Without pattern", { exact: true })).toBeVisible();
});

test("quiz asks for the next receiver and scores the answer", async ({ page }) => {
  await openLesson(page, "/lessons/observer?step=2");
  await page.keyboard.press("q");
  await expect(page.getByText(/Which box gets/)).toBeVisible();
  // The canvas may still be fitting its view; a click mid-pan can miss, so retry until scored.
  await expect(async () => {
    await page.locator(".react-flow__node").first().click();
    await expect(page.getByText(/Correct!|It was/)).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByText("0/1").or(page.getByText("1/1"))).toBeVisible();
});

test("refactor walkthrough runs from anti-pattern to pattern", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  await page.keyboard.press("f");
  await expect(page.getByText(/Fixing it step by step ·/)).toBeVisible();
  await expect(page).toHaveURL(/mode=refactor/);
  const total = Number((await counter(page).textContent())?.match(/\/(\d+)/)?.[1]);
  for (let i = 1; i < total; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: /All fixed/ })).toBeVisible();
});

test("guide tab lists use/avoid and links to related patterns", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  await page.getByRole("tab", { name: "When to use" }).click();
  await expect(page.getByText("Use it when")).toBeVisible();
  await expect(page.getByText("Avoid it when")).toBeVisible();
  await page.getByRole("button", { name: /^Open Command/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Command", exact: true })).toBeVisible();
});

test("small screens get a menu sheet and a tabbed inspector", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await openLesson(page, "/lessons/strategy");
  await expect(page.getByRole("complementary", { name: "Lesson library" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open library" }).click();
  await page.getByRole("button", { name: "Observer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Observer", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "code" }).click();
  await expect(page.getByRole("tab", { name: "Rust" })).toBeVisible();
});

test("system-design track: switch tracks, lesson-specific code tabs and the interview card", async ({ page }) => {
  await openLesson(page, "/lessons/observer?lang=rust");
  await page.getByRole("tab", { name: /^HLD/ }).click();
  await page.getByRole("button", { name: /^Load Balancer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Load Balancer", exact: true })).toBeVisible();
  // Rust isn't shipped for this lesson: its tabs replace the LLD set and the first one is shown.
  await expect(page.getByRole("tab", { name: "nginx.conf" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Rust" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Java" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Live metrics")).toBeVisible();
  await page.getByRole("tab", { name: "Interview" }).click();
  await expect(page.getByText("Say this first (60 seconds)")).toBeVisible();
  await page.getByText("Isn't the load balancer itself a single point of failure?").click();
  await expect(page.getByText(/floating IP/)).toBeVisible();
});

test("scale-it-up walkthrough grows the naive setup into the final design", async ({ page }) => {
  await openLesson(page, "/lessons/load-balancer");
  await page.keyboard.press("f");
  await expect(page.getByText(/Building it up ·/)).toBeVisible();
  const total = Number((await counter(page).textContent())?.match(/\/(\d+)/)?.[1]);
  for (let i = 1; i < total; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: /Design complete/ })).toBeVisible();
});

test("case studies: listed under HLD, scale up from the naive design and link to their building blocks", async ({ page }) => {
  await openLesson(page, "/lessons/load-balancer");
  await page.getByRole("button", { name: /^Design a News Feed/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Design a News Feed", exact: true })).toBeVisible();
  await page.keyboard.press("f");
  await expect(page.getByText(/Building it up ·/)).toBeVisible();
  const total = Number((await counter(page).textContent())?.match(/\/(\d+)/)?.[1]);
  for (let i = 1; i < total; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: /Design complete: Design a News Feed/ })).toBeVisible();
  await page.getByRole("tab", { name: "When to use" }).click();
  await page.getByRole("button", { name: /^Open Queue vs Pub/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Queue vs Pub/ })).toBeVisible();
});

test("infra track: Docker layers show a 2.5D stack with cached and rebuilt layers", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  await page.getByRole("tab", { name: /^Infra/ }).click();
  await page.getByRole("button", { name: /^Docker Image Layers/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Docker Image Layers", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Dockerfile" })).toBeVisible();
  for (let i = 1; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("step 5/7");
  const stack = page.locator(".react-flow__node-stack");
  await expect(stack.getByText("rebuilt")).toHaveCount(1);
  await expect(stack.getByText("cached")).toHaveCount(3);
});

const zoomOf = (page: Page) => page.locator(".react-flow__viewport").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

test("big diagrams zoom in on each step, and can be shown whole", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLesson(page, "/lessons/url-shortener?step=2");
  await expect.poll(() => zoomOf(page)).toBeGreaterThanOrEqual(READABLE_ZOOM);

  // Every lit box of a later step comes into view by itself.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("step 6/10");
  for (const name of ["Link service", "Hot links"]) await expect(page.locator(".react-flow__node").getByText(name, { exact: true })).toBeInViewport({ ratio: 0.99 });

  await page.getByRole("button", { name: "Whole diagram" }).click();
  await expect.poll(() => zoomOf(page)).toBeLessThan(READABLE_ZOOM);
  await expect(page.locator(".react-flow__node").getByText("Browsers", { exact: true })).toBeInViewport({ ratio: 0.99 });
  await page.getByRole("button", { name: "Follow the steps" }).click();
  await expect.poll(() => zoomOf(page)).toBeGreaterThanOrEqual(READABLE_ZOOM);
});

test("text stays inside its box while the camera moves", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLesson(page, "/lessons/decorator");
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  const strayTexts = () =>
    page.locator(".react-flow__node").evaluateAll((nodes) =>
      nodes.flatMap((node) => {
        const box = node.getBoundingClientRect();
        return [...node.querySelectorAll("span")]
          .filter((span) => {
            const r = span.getBoundingClientRect();
            return r.width > 0 && (r.left < box.left - 8 || r.right > box.right + 8 || r.top < box.top - 8 || r.bottom > box.bottom + 8);
          })
          .map((span) => span.textContent);
      }),
    );
  await expect.poll(strayTexts).toEqual([]);
});

test("phones: the player fits, and other actions are named in a menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLesson(page, "/lessons/url-shortener?step=6");
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(0.6);
  const play = await page.getByRole("button", { name: "Play (Space)" }).boundingBox();
  expect(play?.width).toBeGreaterThan(36);
  for (const name of ["Reset (R)", "Step forward (→)", "Whole diagram", "More"]) await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Quiz", exact: true }).click();
  await expect(page.getByText(/Which box gets|Nothing is sent/)).toBeVisible();
});

test("the 'without it' note doesn't cover the switches", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLesson(page, "/lessons/observer?anti=1");
  await expect(page.getByText(/^Without it ·/)).toBeVisible();
  await page.getByRole("button", { name: "PhoneApp", exact: true }).click(); // fails if something is on top
  await expect(page).toHaveURL(/cfg=/);
});

/** Opens a lesson's Interview tab. */
async function openInterview(page: Page, id: string) {
  await openLesson(page, lessonUrl(id));
  await page.getByRole("tab", { name: "Interview" }).click();
  await expect(page.getByText("Say this first (60 seconds)")).toBeVisible();
}

test("interview questions are grouped by level, for design patterns too", async ({ page }) => {
  const errors = trackErrors(page);
  await openInterview(page, "observer");
  const levels = page.getByRole("region", { name: /questions$/ });
  await expect(levels).toHaveCount(3);
  for (const [i, name] of ["Beginner", "Experienced", "Senior / Staff"].entries()) {
    await expect(levels.nth(i).getByRole("heading")).toContainText(name);
    expect(await levels.nth(i).locator("summary").count()).toBeGreaterThan(0);
  }
  await page.getByText("What is the most common bug?").click();
  await expect(levels.nth(1).getByText("Forgetting to unsubscribe.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("hard words show their meaning with the keyboard", async ({ page }) => {
  await openInterview(page, "observer");
  await page.getByText("What is the most common bug?").click();
  const note = page.getByRole("tooltip");
  await page.keyboard.press("Tab"); // from the question to the first hard word in its answer
  await expect(page.getByRole("button", { name: "memory leak" })).toBeFocused();
  await expect(note).toContainText("never given back");
  await page.keyboard.press("Escape");
  await expect(note).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(note).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space"); // opens the note and doesn't start the animation
  await expect(note).toBeVisible();
  await expect(page.getByRole("button", { name: "Play (Space)" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(note).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("tapping a hard word shows its whole meaning, outside the small panel", async ({ page }) => {
    await openInterview(page, "capTheorem");
    await page.getByText("What does 'consistency' mean here?").tap();
    const word = page.getByRole("button", { name: "Linearizability" });
    const note = page.getByRole("tooltip");
    await word.tap();
    await expect(note).toContainText("only one copy of the data");
    await expect(note).toBeInViewport({ ratio: 1 });
    // Nothing is drawn on top of the note, and the page doesn't get wider.
    expect(await note.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.top + 3, r.bottom - 3].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await word.tap();
    await expect(note).toHaveCount(0);
    await word.tap();
    await page.getByText("Say this first (60 seconds)").evaluate((el) => el.scrollIntoView()); // scrolls the word away
    await expect(note).toHaveCount(0);
  });
});

test.describe("on a phone held sideways", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test("the diagram is beside the text, and the player covers neither it nor the switches", async ({ page }) => {
    await openLesson(page, "/lessons/url-shortener?step=6");
    await expect.poll(() => zoomOf(page)).toBeGreaterThan(0.5);
    const boxOf = async (name: string) => (await page.getByRole("button", { name }).first().boundingBox())!;
    const [switches, player] = [await boxOf("A link goes viral"), await boxOf("Go to step 1")];
    expect(player.y - (switches.y + switches.height)).toBeGreaterThan(150);
    const notes = (await page.getByRole("region", { name: "Lesson notes" }).boundingBox())!;
    expect(notes.x).toBeGreaterThan(400);
    await expect(page.getByRole("tab", { name: "Interview" })).toBeInViewport({ ratio: 0.99 });
  });

  test("the step bar is tall enough for a finger, and can be dragged", async ({ page }) => {
    await openLesson(page, "/lessons/observer");
    const step = (n: number) => page.getByRole("button", { name: `Go to step ${n}`, exact: true });
    expect((await step(1).boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await step(4).tap();
    await expect(counter(page)).toHaveText(/^step 4\//);
    await step(4).hover();
    await page.mouse.down();
    await step(7).hover();
    await page.mouse.up();
    await expect(counter(page)).toHaveText(/^step 7\//);
  });
});
