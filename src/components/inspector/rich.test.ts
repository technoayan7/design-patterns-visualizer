import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { rich } from "./rich";

/** What a reader sees outside of code: no tags, no code. */
const plainText = (text: string) =>
  renderToStaticMarkup(createElement("p", null, rich(text, "#38bdf8")))
    .replace(/<code.*?<\/code>/g, "")
    .replace(/<[^>]+>/g, "");

describe("rich text", () => {
  it.each([
    ["**bold** and *soft* and `code`", "bold and soft and "],
    ["**`COUNT(*)` and `COUNT(note)` differ.** One counts rows.", " and  differ. One counts rows."],
    ["**\"I'll open all with `*`.\"** Don't.", "&quot;I&#x27;ll open all with .&quot; Don&#x27;t."],
    ["Write `/**` above `/admin/**`.", "Write  above ."],
  ])("shows no marks in %s", (text, seen) => expect(plainText(text)).toBe(seen));
});
