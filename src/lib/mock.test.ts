import { describe, expect, it } from "vitest";
import { INTERVIEW_STEPS } from "../components/roadmap/content";
import { PARTS, clock, nextPart, parseMock, pause, resume, startMock, timeIn, totalTime, writeNote } from "./mock";

const MIN = 60_000;

describe("mock interview", () => {
  it("has 45 minutes in as many parts as the roadmap shows", () => {
    expect(INTERVIEW_STEPS).toHaveLength(PARTS);
    expect(INTERVIEW_STEPS.reduce((sum, s) => sum + s.minutes, 0)).toBe(45);
  });

  it("counts the time of each part, and not the time while paused", () => {
    let m = startMock("parkingLot", [], 0);
    expect(timeIn(m, 0, 2 * MIN)).toBe(2 * MIN);
    m = pause(m, 2 * MIN);
    expect(totalTime(m, 30 * MIN)).toBe(2 * MIN);
    m = resume(m, 30 * MIN);
    m = nextPart(m, 33 * MIN);
    expect(m.part).toBe(1);
    expect(m.spent[0]).toBe(5 * MIN);
    expect(timeIn(m, 1, 34 * MIN)).toBe(MIN);
    expect(totalTime(m, 34 * MIN)).toBe(6 * MIN);
  });

  it("stops after the last part", () => {
    let m = startMock("parkingLot", [], 0);
    for (let i = 1; i <= PARTS; i++) m = nextPart(m, i * MIN);
    expect(m).toMatchObject({ part: PARTS, since: null });
    expect(totalTime(m, 99 * MIN)).toBe(PARTS * MIN);
    expect(resume(m, 99 * MIN)).toBe(m);
  });

  it("goes to the next part from a pause without counting it", () => {
    const m = nextPart(pause(startMock("parkingLot", [], 0), MIN), 50 * MIN);
    expect(m.spent[0]).toBe(MIN);
    expect(m.since).toBe(50 * MIN);
  });

  it("keeps a note for each part", () => {
    const m = writeNote(nextPart(writeNote(startMock("parkingLot", [], 0), "two gates"), MIN), "3 spots");
    expect(m.notes.slice(0, 3)).toEqual(["two gates", "3 spots", ""]);
  });

  it("comes back paused, and survives broken data", () => {
    const m = startMock("parkingLot", ["Why?"], 5);
    expect(parseMock(JSON.stringify({ mock: m }))).toEqual({ mock: { ...m, since: null } });
    for (const raw of [null, "", "{", "null", "[]", '{"mock":null}', '{"mock":{"lesson":"gone"}}', JSON.stringify({ mock: { ...m, spent: [1] } }), JSON.stringify({ mock: { ...m, part: 9 } })]) {
      expect(parseMock(raw)).toEqual({ mock: null });
    }
  });

  it("shows minutes and seconds", () => {
    expect([5 * MIN, 4 * MIN + 4_100, 900, 0, -500, -80_000].map(clock)).toEqual(["5:00", "4:05", "0:01", "0:00", "-0:01", "-1:20"]);
  });
});
