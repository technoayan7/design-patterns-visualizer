// Draws the pictures that link previews show: `npm run previews` for all, or `npm run previews -- <id…>`.
// Each one is the last step of the real lesson with its name on top. Uses the installed Chrome.
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const WORKERS = 4;
const server = await createServer({ server: { port: 5191, strictPort: true }, logLevel: "error" });
await server.listen();
const { LESSONS } = await server.ssrLoadModule("/src/patterns/catalog.ts");
const { CATEGORY_META } = await server.ssrLoadModule("/src/lib/theme.ts");
const { SITE_NAME, lessonUrl, slugOf } = await server.ssrLoadModule("/src/lib/site.ts");

/** The 3D story isn't a lesson, so it has its own pictures. */
const STORY = "charged-twice";
const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => id !== STORY && !LESSONS.some((l) => l.id === id));
if (unknown.length > 0) throw new Error(`No such lesson: ${unknown.join(", ")}`);

const TRACKS = { lld: "Software design", hld: "System design", infra: "Docker and Kubernetes" };
const cards = LESSONS.filter((l) => wanted.length === 0 || wanted.includes(l.id)).map((l) => ({
  file: `public/og/${slugOf(l.id)}.jpg`,
  lesson: l.id,
  title: l.name,
  text: l.tagline,
  color: CATEGORY_META[l.category].color,
  label: `${TRACKS[CATEGORY_META[l.category].track]} · ${CATEGORY_META[l.category].label}`,
}));
const wantsStory = wanted.length === 0 || wanted.includes(STORY);
// The picture of the site itself, for every page that isn't a lesson.
if (wanted.length === 0) cards.push({ file: "public/og.jpg", lesson: "urlShortener", title: "Watch software design work", text: "Animated lessons on design patterns, system design and Kubernetes", color: "#22d3ee", label: "Free and open source" });

/** Runs in the page: hides the controls, so only the diagram is left, and puts the name above it, or beside a tall one. */
function dressUp({ title, text, color, label, site }) {
  const boxes = [...document.querySelectorAll(".react-flow__node")].map((n) => n.getBoundingClientRect());
  const width = Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left));
  const height = Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.top));
  const tall = width / height < 1.75;
  const style = document.createElement("style");
  style.textContent = `
    header, aside, .react-flow__panel, main > :not(:has(.react-flow)) { display: none !important }
    #root > div { padding: ${tall ? "0 0 0 500px" : "236px 0 0"}; box-sizing: border-box; width: 1200px; height: 630px }
    .react-flow__node [style*="opacity: 0.6"] { opacity: 1 !important }
    main .absolute.inset-0:has(+ .react-flow, + .absolute) { display: none }
    #card { position: fixed; inset: 0 0 auto; padding: 44px 56px 0; z-index: 99; font-family: Inter, sans-serif; color: #fafafa; border-top: 8px solid ${color} }
    #card p { margin: 0 } #card .row { display: flex; justify-content: space-between; font-size: 24px; font-weight: 500; color: #a1a1aa }
    #card h1 { margin: 20px 0 8px; font-size: 60px; line-height: 1.1; font-weight: 700; letter-spacing: -0.03em; white-space: nowrap }
    #card .text { font-size: 28px; color: #d4d4d8; white-space: nowrap }
    ${tall ? "#card .site { position: fixed; left: 56px; bottom: 44px } #card h1 { margin-top: 110px; width: 460px; white-space: normal } #card .text { margin-top: 20px; width: 430px; white-space: normal; line-height: 1.35 }" : ""}`;
  document.head.append(style);
  const card = document.createElement("div");
  card.id = "card";
  const add = (parent, tag, content, className = "") => {
    const el = document.createElement(tag);
    el.textContent = content;
    el.className = className;
    parent.append(el);
    return el;
  };
  const row = add(card, "p", "", "row");
  add(row, "span", label).style.color = color;
  add(row, "span", site, "site");
  const h1 = add(card, "h1", title);
  add(card, "p", text, "text");
  document.body.append(card);
  while (h1.scrollWidth > (tall ? 460 : 1088)) h1.style.fontSize = `${parseFloat(getComputedStyle(h1).fontSize) - 2}px`;
}

mkdirSync("public/og", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
async function work() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "dark", reducedMotion: "reduce" });
  for (let card; (card = cards.shift()); ) {
    await page.goto(`http://localhost:5191${lessonUrl(card.lesson)}?step=99`);
    await page.locator(".react-flow__node").first().waitFor();
    const whole = page.getByRole("button", { name: "Whole diagram" });
    await page.waitForTimeout(400);
    if (await whole.count()) await whole.click();
    await page.evaluate(dressUp, { ...card, site: SITE_NAME });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900); // the diagram moves into its new, smaller space
    await page.screenshot({ path: card.file, type: "jpeg", quality: 82 });
    console.log(`✓ ${card.file}`);
  }
}

/** The moment the bank has taken the money twice: once plain for the home page, once with its name for links. */
async function drawStory() {
  mkdirSync("public/stories", { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "dark", reducedMotion: "no-preference" });
  await page.goto(`http://localhost:5191/stories/${STORY}`);
  await page.addStyleTag({ content: "header, section, main button { display: none !important }" });
  await page.locator("[data-city=ready]").waitFor();
  await page.evaluate(() => document.querySelectorAll("section button")[1].click());
  await page.locator('[data-label="bank"]', { hasText: "took ₹4,000" }).waitFor();
  await page.waitForTimeout(2500); // the last coin lands, and the diagram takes the whole page
  await page.screenshot({ path: `public/stories/${STORY}.jpg`, type: "jpeg", quality: 82 });
  await page.addStyleTag({ content: "h2 { position: fixed; inset: 0 0 auto; margin: 0; padding: 40px 56px 90px; background: linear-gradient(#0a1020 45%, #0a102000); z-index: 9; font: 700 64px/1.1 Inter, sans-serif; letter-spacing: -.03em; color: #fff } h2 small { display: block; margin-top: 10px; font-size: 27px; font-weight: 500; letter-spacing: 0; color: #c8d8f5 }" });
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", "<h2>Charged twice<small>Find the problem, and fix it</small></h2>"));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/og/${STORY}.jpg`, type: "jpeg", quality: 82 });
  console.log(`✓ public/og/${STORY}.jpg and public/stories/${STORY}.jpg`);
}
await Promise.all([...Array.from({ length: WORKERS }, work), wantsStory && drawStory()]);
await browser.close();
await server.close();
