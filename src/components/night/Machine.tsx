import type { CSSProperties, ReactNode } from "react";
import { motionOf } from "../../lib/night";
import { ink } from "../../lib/theme";
import { ICONS, type IconName } from "../flow/icons";

interface Props {
  icon: IconName;
  color: string;
  /** At work: its ring turns, and its icon moves the way such a part works. */
  on: boolean;
  /** Milliseconds until the light arrives that switches it on. */
  wake?: number;
  size?: number;
  children?: ReactNode;
}

/** The core of a part: its icon in a small round machine. */
export function Machine({ icon, color, on, wake = 0, size = 36, children }: Props) {
  const Icon = ICONS[icon];
  return (
    <span className="machine" data-on={on || undefined} data-motion={motionOf(icon)} style={{ width: size, height: size, "--c": color, "--wake": `${on ? wake : 0}ms` } as CSSProperties}>
      <Icon size={Math.round(size * 0.48)} color={ink(color)} strokeWidth={2} aria-hidden />
      {children}
    </span>
  );
}
