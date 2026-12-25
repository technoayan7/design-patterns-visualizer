import { expect, test, type Page } from "@playwright/test";
import { PATHS, getPath, lessonsOf } from "../src/lib/paths";
import { lessonInfo } from "../src/patterns/catalog";

test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const search = (page: Page) => page.getByRole("dialog", { name: "Search lessons" });

test("roadmap: every path lists its lessons in order, with one line per lesson", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  await page.goto("/roadmap");
  await expect(heading(page)).toHaveText("Your roadmap");
  for (const { id, name } of PATHS) {
    await page.getByRole("button", { name, exact: false }).first().click();
    await expect(page).toHaveURL(new RegExp(`path=${id}`));
    const ids = lessonsOf(getPath(id));
    await expect(page.locator("[data-topic] a")).toHaveText(ids.map((l) => lessonInfo(l).name));
    // Every line ends at the side of its own card.
    const gaps = () =>
      page.locator("#path").evaluate((root) => {
        const ends = [...root.querySelectorAll("svg g > circle")].map((c) => c.getBoundingClientRect());
        return [...root.querySelectorAll("[data-topic]")].map((card, i) => {
          const c = card.getBoundingClientRect();
          const e = ends[i];
          if (!e) return Infinity;
          const x = e.x + e.width / 2;
          return Math.max(Math.min(Math.abs(x - c.left), Math.abs(x - c.right)), Math.abs(e.y + e.height / 2 - (c.top + c.height / 2)));
        });
      });
    await expect.poll(async () => Math.max(...(await gaps()))).toBeLessThan(2);
  }
  expect(errors).toEqual([]);
});

test("roadmap: a tick is saved and moves the next lesson on", async ({ page }) => {
  await page.goto("/roadmap?path=junior#path");
  await expect(page.getByRole("link", { name: "Start: SOLID Principles" })).toBeVisible();
  await page.getByRole("button", { name: "Mark SOLID Principles as done" }).click();
  await expect(page.getByRole("link", { name: "Next: Strategy" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Mark SOLID Principles as done" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Next: Strategy/ })).toBeVisible();
  await page.goto("/roadmap");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Clear all ticks" }).click();
  await expect(page.getByRole("link", { name: "Start: SOLID Principles" })).toBeVisible();
});

test("roadmap: the software cycle plays, and stops on the stage you pick", async ({ page }) => {
  await page.goto("/roadmap");
  await page.getByRole("button", { name: "Stage 5: Release" }).click();
  const cycle = page.locator("#cycle");
  await expect(cycle.getByRole("heading", { name: /Release/ })).toBeVisible();
  await expect(cycle.getByRole("link", { name: "Rolling Updates" })).toBeVisible();
  await expect(cycle.getByRole("button", { name: "Play the cycle" })).toBeVisible();
});

test("a finished lesson gets a tick, and offers the next one of the path", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /^First job/ }).click(); // follow this path
  await expect(heading(page)).toHaveText("Your roadmap");
  await page.goto("/lessons/solid?step=2");
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/step=3/);

  // Left half way: the home page offers to go on from there.
  await page.goto("/");
  await page.getByRole("link", { name: /^Continue: SOLID Principles Step 3 of/ }).click();
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await expect(page).toHaveURL(/\/lessons\/solid\?step=3/);
  const next = page.getByRole("button", { name: /^Lesson done\. Next: Strategy/ });
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await next.click();
  await expect(heading(page)).toHaveText("Strategy");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^SOLID Principles Done/ })).toBeVisible();
});

test("opening a shared link to the last step doesn't count as finished", async ({ page }) => {
  await page.goto("/lessons/solid?step=99");
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^(Continue|Next):/ })).toHaveCount(0);
});

test("search: opens with a key, finds a lesson and opens it", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page)).toBeVisible();
  await page.keyboard.press("/");
  await page.keyboard.type("jwt");
  await expect(search(page).getByRole("link")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Login & Tokens");
});

test("search inside a lesson doesn't trigger the lesson's own keys", async ({ page }) => {
  await page.goto("/lessons/observer?step=3");
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("star qaf zz"); // s, t, a, r, q and f are shortcuts
  await expect(search(page).getByText(/Nothing matches/)).toBeVisible();
  await search(page).getByRole("textbox").fill("cache");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const second = search(page).getByRole("link").nth(1);
  await expect(second).toBeFocused();
  await expect(page).toHaveURL(/\/lessons\/observer\?step=3/);
  await page.keyboard.press("Escape");
  await expect(search(page)).toBeHidden();
  await expect(heading(page)).toHaveText("Observer");
});

test("practice: shows the answer when asked, and counts what you knew", async ({ page }) => {
  await page.goto("/practice?path=staff");
  await expect(page.getByRole("button", { name: "Senior / Staff" })).toHaveAttribute("aria-pressed", "true");
  const question = page.getByRole("heading", { level: 2 });
  const first = await question.textContent();
  await expect(page.getByRole("link", { name: "Open the lesson" })).toHaveCount(0);
  await page.getByRole("button", { name: "Show the answer" }).click();
  await expect(page.getByRole("link", { name: "Open the lesson" })).toBeVisible();
  await page.getByRole("button", { name: "I knew it" }).click();
  await expect(page.getByText("1 answered, 1 you knew")).toBeVisible();
  await expect(question).not.toHaveText(first!);
  await page.getByRole("button", { name: "Show the answer" }).click();
  await page.getByRole("button", { name: "Ask me again later" }).click();
  await expect(page.getByText("2 answered, 1 you knew")).toBeVisible();
  await page.getByRole("button", { name: "Beginner" }).click();
  await expect(page.getByText(/answered/)).toHaveCount(0);
});

for (const url of ["/", "/roadmap?path=all", "/practice", "/mock-interview", "/draw?lesson=paymentSystem", "/journeys/food-order", "/zoom", "/map", "/map?at=saga", "/courses", "/courses/redis"]) {
  test(`fits on a small phone: ${url}`, async ({ page }) => {
    await page.setViewportSize({ width: 340, height: 700 });
    await page.goto(url);
    await expect(heading(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
