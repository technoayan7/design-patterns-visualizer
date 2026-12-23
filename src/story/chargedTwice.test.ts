import { describe, expect, it } from "vitest";
import { idempotency } from "../patterns/idempotency";
import { FIXES, GUESSES, LATER, PRICE, SUSPECTS, beatsOf } from "./chargedTwice";

describe("the charged twice story", () => {
  it("charges twice without the fix, and once with it", () => {
    expect(beatsOf(false).at(-1)!.taken).toBe(2 * PRICE);
    expect(beatsOf(true).at(-1)!.taken).toBe(PRICE);
  });

  it("only takes money when a message reaches the bank", () => {
    for (const fixed of [false, true]) {
      let taken = 0;
      for (const beat of beatsOf(fixed)) {
        expect(beat.taken - taken).toBe(beat.to === "bank" && !beat.lost ? PRICE : 0);
        taken = beat.taken;
      }
    }
  });

  it("sends every message from where the last one arrived", () => {
    for (const fixed of [false, true]) {
      const beats = beatsOf(fixed);
      // After a lost message, the phone starts again.
      beats.slice(1).forEach((beat, i) => expect(beat.from).toBe(beats[i].to));
    }
  });

  it("has exactly one right answer everywhere", () => {
    for (const choices of [GUESSES, SUSPECTS, FIXES]) expect(choices.filter((c) => c.right)).toHaveLength(1);
  });

  it("asks a question later that the lesson really has", () => {
    expect(idempotency.interview!.followUps.find((f) => f.q === LATER.question)?.level).toBe(LATER.level);
  });
});
