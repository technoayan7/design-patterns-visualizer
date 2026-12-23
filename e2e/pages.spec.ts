import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" })));

test("a page's title, description and picture are in its HTML, before any script runs", async ({ request }) => {
  const html = async (path: string) => (await request.get(path, { headers: { accept: "text/html" } })).text();
  const lesson = await html("/lessons/url-shortener");
  expect(lesson).toContain("<title>Design a URL Shortener · Software Design Visualizer</title>");
  expect(lesson).toContain("/og/url-shortener.jpg");
  expect(await html("/mock-interview")).toContain("<title>Mock interview · Software Design Visualizer</title>");
  const picture = await request.get("/og/url-shortener.jpg");
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
});

test("old links still open the right page, at the right step", async ({ page }) => {
  await page.goto("/?p=urlShortener&step=3&lang=python");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Design a URL Shortener");
  await expect(page).toHaveURL(/\/lessons\/url-shortener\?step=3&lang=python/);
  await page.goto("/?view=roadmap&path=junior#path");
  await expect(page).toHaveURL(/\/roadmap\?path=junior#path/);
  await expect(page.getByRole("button", { name: /^First job/ })).toHaveAttribute("aria-pressed", "true");
});

test("an unknown address says so, and leads back", async ({ page }) => {
  await page.goto("/lessons/nothing-here");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page doesn't exist");
  await page.getByRole("link", { name: "See all lessons" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch software design work");
});
