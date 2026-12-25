import type { IconName } from "../components/flow/icons";
import { Scene } from "../patterns/scene";
import type { SimStep, Tone } from "../patterns/types";

/** One message: from which box to which box, what it says, and its tone. */
type Message = [from: string, to: string, label: string, tone?: Tone];

interface Show {
  send?: Message[];
  /** Lit boxes. By default, the ones that send or receive something. */
  lit?: string[];
}

/** A short way to write a small diagram. Lines find their own places, and messages wait for the one that causes them. */
export class Sketch extends Scene {
  private lines = new Set<string>();

  box(id: string, title: string, caption: string, icon: IconName, props: Record<string, string | number> = {}): this {
    return this.infra(id, 0, 0, { title, caption, icon, props: Object.entries(props).map(([key, value]) => ({ key, value: String(value) })) });
  }

  line(from: string, to: string, label?: string): this {
    this.lines.add(`${from}>${to}`);
    return this.edge(`${from}>${to}`, from, to, { label });
  }

  unline(from: string, to: string): this {
    this.lines.delete(`${from}>${to}`);
    return this.unedge(`${from}>${to}`);
  }

  show(title: string, text: string, { send = [], lit }: Show = {}): this {
    const startOf: number[] = [];
    const packets = send.map(([from, to, label, tone], i) => {
      const reverse = !this.lines.has(`${from}>${to}`);
      if (reverse && !this.lines.has(`${to}>${from}`)) throw new Error(`"${title}": there is no line between ${from} and ${to}`);
      // A box passes something on only after it has received something.
      const cause = send.slice(0, i).findLastIndex((m) => m[1] === from);
      startOf[i] = cause === -1 ? 0 : startOf[cause] + 0.9;
      return { edge: reverse ? `${to}>${from}` : `${from}>${to}`, label, tone, reverse, delay: startOf[i] };
    });
    return this.step({ title, narrative: text, insight: "", code: "", active: lit ?? [...new Set(send.flatMap(([from, to]) => [from, to]))], packet: packets[0], traffic: packets.slice(1) });
  }
}

export const sketch = (draw: (s: Sketch) => void) => (): SimStep[] => {
  const s = new Sketch();
  draw(s);
  return s.steps;
};
