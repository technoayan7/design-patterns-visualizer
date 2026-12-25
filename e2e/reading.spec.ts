import { expect, test, type Page } from "@playwright/test";
import { lessonUrl } from "../src/lib/site";
import { LESSONS } from "../src/patterns/catalog";
import { ANTI_COLOR, CATEGORY_META, TONE_COLOR, ink } from "../src/lib/theme";
import { THEMES } from "../src/lib/themeMode";

async function openLesson(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
}
const lesson = (page: Page) => new URL(page.url()).pathname.replace("/lessons/", "");
const step = (page: Page) => new URL(page.url()).searchParams.get("step");
const playButton = (page: Page) => page.getByRole("button", { name: "Play (Space)" });
const pauseButton = (page: Page) => page.getByRole("button", { name: "Pause (Space)" });

test("auto-play waits long enough to read a step", async ({ page }) => {
  await page.clock.install();
  await openLesson(page, "/lessons/observer?step=2");
  await page.clock.runFor(1000);
  await playButton(page).click();
  await page.clock.runFor(4000);
  expect(step(page)).toBe("2");
  await page.clock.runFor(16000);
  await expect.poll(() => Number(step(page))).toBeGreaterThan(2);
});

test("arrow keys scroll the notes and don't leave the lesson", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  await page.getByRole("tab", { name: "Interview" }).click();
  await page.getByText("Say this first (60 seconds)").click();
  await page.keyboard.press("ArrowDown");
  await page.getByText("What is the most common bug?").click();
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  expect(lesson(page)).toBe("observer");
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 300 } });
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => lesson(page)).not.toBe("observer");
});

test("Space presses the button the keyboard is on, and still plays after a mouse click", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  const compare = page.getByRole("switch", { name: "See it without the pattern" });
  await page.keyboard.press("Tab");
  await compare.focus();
  await page.keyboard.press("Space");
  await expect(compare).toHaveAttribute("aria-checked", "true");
  await expect(playButton(page)).toBeVisible();

  await page.getByRole("button", { name: /^Step forward/ }).click();
  await page.keyboard.press("Space");
  await expect(pauseButton(page)).toBeVisible();
  await page.keyboard.press("Space");
  await expect(playButton(page)).toBeVisible();
  await page.getByRole("button", { name: "Turn sound on" }).click(); // its icon changes on click
  await page.keyboard.press("Space");
  await expect(pauseButton(page)).toBeVisible();
});

test("the quiz can be answered with the keyboard", async ({ page }) => {
  await openLesson(page, "/lessons/observer?step=2");
  await page.keyboard.press("q");
  await expect(page.getByText(/Which box gets/)).toBeVisible();
  await page.locator(".react-flow__node").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Correct!|It was/)).toBeVisible();
});

test("a quiz answer doesn't move the next lesson forward", async ({ page }) => {
  await openLesson(page, "/lessons/observer?step=2");
  await page.keyboard.press("q");
  await page.locator(".react-flow__node").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Correct!|It was/)).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => lesson(page)).not.toBe("observer");
  await page.waitForTimeout(2000);
  expect(step(page)).toBe("1");
});

test("the site opens when the browser blocks storage", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await page.getByRole("button", { name: "Choose a theme" }).click();
  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveClass("light");
});

