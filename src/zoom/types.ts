import type { CodeSource, PatternId, SimStep } from "../patterns/types";

/** Where each box goes: column, then row. */
export type Spots = Record<string, readonly [number, number]>;

export interface Placement {
  wide: Spots;
  /** At most two columns, or the words get too small. */
  phone: Spots;
}

/** What you find when you zoom into one box of a system. */
export interface Room {
  /** The box you go into. */
  box: string;
  title: string;
  /** The same idea in everyday life, in one or two sentences. */
  example: string;
  /** The lesson that teaches this idea on its own. */
  lesson: PatternId;
  steps: SimStep[];
  place: Placement;
  /** The box that shows the code when you zoom in once more. */
  codeBox: string;
  code: CodeSource;
}

export interface World {
  lesson: PatternId;
  place: Placement;
  rooms: Room[];
}
