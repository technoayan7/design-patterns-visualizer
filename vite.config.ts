/// <reference types="vitest/config" />
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { ALL_PAGES, VIEW_INFO, coursePage, lessonPage, pageAt, type PageInfo } from "./src/lib/pages.ts";
import { SITE_NAME } from "./src/lib/site.ts";

/** The site's address, without a slash at the end. Vercel provides it at build time; elsewhere, set SITE_URL. */
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SITE = (process.env.SITE_URL ?? (vercelHost ? `https://${vercelHost}` : "")).replace(/\/$/, "");

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Title, description and link-preview tags of one page. */
function headOf(page: PageInfo | null): string {
  if (!page) return `<title>Page not found · ${SITE_NAME}</title>\n    <meta name="robots" content="noindex" />`;
  const meta = (key: "name" | "property", id: string, content: string) => `<meta ${key}="${id}" content="${escape(content)}" />`;
  return [
    `<title>${escape(page.title)}</title>`,
    meta("name", "description", page.description),
    ...(SITE ? [`<link rel="canonical" href="${SITE}${page.path}" />`, meta("property", "og:url", SITE + page.path)] : []),
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", SITE_NAME),
    meta("property", "og:title", page.title),
    meta("property", "og:description", page.description),
    meta("property", "og:image", SITE + page.image),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("name", "twitter:card", "summary_large_image"),
  ].join("\n    ");
}

const HEAD = "<!--page-->";

/** Writes one HTML file per page, because link previews and many crawlers don't run JavaScript. The app itself is the same in all of them. */
function staticPages(): Plugin {
  let outDir = "";
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(outDir, file)), { recursive: true });
    writeFileSync(join(outDir, file), text);
  };
  return {
    name: "static-pages",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    // The dev server has one index.html for every address.
    transformIndexHtml: (html, { server, originalUrl }) => {
      if (!server) return html;
      const page = pageAt((originalUrl ?? "/").split(/[?#]/)[0]);
      const info = page && ("lesson" in page ? lessonPage(page.lesson) : "course" in page ? coursePage(page.course) : VIEW_INFO[page.view]);
      return html.replace(HEAD, () => headOf(info));
    },
    writeBundle() {
      const html = readFileSync(join(outDir, "index.html"), "utf8");
      if (!html.includes(HEAD)) throw new Error(`index.html has lost its ${HEAD} mark`);
      for (const page of ALL_PAGES) write(join(page.path, "index.html"), html.replace(HEAD, () => headOf(page)));
      write("404.html", html.replace(HEAD, () => headOf(null)));
      const urls = ALL_PAGES.map((p) => `  <url><loc>${SITE}${p.path}</loc></url>`).join("\n");
      if (SITE) write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
      write("robots.txt", `User-agent: *\nAllow: /\n${SITE ? `Sitemap: ${SITE}/sitemap.xml\n` : ""}`);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), staticPages()],
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks cache across deploys; pattern snippets are already lazy per pattern.
        advancedChunks: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 3 },
            // Layout is needed by the landing page too, so it stays out of the React Flow chunk.
            { name: "dagre", test: /node_modules[\\/]@dagrejs/, priority: 2 },
            { name: "flow", test: /node_modules[\\/](@xyflow|d3-)/, priority: 2 },
            { name: "motion", test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/, priority: 2 },
            { name: "icons", test: /node_modules[\\/]lucide-react[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
