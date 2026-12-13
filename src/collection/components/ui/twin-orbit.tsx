// The ClassMap loader in Library: Twin Orbit, adapted from Loading UI (https://loading-ui.com,
// https://github.com/turbostarter/loading-ui, MIT licence; the notice is in src/site/orbit.js).
// It uses the same classes as every other app (src/site/orbit.css): a teal centre with coral and gold
// circling, each colour theme's own three, and no circling with Calm motion or reduced motion.
//
//   <TwinOrbit />                     ~20 px, beside words that say what's happening
//   <TwinOrbit size="sm" />           ~16 px, in a button in place of its icon
//   <TwinOrbit label="Adding" />      on its own: says "Adding" to a screen reader
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
// its styles: src/site/orbit.css, linked in library/index.html

type Props = Omit<ComponentProps<"span">, "children"> & { size?: "sm" | "md" | "lg"; label?: string };

export function TwinOrbit({ size = "md", label, className, ...props }: Props) {
  const cls = cn("cm-orbit", size !== "md" && `cm-orbit-${size}`, className);
  if (!label) return <span aria-hidden="true" className={cls} {...props} />;
  return (
    <span role="status" className={cls} {...props}>
      <span className="cm-orbit-sr">{label}</span>
    </span>
  );
}
