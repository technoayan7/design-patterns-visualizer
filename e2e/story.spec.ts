import { expect, test, type Page } from "@playwright/test";
import { LATER } from "../src/story/chargedTwice";

const URL = "/stories/charged-twice";
test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).click();
const trackErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  return errors;
};

/** From the first guess to the last question. Skips the waiting. */
async function solve(page: Page) {
  await press(page, "₹2,000");
  await press(page, "Skip to the end");
  await expect(page.getByText("But the bank took ₹4,000.")).toBeVisible();
  await press(page, "Find the problem");
  await press(page, "The bank");
  await expect(page.getByText(/did what it was told/)).toBeVisible();
  await press(page, "The payment service");
  await press(page, "Look inside");
  await press(page, "Let the phone ask only once");
  await expect(page.getByRole("button", { name: "Try it again" })).toHaveCount(0);
  await press(page, "Remember every payment number");
  await expect(page.getByText("if number in answers:")).toBeVisible();
  await press(page, "Try it again");
  await press(page, "Skip to the end");
  await expect(page.getByText("Asha pays ₹2,000, once.")).toBeVisible();
  await press(page, "Explain it yourself");
  await page.getByRole("textbox", { name: /nobody pays twice/ }).fill("Every payment has a number.");
  await press(page, "Compare with a good answer");
  await press(page, "One last question");
  await press(page, "Show the answer");
}

test("the 3D story: guess, find, fix, explain, and get the question back later", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(URL);
  await expect(heading(page)).toHaveText("Charged twice");
  await expect(page.locator("[data-city=ready] canvas")).toHaveCount(1);
  await solve(page);
  await expect(page.locator('[data-label="bank"]')).toContainText("took ₹2,000");
  await press(page, "Ask me again later");
  await expect(heading(page)).toHaveText("You solved it");
  await expect(page.getByText(/comes back in\s+Practice\s+tomorrow/)).toBeVisible();
  const saved = await page.evaluate(() => [localStorage.getItem("dpv-answers"), localStorage.getItem("dpv-progress")]);
  expect(Object.keys(JSON.parse(saved[0]!))).toEqual([`${LATER.lesson}: ${LATER.question}`]);
  expect(Object.keys(JSON.parse(saved[1]!).memory)).toEqual([LATER.lesson]);
  await press(page, "Play again");
  await expect(heading(page)).toHaveText("Charged twice");
  await expect(page.locator('[data-label="bank"]')).toContainText("took ₹0");
  expect(errors).toEqual([]);
});

test("the messages play by themselves, and the money arrives with them", async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator("[data-city=ready]")).toHaveCount(1);
  await press(page, "₹4,000");
  await expect(page.locator('[data-label="bank"]')).toContainText("took ₹2,000", { timeout: 10_000 });
  await expect(page.locator('[data-label="bank"]')).toContainText("took ₹4,000", { timeout: 25_000 });
  await expect(page.getByText("You were right: the bank took ₹4,000.")).toBeVisible({ timeout: 10_000 });
});

test("a building can be picked in the picture", async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator("[data-city=ready]")).toHaveCount(1);
  await press(page, "₹2,000");
  await press(page, "Skip to the end");
  await press(page, "Find the problem");
  const label = (await page.locator('[data-label="service"]').boundingBox())!;
  await page.mouse.click(label.x + label.width / 2, label.y + label.height + 50);
  await expect(page.getByRole("button", { name: "Look inside" })).toBeVisible();
});

test("with less motion, the simple view tells the same story without loading 3D", async ({ page }) => {
  const files: string[] = [];
  page.on("request", (r) => files.push(r.url()));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(URL);
  await expect(page.locator("[data-flat]")).toBeVisible();
  await solve(page);
  await press(page, "I knew it");
  await expect(page.getByText(/comes back in\s+Practice\s+in 7 days/)).toBeVisible();
  expect(files.filter((f) => /three|story\/city/.test(f))).toEqual([]);
});

test("without WebGL, the simple view takes over", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(URL);
  await expect(page.locator("[data-flat]")).toBeVisible();
  await press(page, "₹2,000");
  await press(page, "Skip to the end");
  await expect(page.getByRole("button", { name: "Find the problem" })).toBeVisible();
});

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 812 }, { width: 812, height: 375 }]) {
  test(`labels never cover each other at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(URL);
    await expect(page.locator("[data-city=ready]")).toHaveCount(1);
    const clashes = () =>
      page.locator("[data-label]").evaluateAll((all) => {
        const seen = all.filter((el) => getComputedStyle(el).opacity === "1").map((el) => ({ id: el.getAttribute("data-label"), box: el.getBoundingClientRect() }));
        return seen.flatMap((a, i) => seen.slice(i + 1).filter((b) => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom).map((b) => `${a.id}/${b.id}`));
      });
    const shown = (id: string) => expect(page.locator(`[data-label="${id}"]`)).toHaveCSS("opacity", "1");
    await shown("bank");
    await expect.poll(clashes).toEqual([]);
    await press(page, "₹2,000");
    await press(page, "Skip to the end");
    await expect(page.getByRole("button", { name: "Find the problem" })).toBeInViewport();
    await expect.poll(clashes).toEqual([]);
    await press(page, "Find the problem");
    await press(page, "The payment service");
    await press(page, "Look inside");
    await shown("check");
    await expect.poll(clashes).toEqual([]);
  });
}
