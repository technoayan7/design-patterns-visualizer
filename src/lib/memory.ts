/** What we remember about a finished lesson. */
export interface Memory {
  /** The day it was last learned or reviewed, as a day number. */
  day: number;
  /** How often it was learned, counting only reviews on or after the day it was due. */
  times: number;
}

/** How many days a lesson stays fresh: after the first time, the second, and from the third on. */
export const STAY_DAYS = [7, 30, 90] as const;

const stayOf = ({ times }: Memory) => STAY_DAYS[Math.min(times, STAY_DAYS.length) - 1];

/** Days until it's time to review; 0 or less means now. */
export const daysLeft = (memory: Memory, day: number) => memory.day + stayOf(memory) - day;
export const isDue = (memory: Memory, day: number) => daysLeft(memory, day) <= 0;

/** How well it is remembered, from 1 (today) down to 0 (time to review). */
export const strengthOf = (memory: Memory, day: number) => Math.min(1, Math.max(0, daysLeft(memory, day) / stayOf(memory)));

/** The memory after learning or reviewing it. A review before its day only makes it fresh again: that proves little. */
export function learn(before: Memory | undefined, day: number): Memory {
  if (!before) return { day, times: 1 };
  return { day, times: before.times + (isDue(before, day) ? 1 : 0) };
}
