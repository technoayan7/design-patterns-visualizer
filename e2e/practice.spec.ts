import { expect, test, type Page } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => ["error", "warning"].includes(msg.type()) && errors.push(msg.text()));
  await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
});
test.afterEach(() => expect(errors).toEqual([]));

const question = (page: Page) => page.getByRole("heading", { level: 2 });

test("practice: a missed question comes back first on the next day", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-03-02T10:00:00") });
  await page.goto("/?view=practice&path=junior");
  const missed = (await question(page).textContent())!;
  await page.getByRole("button", { name: "Show the answer" }).click();
  await page.getByRole("button", { name: "Ask me again later" }).click();
  await expect(page.getByText("1 answered, 0 you knew")).toBeVisible();

  await page.reload(); // still the same day
  await expect(question(page)).not.toHaveText(missed);
  await expect(page.getByText("0 known, 0 to repeat today")).toBeVisible();

  await page.clock.setSystemTime(new Date("2026-03-03T10:00:00"));
  await page.reload();
  await expect(question(page)).toHaveText(missed);
  await expect(page.getByText("From last time")).toBeVisible();
  await expect(page.getByText("0 known, 1 to repeat today")).toBeVisible();

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Forget my answers" }).click();
  await expect(page.getByText("to repeat today")).toHaveCount(0);
});

test("mock interview: the clock runs, stops on reload, and the notes are compared at the end", async ({ page }) => {
  await page.goto("/?view=roadmap");
  await page.getByRole("link", { name: "Try a mock interview" }).click();
  await expect(page.getByRole("button", { name: "Start the 45 minutes" })).toBeDisabled();
  await page.getByRole("button", { name: "Parking Lot" }).click();
  await page.getByRole("button", { name: "Start the 45 minutes" }).click();
  await expect(page.getByRole("heading", { name: "Ask" })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^4:5\d$/);
  await page.getByLabel("Your notes").fill("One gate or many?");

  await page.reload();
  await expect(page.getByLabel("Your notes")).toHaveValue("One gate or many?");
  await expect(page.getByText("paused")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("left here")).toBeVisible();

  for (const part of ["Classes", "Draw", "Go deeper", "Weigh it", "Wrap up"]) {
    await page.getByRole("button", { name: `Next: ${part}` }).click();
    await expect(page.getByRole("heading", { name: part })).toBeFocused();
    await expect(page.getByLabel("Your notes")).toHaveValue("");
  }
  await page.getByRole("button", { name: "Finish and compare" }).click();
  await expect(page.getByRole("heading", { name: "Done: Design a Parking Lot" })).toBeVisible();
  await expect(page.getByText("One gate or many?")).toBeVisible();
  await expect(page.getByText("ParkingLot, Spot, Ticket, FeeRule, HourlyFee")).toBeVisible();
  await page.getByRole("button", { name: "Do another one" }).click();
  await expect(page.getByRole("button", { name: "Start the 45 minutes" })).toBeVisible();
});

test("draw it yourself: from a lesson, add boxes, join them, and see what's missing", async ({ page }) => {
  await page.goto("/?p=cacheAside");
  await page.getByRole("tab", { name: "Interview" }).click();
  await page.getByRole("link", { name: "Draw it yourself" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Draw it yourself");
  const tray = page.getByRole("region", { name: "Boxes to choose from" });
  const box = (name: string) => page.locator(".react-flow__node button", { hasText: name });
  for (const name of ["Users", "App", "Redis"]) await tray.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(3);
  await box("Users").click();
  await box("App").click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
  await box("App").click();
  await box("Redis").click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(2);
  await page.getByRole("button", { name: "Compare with the lesson" }).click();
  await expect(page.getByText("You have 3 of 4 boxes and 2 of 3 lines.")).toBeVisible();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.getByRole("button", { name: "Keep drawing" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(3);
});
