import { describe, expect, it } from "vitest";
import { ICONS, type IconName } from "../components/flow/icons";
import { partColor } from "./night";
import { TONE_COLOR } from "./theme";

const icons = Object.keys(ICONS) as IconName[];

describe("night", () => {
  it("gives every kind of part a colour of its own family", () => {
    // Only the fallback may be shared by accident: an icon that is in no family would look like a server.
    const services: IconName[] = ["server", "workflow", "settings", "box", "boxes", "factory", "activity", "brain", "bot", "tool", "cpu", "helm", "container", "cloud", "branch"];
    expect(icons.filter((i) => partColor(i) === partColor("server")).toSorted()).toEqual(services.toSorted());
  });

  it("keeps red and green for bad and good", () => {
    const colors = new Set(icons.map(partColor));
    expect(colors.has(TONE_COLOR.danger)).toBe(false);
    expect(colors.has(TONE_COLOR.success)).toBe(false);
  });
});
