import { Handle, Position } from "@xyflow/react";
import type { Side } from "../../patterns/types";

const SIDES: Array<[Side, Position]> = [
  ["l", Position.Left],
  ["r", Position.Right],
  ["t", Position.Top],
  ["b", Position.Bottom],
];

/** Invisible source + target handles on every side so scenes can route edges freely. */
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
