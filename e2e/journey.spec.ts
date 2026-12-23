import { expect, test, type Page } from "@playwright/test";
import { clockOf } from "../src/journey/foodOrder";

const URL = "/journeys/food-order";
test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const slider = (page: Page) => page.getByRole("slider", { name: "Place in the journey" });
const kitchen = (page: Page) => page.getByRole("switch", { name: "Kitchen power" });
const trackErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  return errors;
};

/** How much of the canvas is brighter than the night: nothing drawn gives 0. */
const light = (page: Page) =>
  page.locator("canvas[data-chapter]").evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 330) bright++;
    return bright / (data.length / 4);
  });

test("the journey plays by itself, and can be paused", async ({ page }) => {
  await page.goto(URL);
  await expect(page).toHaveTitle(/^What happens when you order food/);
  await expect(heading(page)).toHaveText("You tap Order");
  const time = async () => Number(await slider(page).inputValue());
  await expect.poll(time).toBeGreaterThan(0.5);
  await page.getByRole("button", { name: "Pause" }).click();
  const stopped = await time();
  await page.waitForTimeout(400);
  expect(await time()).toBe(stopped);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(time).toBeGreaterThan(stopped);
});

for (const off of [false, true]) {
  test(`every chapter shows its own words and picture, kitchen ${off ? "off" : "on"}`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(URL);
    if (off) {
      await kitchen(page).click();
      await expect(heading(page)).toHaveText("The kitchen goes dark");
      await expect(kitchen(page)).not.toBeChecked();
    }
    const clock = clockOf(off);
    for (const chapter of clock.chapters) {
      await slider(page).fill(String(clock.startOf(chapter.id) + chapter.seconds - 0.5));
      await expect(heading(page)).toHaveText(chapter.title);
      await expect.poll(() => light(page)).toBeGreaterThan(0.004);
    }
    expect(errors).toEqual([]);
  });
}

test("switching the kitchen off at the end shows that no order is lost", async ({ page }) => {
  await page.goto(URL);
  await slider(page).fill(String(clockOf(false).total));
  await page.getByRole("button", { name: "Switch the kitchen off" }).click();
  await expect(heading(page)).toHaveText("The kitchen goes dark");
  await slider(page).fill(String(clockOf(true).total));
  await expect(heading(page)).toHaveText("Nothing got lost");
  await kitchen(page).click();
  await expect(heading(page)).toHaveText("The kitchen takes the ticket");
});

test("buttons and keys go from part to part", async ({ page }) => {
  await page.goto(URL);
  await page.getByRole("button", { name: "Next part" }).click();
  await expect(heading(page)).toHaveText("The front door checks you");
  await expect(page.getByRole("link", { name: /Learn this idea: API Gateway/ })).toHaveAttribute("href", "/lessons/api-gateway");
  await page.getByRole("button", { name: "Previous part" }).click();
  await expect(heading(page)).toHaveText("You tap Order");
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press("ArrowRight");
  await expect(heading(page)).toHaveText("The front door checks you");
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await slider(page).focus();
  const before = Number(await slider(page).inputValue());
  await page.keyboard.press("ArrowRight");
  expect(Number(await slider(page).inputValue())).toBeCloseTo(before + 1, 1);
});

test("with less motion, nothing moves until you ask, and every part is a still picture", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(URL);
  await expect(page.getByRole("button", { name: /^(Play|Pause)$/ })).toHaveCount(0);
  const before = await slider(page).inputValue();
  await page.waitForTimeout(500);
  expect(await slider(page).inputValue()).toBe(before);
  await page.getByRole("button", { name: "Next part" }).click();
  await expect(heading(page)).toHaveText("The front door checks you");
  await expect.poll(() => light(page)).toBeGreaterThan(0.004);
});

for (const [name, width, height] of [["a phone", 360, 640], ["a sideways phone", 740, 360], ["a small laptop", 1024, 600]] as const) {
  test(`on ${name}, all words and controls fit`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(URL);
    for (const off of [false, true]) {
      if (off) await kitchen(page).click();
      const clock = clockOf(off);
      for (const chapter of clock.chapters) {
        await slider(page).fill(String(clock.startOf(chapter.id) + 1));
        await expect(heading(page)).toHaveText(chapter.title);
        await expect(heading(page)).toBeInViewport({ ratio: 1 });
        const bottom = await page.getByRole("region", { name: "What happens" }).evaluate((el) => Math.max(...[...el.querySelectorAll("p, a, button")].map((e) => e.getBoundingClientRect().bottom)));
        const bar = (await slider(page).boundingBox())!;
        expect(bottom, chapter.id).toBeLessThanOrEqual(bar.y + 12);
      }
    }
    await expect(kitchen(page)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
