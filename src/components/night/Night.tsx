import type { ComponentProps } from "react";

/** A window into the night. Text and panels inside it use the night colours, in every theme. */
export function Night({ className = "", stars = false, ...rest }: ComponentProps<"div"> & { /** Still star dust, for windows without a moving camera. */ stars?: boolean }) {
  return <div data-theme="night" className={`night text-zinc-200 ${stars ? "night-stars" : ""} ${className}`} {...rest} />;
}
