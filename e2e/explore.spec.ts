import { expect, test, type Page } from "@playwright/test";
import { designOf, pairOf } from "../src/lib/draw";
import { CHALLENGES } from "../src/patterns/challenges";
import { LESSONS } from "../src/patterns/catalog";
import { urlShortener } from "../src/patterns/urlShortener";
import { paymentWorld } from "../src/zoom/payment";

test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const trackErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  return errors;
};

test("zoom: from the system into a room, into its code, and back out", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/zoom");
  await expect(heading(page)).toHaveText("Go inside a payment system");
  await page.getByRole("button", { name: /^Zoom into Payment service/ }).click();
  await expect(heading(page)).toHaveText("One payment, one state at a time");
  await expect(page).toHaveURL(/\/zoom\?in=api$/);
  await expect(page.locator(".react-flow")).toHaveCount(1); // the flight is over
  await page.getByRole("region", { name: "What you see" }).getByRole("button", { name: "Zoom into the code" }).click();
  await expect(page).toHaveURL(/in=api&code=1/);
  await expect(page.getByText("class Payment")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("class Payment")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(heading(page)).toHaveText("Go inside a payment system");
  await expect(page.getByRole("button", { name: /One payment, one state at a time \(visited\)/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("zoom: every room opens from its own link, and all its boxes are on screen", async ({ page }) => {
  for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(size);
    for (const room of paymentWorld.rooms) {
      await page.goto(`/zoom?in=${room.box}`);
      await expect(heading(page)).toHaveText(room.title);
      await expect(page.locator(".react-flow__node")).toHaveCount(room.steps[0].nodes.length);
      const outside = () =>
        page.locator(".react-flow").evaluate((stage) => {
          const s = stage.getBoundingClientRect();
          return [...stage.querySelectorAll(".react-flow__node")].filter((n) => {
            const r = n.getBoundingClientRect();
            return r.left < s.left || r.right > s.right || r.top < s.top || r.bottom > s.bottom;
          }).length;
        });
      await expect.poll(outside, room.title).toBe(0);
    }
  }
});

const star = (page: Page, id: string) => page.locator(`[data-star="${id}"]`);

test("map: a lesson lights up, fades, and asks for a review", async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    if (localStorage.getItem("dpv-progress")) return;
    const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
    localStorage.setItem("dpv-progress", JSON.stringify({ memory: { saga: { day: today - 9, times: 1 }, state: { day: today, times: 1 } } }));
  });
  await page.goto("/map");
  await expect(page.locator("[data-star]")).toHaveCount(LESSONS.length);
  await expect(star(page, "saga")).toHaveAttribute("data-state", "due");
  await expect(star(page, "state")).toHaveAttribute("data-state", "lit");
  await expect(star(page, "observer")).toHaveAttribute("data-state", "off");
  await expect(page.getByText("2 of 101 lights on, 1 to review")).toBeVisible();
  await expect(page.getByRole("link", { name: "Review Saga" })).toHaveAttribute("href", "/lessons/saga");

  await star(page, "observer").click();
  await expect(heading(page)).toHaveText("Observer");
  await expect(page).toHaveURL(/\/map\?at=observer/);
  await page.getByRole("button", { name: "I know this" }).click();
  await expect(star(page, "observer")).toHaveAttribute("data-state", "lit");
  await expect(page.getByText("You learned this today. Its light lasts 7 days more.")).toBeVisible();
  await page.getByRole("region", { name: "About the map" }).getByRole("button", { name: /^Mediator/ }).click(); // from its list of links
  await expect(heading(page)).toHaveText("Mediator");
  await page.keyboard.press("Escape");
  await expect(page.getByText("3 of 101 lights on, 1 to review")).toBeVisible();

  // Playing the lesson to the end is a review, and it now stays longer.
  await page.goto("/lessons/saga?step=2");
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  for (let i = 0; i < 14; i++) await page.keyboard.press("ArrowRight");
  await page.goto("/map?at=saga");
  await expect(page.getByText("You learned this today. Its light lasts 30 days more.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("map: a goal numbers its lessons, and is the same goal on the roadmap", async ({ page }) => {
  await page.goto("/map");
  await page.getByRole("radio", { name: "Docker, Kubernetes and the cloud" }).check();
  await expect(star(page, "containerVsVm")).toHaveAccessibleName("Containers vs Virtual Machines, not learned yet, number 1 on your path");
  await expect(page.locator("[data-star]", { hasText: /^\d/ })).toHaveCount(25);
  await page.goto("/roadmap");
  await expect(page.getByRole("button", { name: /^Docker, Kubernetes and the cloud/ })).toHaveAttribute("aria-pressed", "true");
});

test("map: on a phone, tapping a star flies to it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/map");
  const size = async () => (await star(page, "saga").boundingBox())!.width;
  await expect.poll(size).toBeGreaterThan(20);
  const before = await size();
  await star(page, "saga").click();
  await expect(heading(page)).toHaveText("Saga");
  await expect.poll(size).toBeGreaterThan(before * 1.2);
  await expect(star(page, "saga")).toBeInViewport();
});

test("diagrams are at night in every theme, and the page around them is not", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const back = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  for (const path of ["/map", "/zoom", "/lessons/observer", "/draw?lesson=urlShortener"]) {
    await page.goto(path);
    await expect(page.locator(".night .react-flow")).toHaveCount(1);
    expect(await back(".night")).toBe("rgb(7, 11, 22)");
    expect(await back("html")).toBe("rgb(244, 244, 245)");
  }
});

