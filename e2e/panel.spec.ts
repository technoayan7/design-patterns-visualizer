import { expect, test, type Page } from "@playwright/test";

const panel = (page: Page) => page.getByRole("complementary", { name: "Code and explanation" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const boxOf = async (page: Page) => (await panel(page).boundingBox())!;

// A font that arrives late changes the height of the text while it is measured. Without it, the page uses the system fonts.
test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

async function open(page: Page, path = "/lessons/observer") {
  await page.goto(path);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
}

/** Whether the diagram's player can take the keyboard focus. */
const playerReachable = (page: Page) =>
  button(page, "Go to step 1").evaluate((el: HTMLElement) => {
    el.focus();
    const reached = document.activeElement === el;
    el.blur();
    return reached;
  });

async function drag(page: Page, name: string, dx: number, dy: number) {
  const box = (await page.getByRole("separator", { name }).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

test("the code panel can be dragged wider, stops in time, and remembers its size", async ({ page }) => {
  await open(page);
  const usual = (await boxOf(page)).width;
  await drag(page, "Resize the panel", -200, 0);
  const wider = (await boxOf(page)).width;
  expect(Math.abs(wider - usual - 200)).toBeLessThan(5);
  await page.reload();
  await expect.poll(async () => Math.round((await boxOf(page)).width)).toBe(Math.round(wider));

  // The diagram and the panel both keep enough room.
  await drag(page, "Resize the panel", -3000, 0);
  expect((await page.locator(".react-flow").boundingBox())!.width).toBeGreaterThan(330);
  await drag(page, "Resize the panel", 3000, 0);
  expect((await boxOf(page)).width).toBeGreaterThanOrEqual(319);
  await expect(page.getByRole("tab", { name: "Interview" })).toBeInViewport({ ratio: 0.99 });

  await page.getByRole("separator", { name: "Resize the panel" }).dblclick();
  await expect.poll(async () => (await boxOf(page)).width).toBe(usual);
});

test("the arrow keys resize the panel without changing the step", async ({ page }) => {
  await open(page);
  const usual = (await boxOf(page)).width;
  const edge = page.getByRole("separator", { name: "Resize the panel" });
  await edge.focus();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await boxOf(page)).width).toBeGreaterThan(usual + 20);
  await expect(page.getByText(/^step 1\//)).toBeVisible();
});

test("the line between the code and the explanation can be dragged", async ({ page }) => {
  await open(page);
  const notes = page.getByRole("region", { name: "Lesson notes" });
  const before = (await notes.boundingBox())!.height;
  await drag(page, "Resize the explanation", 0, 120);
  expect(Math.abs(before - 120 - (await notes.boundingBox())!.height)).toBeLessThan(5);
});

test("the panel can be minimized, and comes back with the same tab open", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Interview" }).click();
  await button(page, "Minimize the panel").click();
  await expect.poll(async () => (await boxOf(page)).width).toBeLessThan(60);
  await page.reload();
  await button(page, "Show the panel").click();
  await page.getByRole("tab", { name: "Interview" }).click();
  await page.keyboard.press("c");
  await expect(page.getByRole("region", { name: "Lesson notes" })).toHaveCount(0);
  await page.keyboard.press("c");
  await expect(page.getByRole("tab", { name: "Interview" })).toHaveAttribute("aria-selected", "true");
});

test("the panel moves to the other side of the diagram, and resizes from there", async ({ page }) => {
  await open(page);
  await button(page, "Move to the left side").click();
  const diagram = (await page.locator(".react-flow").boundingBox())!;
  const before = await boxOf(page);
  expect(before.x + before.width).toBeLessThanOrEqual(diagram.x + 1);
  await drag(page, "Resize the panel", 100, 0);
  expect((await boxOf(page)).width).toBeGreaterThan(before.width + 90);
});

test("the big view covers the diagram, still plays, and closes with Escape", async ({ page }) => {
  await open(page);
  await button(page, "Open big").click();
  const code = page.getByRole("tablist", { name: "Language" });
  const notes = page.getByRole("region", { name: "Lesson notes" });
  expect((await notes.boundingBox())!.x).toBeGreaterThan((await code.boundingBox())!.x); // side by side
  await button(page, "Next step").click();
  await expect(page.getByText(/^step 2\//)).toBeVisible();
  // The covered diagram can't be reached with the keyboard.
  expect(await playerReachable(page)).toBe(false);

  // Escape closes the search first, and the panel after that.
  await page.keyboard.press("/");
  await page.getByRole("textbox", { name: "Search lessons" }).fill("saga");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Close the big view")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button(page, "Open big")).toBeVisible();
  expect(await playerReachable(page)).toBe(true);
});

test("starting the quiz closes the big view, because its answers are in the diagram", async ({ page }) => {
  await open(page);
  await page.keyboard.press("e");
  await expect(button(page, "Close the big view")).toBeVisible();
  await page.keyboard.press("q");
  await expect(button(page, "Open big")).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the panel gets taller, folds down to its tabs, and opens big", async ({ page }) => {
    await open(page);
    const usual = (await boxOf(page)).height;
    await drag(page, "Resize the panel", 0, -120);
    expect(Math.abs((await boxOf(page)).height - usual - 120)).toBeLessThan(5);
    await button(page, "Minimize the panel").tap();
    await expect.poll(async () => (await boxOf(page)).height).toBeLessThan(60);
    await page.getByRole("tab", { name: "Code", exact: true }).tap(); // a tab opens it again
    await expect(page.getByRole("tablist", { name: "Language" })).toBeVisible();
    await button(page, "Open big").tap();
    expect(await playerReachable(page)).toBe(false);
    await button(page, "Close the big view").tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
