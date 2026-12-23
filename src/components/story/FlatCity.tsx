import { ArrowDown, Building2, Landmark, Smartphone, X } from "lucide-react";
import { rupees, type Beat, type Spot } from "../../story/chargedTwice";
import type { CityState } from "./city";

const PLACES = [
  { id: "phone", name: "Asha's phone", icon: Smartphone },
  { id: "service", name: "Payment service", icon: Building2 },
  { id: "bank", name: "Bank", icon: Landmark },
] as const;

/** The road between two places, with the message that is on it now. Sideways on a wide stage, downwards on a phone. */
function Road({ beat, left }: { beat: Beat | undefined; left: Spot }) {
  const right = left === "phone" ? "service" : "bank";
  const here = beat && ((beat.from === left && beat.to === right) || (beat.from === right && beat.to === left)) ? beat : undefined;
  const back = here?.from === right;
  const Icon = here?.lost ? X : ArrowDown;
  return (
    <div className="relative grid h-10 w-full place-items-center sideways:h-auto sideways:w-24 lg:h-auto lg:w-36">
      <span className="absolute left-1/2 h-full w-0.5 -translate-x-1/2 bg-[#35609c] sideways:left-0 sideways:h-0.5 sideways:w-full sideways:translate-x-0 lg:left-0 lg:h-0.5 lg:w-full lg:translate-x-0" />
      {here && (
        <span className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold text-[#0a1020] ${here.tone === "ok" ? "bg-[#4ade9b]" : here.tone === "bad" ? "bg-[#ff8a9a]" : "bg-[#7cc4ff]"}`}>
          <Icon size={14} aria-hidden className={here.lost ? "" : back ? "rotate-180 sideways:rotate-90 lg:rotate-90" : "sideways:-rotate-90 lg:-rotate-90"} />
          {here.label}
        </span>
      )}
    </div>
  );
}

/** The same story without 3D and without movement. */
export function FlatCity({ state, beat }: { state: CityState; beat: Beat | undefined }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-[#e8f0ff] sideways:flex-row lg:flex-row" data-flat>
      {PLACES.map(({ id, name, icon: Icon }) => (
        <div key={id} className="contents">
          {id !== "phone" && <Road beat={beat} left={id === "service" ? "phone" : "service"} />}
          <div className={`min-w-[150px] rounded-xl border bg-[#121c33] px-4 py-1.5 text-center lg:py-2.5 text-[14px] font-semibold ${id === "bank" && state.mood === "alarm" ? "border-[#ff5d73]" : "border-[#4cc9f0]/60"}`}>
            <Icon size={18} aria-hidden className="mx-auto mb-1 text-[#7cc4ff]" />
            {name}
            {id === "bank" && <span className="block text-[13px] font-normal text-[#a9bbdd]">took {rupees(state.taken)}</span>}
            {id === "service" && state.open && (
              <span className="mt-1.5 block space-y-1 text-[13px] font-normal">
                <span className={`block rounded-md border px-2 py-0.5 ${state.fixed ? "border-[#4ade9b]" : "border-dashed border-[#ff5d73]"}`}>Seen before? {state.fixed ? "Checked" : "Missing"}</span>
                <span className="block rounded-md border border-[#33507f] px-2 py-0.5">Take the money</span>
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
