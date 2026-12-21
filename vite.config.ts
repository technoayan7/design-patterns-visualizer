/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { SITE_DESCRIPTION, SITE_NAME } from "./src/lib/site.ts";

/** Link-preview tags. Images need an absolute address, which Vercel provides at build time. */
function linkPreview(): Plugin {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const site = process.env.SITE_URL?.replace(/\/$/, "") ?? (host ? `https://${host}` : "");
  const meta = (key: "name" | "property", id: string, content: string) => ({ tag: "meta", attrs: { [key]: id, content }, injectTo: "head" as const });
  return {
    name: "link-preview",
    transformIndexHtml: () => [
      { tag: "title", children: SITE_NAME, injectTo: "head" },
      meta("name", "description", SITE_DESCRIPTION),
      meta("property", "og:type", "website"),
      meta("property", "og:title", SITE_NAME),
      meta("property", "og:description", SITE_DESCRIPTION),
      meta("property", "og:image", `${site}/og.png`),
      meta("property", "og:image:width", "1200"),
      meta("property", "og:image:height", "630"),
      meta("name", "twitter:card", "summary_large_image"),
    ],
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), linkPreview()],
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
