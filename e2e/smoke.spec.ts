import { expect, test, type Page } from "@playwright/test";
import { PATTERNS } from "../src/patterns/index";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  return errors;
}

const counter = (page: Page) => page.locator("text=/step \\d+\\/\\d+/").first();

for (const pattern of PATTERNS) {
  test(`${pattern.id}: plays to the end in both modes without errors`, async ({ page }) => {
    const errors = trackErrors(page);
    for (const anti of [false, true]) {
      await page.goto(`/?p=${pattern.id}${anti ? "&anti=1" : ""}`);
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

test("language tabs swap the listing and keep a highlighted line", async ({ page }) => {
  await page.goto("/?p=observer&step=3");
  for (const label of ["C++", "Go", "Python", "Rust", "Java"]) {
    await page.getByRole("tab", { name: label }).click();
    await expect(page.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: /jump to the step/ }).first()).toBeVisible();
  }
});

test("clicking a code line seeks to its step", async ({ page }) => {
  await page.goto("/?p=observer");
  await page.getByRole("button", { name: /jump to the step/ }).last().click();
  await expect(counter(page)).not.toHaveText(/^step 1\//);
});

test("split compare shows two stages with coupling scores", async ({ page }) => {
  await page.goto("/?p=observer");
  await page.keyboard.press("s");
  await expect(page.getByRole("application")).toHaveCount(2);
  await expect(page.getByText("With pattern", { exact: true })).toBeVisible();
  await expect(page.getByText("Without pattern", { exact: true })).toBeVisible();
});

test("quiz asks for the next receiver and scores the answer", async ({ page }) => {
  await page.goto("/?p=observer&step=2");
  await page.keyboard.press("q");
  await expect(page.getByText(/Which node receives/)).toBeVisible();
  await page.locator(".react-flow__node").first().click();
  await expect(page.getByText(/Correct!|It was/)).toBeVisible();
  await expect(page.getByText("0/1").or(page.getByText("1/1"))).toBeVisible();
});

test("refactor walkthrough runs from anti-pattern to pattern", async ({ page }) => {
  await page.goto("/?p=observer");
  await page.keyboard.press("f");
  await expect(page.getByText(/Refactoring ·/)).toBeVisible();
  await expect(page).toHaveURL(/mode=refactor/);
  const total = Number((await counter(page).textContent())?.match(/\/(\d+)/)?.[1]);
  for (let i = 1; i < total; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: /Refactor complete/ })).toBeVisible();
});

test("guide tab lists use/avoid and links to related patterns", async ({ page }) => {
  await page.goto("/?p=observer");
  await page.getByRole("tab", { name: "When to use" }).click();
  await expect(page.getByText("Use it when")).toBeVisible();
  await expect(page.getByText("Avoid it when")).toBeVisible();
  await page.getByRole("button", { name: /^Open Command/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Command", exact: true })).toBeVisible();
});

test("small screens get a menu sheet and a tabbed inspector", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await page.goto("/?p=strategy");
  await expect(page.getByRole("complementary", { name: "Pattern library" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open pattern library" }).click();
  await page.getByRole("button", { name: "Observer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Observer", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "code" }).click();
  await expect(page.getByRole("tab", { name: "Rust" })).toBeVisible();
});
