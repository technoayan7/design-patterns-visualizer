import type { EdgeTypes, NodeTypes } from "@xyflow/react";
import { GroupNode } from "./GroupNode";
import { InfraNode } from "./InfraNode";
import { PacketEdge } from "./PacketEdge";
import { PayloadNode } from "./PayloadNode";
import { StackNode } from "./StackNode";
import { UmlNode } from "./UmlNode";

export const nodeTypes: NodeTypes = { uml: UmlNode, payload: PayloadNode, infra: InfraNode, group: GroupNode, stack: StackNode };
export const edgeTypes: EdgeTypes = { packet: PacketEdge };
