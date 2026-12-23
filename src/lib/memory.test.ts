import { describe, expect, it } from "vitest";
import { isDue, learn, strengthOf } from "./memory";
import { parseProgress } from "./progress";

describe("lesson memory", () => {
  it("fades from full to nothing, then asks for a review", () => {
    const first = learn(undefined, 100);
    expect(strengthOf(first, 100)).toBe(1);
    expect(strengthOf(first, 104)).toBeCloseTo(3 / 7);
    expect(isDue(first, 106)).toBe(false);
    expect(isDue(first, 107)).toBe(true);
    expect(strengthOf(first, 500)).toBe(0);
  });

  it("stays longer after each review that was due, but not after an early one", () => {
    const first = learn(undefined, 100);
    expect(learn(first, 103)).toEqual({ day: 103, times: 1 });
    const second = learn(first, 107);
    expect(second).toEqual({ day: 107, times: 2 });
    expect(isDue(second, 136)).toBe(false);
    const third = learn(second, 137);
    expect(isDue(third, 226)).toBe(false);
    expect(isDue(learn(third, 227), 227 + 90)).toBe(true); // it never waits longer than 90 days
  });

  it("starts today for lessons that were finished before dates were saved", () => {
    expect(parseProgress('{"done":["solid"]}', 50).memory).toEqual({ solid: { day: 50, times: 1 } });
    expect(parseProgress('{"memory":{"solid":{"day":9,"times":2},"gone":{"day":9,"times":2},"state":{"day":"x"},"saga":null}}', 50).memory).toEqual({ solid: { day: 9, times: 2 } });
  });
});
