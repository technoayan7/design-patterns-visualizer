import { expect, test } from "@playwright/test";
import { COURSES, topicsOf } from "../src/courses/catalog";

test("courses: a topic has a diagram, a question and a tick that stays", async ({ page }) => {
  await page.goto("/courses");
  await page.getByRole("link", { name: /^Redis/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Redis");
  const topic = page.getByRole("article", { name: /What Redis is/ });

  const diagram = topic.getByRole("figure", { name: "Diagram: What Redis is" });
  await expect(diagram.locator(".react-flow__node")).toHaveCount(3);
  await diagram.getByRole("button", { name: "Next step" }).click();
  await expect(diagram.getByText("Keep a copy")).toBeVisible();
  await diagram.getByRole("button", { name: "Next step" }).click();
  await expect(diagram.getByRole("button", { name: "Next step" })).toBeDisabled();
  await diagram.getByRole("button", { name: "Play again" }).click();
  await expect(diagram.getByText("First time: Redis doesn't have it")).toBeVisible();

  const answer = topic.getByText(/the shop gets slower for a while/);
  await expect(answer).toBeHidden();
  await topic.getByText("Everything in Redis is lost. What happens to your shop?").click();
  await expect(answer).toBeVisible();

  await topic.getByRole("button", { name: "I know this" }).click();
  await expect(page.getByText("19 topics, 1 done")).toBeVisible();
  await page.goto("/courses");
  await expect(page.getByRole("link", { name: /^Redis/ })).toContainText("1 of 19 topics done");
});

test("courses: search finds a topic and jumps to it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("/");
  await page.keyboard.type("sentinel");
  await page.getByRole("dialog").getByRole("link", { name: /Sentinel/ }).click();
  await expect(page).toHaveURL(/\/courses\/redis#sentinel$/);
  await expect(page.getByRole("heading", { name: /Sentinel/ })).toBeInViewport();
});

for (const course of COURSES) {
  test(`courses: every topic of ${course.name} opens, fits and has no errors`, async ({ page }) => {
    test.slow(); // up to 11 diagrams, each played to its end
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`/courses/${course.id}`);
    await expect(page.getByRole("article")).toHaveCount(topicsOf(course).length);
    for (const diagram of await page.getByRole("figure").all()) {
      await diagram.scrollIntoViewIfNeeded();
      await expect(diagram.locator(".react-flow__node").first()).toBeVisible();
      // Boxes that come later must fit too.
      const next = diagram.getByRole("button", { name: "Next step" });
      while (await next.isEnabled()) await next.click();
      await expect(async () => {
        const outside = await diagram.evaluate((figure) => {
          const frame = figure.querySelector(".react-flow")!.getBoundingClientRect();
          const boxes = [...figure.querySelectorAll(".react-flow__node")].map((box) => box.getBoundingClientRect());
          return boxes.filter((b) => b.left < frame.left || b.right > frame.right || b.top < frame.top || b.bottom > frame.bottom).length;
        });
        expect(outside, await diagram.getAttribute("aria-label") ?? "").toBe(0);
      }).toPass({ timeout: 3000 });
    }
    // On a small phone, nothing pushes the page wider.
    await page.setViewportSize({ width: 340, height: 700 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(340);
    expect(errors).toEqual([]);
  });
}
