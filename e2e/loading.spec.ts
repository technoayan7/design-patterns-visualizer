import { expect, test, type Page } from "@playwright/test";
import { LESSONS } from "../src/patterns/catalog";

test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

const IDS = new Set<string>(LESSONS.map((l) => l.id));
const lessonFile = (id: string) => new RegExp(`/src/patterns/${id}\\.ts`);
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

/** Ids of the lessons the page has downloaded so far. */
function trackLessons(page: Page): Set<string> {
  const seen = new Set<string>();
  page.on("request", (r) => {
    const id = r.url().match(/\/src\/patterns\/(\w+)\.ts/)?.[1];
    if (id && IDS.has(id)) seen.add(id);
  });
  return seen;
}

test("a lesson downloads only when it is opened", async ({ page }) => {
  const seen = trackLessons(page);
  await page.goto("/", { waitUntil: "networkidle" });
  expect([...seen]).toEqual(["urlShortener"]); // the animation at the top of the page
  await page.goto("/lessons/observer", { waitUntil: "networkidle" });
  expect([...seen]).toEqual(["urlShortener", "observer"]);
  await page.keyboard.press("ArrowDown");
  await expect(heading(page)).toHaveText("Strategy");
  expect([...seen]).toEqual(["urlShortener", "observer", "strategy"]);
});

test("the last lesson picked wins, even if an earlier one arrives later", async ({ page }) => {
  await page.route(lessonFile("strategy"), async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.goto("/lessons/observer");
  await expect(heading(page)).toHaveText("Observer");
  await page.keyboard.press("ArrowDown"); // Strategy, slow
  await page.keyboard.press("ArrowDown"); // Command
  await expect(heading(page)).toHaveText("Command");
  await page.waitForTimeout(1000);
  await expect(heading(page)).toHaveText("Command");
});

test("settings are kept while you visit another lesson", async ({ page }) => {
  await page.goto("/lessons/solid");
  const chip = page.getByRole("switch", { name: "Pay by gift card" }).or(page.getByRole("button", { name: "Pay by gift card" }));
  await chip.click();
  await expect(page).toHaveURL(/cfg=/);
  const { searchParams } = new URL(page.url());
  await page.keyboard.press("ArrowDown");
  await expect(heading(page)).toHaveText("Factory Method");
  await page.keyboard.press("ArrowUp");
  await expect(heading(page)).toHaveText("SOLID Principles");
  await expect.poll(() => new URL(page.url()).searchParams.get("cfg")).toBe(searchParams.get("cfg"));
});

test("a lesson that can't load shows an error page, and reload opens it", async ({ page }) => {
  await page.route(lessonFile("strategy"), (route) => route.abort());
  await page.goto("/lessons/strategy");
  await expect(heading(page)).toHaveText("Something went wrong");

  // The same when switching from another lesson: reload goes to the one that was picked.
  await page.goto("/lessons/observer");
  await expect(heading(page)).toHaveText("Observer");
  await page.keyboard.press("ArrowDown");
  await expect(heading(page)).toHaveText("Something went wrong");
  await page.unroute(lessonFile("strategy"));
  await page.getByRole("button", { name: "Reload the page" }).click();
  await expect(heading(page)).toHaveText("Strategy");
});

test("the error page leads back to all lessons", async ({ page }) => {
  await page.route(lessonFile("strategy"), (route) => route.abort());
  await page.goto("/lessons/strategy");
  await page.getByRole("link", { name: "See all lessons" }).click();
  await expect(heading(page)).toHaveText("Watch software design work");
});

test("code that can't load says so, and the lesson still plays", async ({ page }) => {
  await page.route(/\/src\/patterns\/snippets\/observer\.ts/, (route) => route.abort());
  await page.goto("/lessons/observer");
  await expect(page.getByText(/The code didn't load/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/step 2\/\d+/).first()).toBeVisible();
});
