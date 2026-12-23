/** Where a chapter's circle and its lesson cards are, in pixels from the top left of the graph. */
export interface MeasuredChapter {
  hub: { x: number; y: number };
  topics: Array<{ left: number; right: number; top: number; bottom: number }>;
}

export interface Trail {
  /** The line through all chapters, from the first circle to the last. */
  trunk: string;
  /** One line per lesson, in order: it leaves the trunk and ends at the card. */
  branches: Array<{ d: string; end: { x: number; y: number }; chapter: number }>;
}

/** How far the trunk leaves the middle, left and right in turn, to look like a path and not a ruler. */
const SWAY = 18;
/** The trunk splits this far above a card, in the gap between two rows. */
const FORK = 10;

/** Works out the lines of the roadmap. Cards beside the trunk on both sides share a fork; with one column, all go right. */
export function buildTrail(chapters: MeasuredChapter[]): Trail {
  const points: Array<{ x: number; y: number }> = [];
  const branches: Trail["branches"] = [];
  chapters.forEach(({ hub, topics }, chapter) => {
    points.push(hub);
    let bend = 0; // the first fork is right under the chapter's name, in the middle
    const twoSided = topics.some((t) => t.right < hub.x);
    for (const t of topics) {
      const y = t.top - FORK;
      let fork = points[points.length - 1];
      if (Math.abs(fork.y - y) > 1) {
        fork = { x: hub.x + (twoSided ? SWAY * bend : 0), y };
        bend = bend === 0 ? 1 : -bend;
        points.push(fork);
      }
      const end = { x: t.right < hub.x ? t.right : t.left, y: (t.top + t.bottom) / 2 };
      branches.push({ d: `M${fork.x},${fork.y} Q${fork.x},${end.y} ${end.x},${end.y}`, end, chapter });
    }
  });
  const [first, ...rest] = points;
  if (!first) return { trunk: "", branches };
  let from = first;
  let trunk = `M${first.x},${first.y}`;
  for (const to of rest) {
    // Straight down at both ends, so the pieces join without a corner.
    const mid = (from.y + to.y) / 2;
    trunk += ` C${from.x},${mid} ${to.x},${mid} ${to.x},${to.y}`;
    from = to;
  }
  return { trunk, branches };
}
