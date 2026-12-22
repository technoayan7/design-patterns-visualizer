import { Handle, Position } from "@xyflow/react";
import type { Side } from "../../patterns/types";

const SIDES: Array<[Side, Position]> = [
  ["l", Position.Left],
  ["r", Position.Right],
  ["t", Position.Top],
  ["b", Position.Bottom],
];

/**
 * Invisible source + target handles on every side so scenes can route edges freely. Render them
 * beside the animated card, not inside it: React Flow measures them while the card is still
 * scaling in, and arrows would end inside the box.
 */
export function Handles() {
  return (
    <>
      {SIDES.map(([side, position]) => (
        <span key={side}>
          <Handle type="source" id={`${side}-s`} position={position} isConnectable={false} className="flow-handle" />
          <Handle type="target" id={`${side}-t`} position={position} isConnectable={false} className="flow-handle" />
        </span>
      ))}
    </>
  );
}