test("the theme follows the computer until one is picked", async ({ page }) => {
  const html = page.locator("html");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(html).toHaveClass("dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveClass("light");
  await page.getByRole("button", { name: "Choose a theme" }).click();
  await page.getByRole("button", { name: "Midnight" }).click();
  await page.reload();
  await expect(html).toHaveClass("dark");
  await expect(html).toHaveAttribute("data-theme", "midnight");
});

test("T switches between light and the dark theme used last", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openLesson(page, "/lessons/observer");
  const html = page.locator("html");
  await page.getByRole("button", { name: "Choose a theme" }).click();
  await page.getByRole("button", { name: "Nebula" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Midnight" })).toHaveCount(0);
  await page.keyboard.press("t");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("t");
  await expect(html).toHaveAttribute("data-theme", "nebula");
});

test("quiet and accent text is readable in every theme", async ({ page }) => {
  await page.goto("/");
  const accents = [...Object.values(CATEGORY_META).map((c) => c.color), ...Object.values(TONE_COLOR), ANTI_COLOR];
  const colors = ["var(--color-zinc-400)", "var(--color-zinc-500)", ...accents.map(ink)];
  const faint = await page.evaluate(
    ({ themes, texts }) => {
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const luminance = (color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const probe = document.body.appendChild(document.createElement("span"));
      const found: string[] = [];
      for (const theme of themes) {
        probe.dataset.theme = theme;
        for (const back of ["--canvas", "--color-zinc-950", "--color-zinc-900"]) {
          probe.style.background = `var(${back})`;
          for (const text of texts) {
            probe.style.color = text;
            const style = getComputedStyle(probe);
            const [a, b] = [luminance(style.color), luminance(style.backgroundColor)];
            const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            if (contrast < 4.5) found.push(`${theme}: ${text} on ${back} is ${contrast.toFixed(2)}`);
          }
        }
      }
      return found;
    },
    { themes: THEMES.map((t) => t.id), texts: colors },
  );
  expect(faint).toEqual([]);
});

test("bars keep a gap from the edge of the diagram", async ({ page }) => {
  await openLesson(page, "/lessons/observer");
  for (const panel of [".react-flow__panel.top.center", ".react-flow__panel.bottom.center", ".react-flow__controls"]) {
    await expect(page.locator(panel)).toHaveCSS("margin-bottom", "15px");
  }
});

test("far-apart calls are shown whole before the camera zooms in", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLesson(page, "/lessons/news-feed?step=4");
  await page.waitForTimeout(600);
  await page.keyboard.press("ArrowRight");
  const feeds = page.locator('.react-flow__node[data-id="feeds"]');
  await expect(feeds).toBeInViewport({ ratio: 0.95 });
  await expect(feeds).not.toBeInViewport({ ratio: 0.95 }); // then it zooms in on the receiver
});

// One test per category: together they take longer than one test may, on a slow machine.
for (const [category, { label: name }] of Object.entries(CATEGORY_META)) {
  test(`accent text is readable in the light theme: ${name}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openLesson(page, lessonUrl(LESSONS.find((l) => l.category === category)!.id));
    const label = page.getByText(/^Why it (helps|matters) ·/);
    await expect(label).toBeVisible();
    const contrast = await label.evaluate((el) => {
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const paint = (color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
      };
      const luminance = () => {
        const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const layers: string[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) layers.unshift(getComputedStyle(e).backgroundColor);
      layers.forEach(paint);
      const back = luminance();
      paint(getComputedStyle(el).color);
      return (back + 0.05) / (luminance() + 0.05);
    });
    expect(contrast).toBeGreaterThan(4.5);
  });
}

test("a box changes when the light reaches it, not before", async ({ page }) => {
  await openLesson(page, "/lessons/load-balancer?step=3");
  const served = page.locator('.react-flow__node:has-text("server-1")').getByText(/^\d+$/).first();
  await expect(served).toHaveText("0");
  await page.getByRole("button", { name: "0.5x" }).click(); // more time to look
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(500);
  await expect(served).toHaveText("0", { timeout: 1 });
  await expect(page.locator('.react-flow__node:has-text("server-1")').getByText("1", { exact: true })).toBeVisible();
});

test("with reduced motion, lights stand still and boxes change at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLesson(page, "/lessons/load-balancer?step=3");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('.react-flow__node:has-text("server-1")').getByText("1", { exact: true })).toBeVisible({ timeout: 700 });
  const label = page.locator(".react-flow__edge text", { hasText: "req-1" });
  await expect(label).toBeVisible();
  await page.waitForTimeout(400);
  const before = await label.boundingBox();
  await page.waitForTimeout(400);
  expect(await label.boundingBox()).toEqual(before);
});