/** Draws the given boxes and lines on the board. */
async function draw(page: Page, boxes: string[], pairs: string[]) {
  const design = designOf(urlShortener);
  const box = (id: string) => design.boxes.find((b) => b.id === id)!;
  const tray = page.getByRole("region", { name: "Boxes to choose from" });
  for (const id of boxes) await tray.getByRole("button", { name: new RegExp(`^${box(id).title}( ${box(id).caption.split(" ")[0]}|$)`) }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(boxes.length);
  for (const pair of pairs) for (const id of pair.split(" ~ ")) await page.locator(`.react-flow__node[data-id="${id}"] button`).click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(pairs.length);
}

const badDays = CHALLENGES.urlShortener!;

test("defend: the lesson's design runs, and survives every bad day", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/draw?lesson=urlShortener");
  const design = designOf(urlShortener);
  await draw(page, design.boxes.map((b) => b.id), design.lines.map((l) => pairOf(l.from, l.to)));
  await page.getByRole("button", { name: "Run my design" }).click();
  await expect(page.getByRole("heading", { name: "Everything works" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Now break it" }).click();
  for (const { event, answers } of badDays) {
    await expect(page.getByRole("heading", { name: event })).toBeFocused();
    await page.getByRole("button", { name: answers[0] }).click();
    await expect(page.getByText("Your design survives")).toBeVisible();
    await page.getByRole("button", { name: /^(Next bad day|See how you did)/ }).click();
  }
  await expect(page.getByRole("heading", { name: "Your design survived 3 of 3 bad days" })).toBeVisible();
  await expect(page.getByText("You knew 3 of 3 answers.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Mock interview" }).last()).toHaveAttribute("href", "/mock-interview?lesson=urlShortener");
  expect(errors).toEqual([]);
});

test("defend: a drawing with gaps stops there, breaks, and can be fixed", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/draw?lesson=urlShortener");
  await draw(page, ["users", "api", "db", "ids"], ["api ~ users", "api ~ db"]);
  await page.getByRole("button", { name: "Run my design" }).click();
  await expect(page.getByText("It stops here: there's no line from “Link service” to “Counter”.")).toBeVisible();
  await page.getByRole("button", { name: "Skip to the result" }).click();
  await expect(page.getByText("your drawing has no box “Hot links”").first()).toBeVisible();
  await page.getByRole("button", { name: "Now break it" }).click();
  await page.getByRole("button", { name: badDays[0].answers[1] }).click();
  await expect(page.getByText("Not quite.")).toBeVisible();
  await expect(page.getByText("Your design breaks")).toBeVisible();
  await page.getByRole("button", { name: "Next bad day" }).click();
  // The question isn't hidden behind the drawing, which stays at the top.
  const title = page.getByRole("heading", { name: badDays[1].event });
  const gap = async () => (await title.boundingBox())!.y - (await page.locator(".react-flow").boundingBox().then((b) => b!.y + b!.height));
  await expect.poll(gap).toBeGreaterThan(0);
  await expect(title).toBeInViewport();
  for (const { answers } of badDays.slice(1)) {
    await page.getByRole("button", { name: answers[0] }).click();
    await page.getByRole("button", { name: /^(Next bad day|See how you did)/ }).click();
  }
  await expect(page.getByRole("heading", { name: "Your design survived 0 of 3 bad days" })).toBeVisible();
  await page.getByRole("button", { name: "Change my drawing" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
});
