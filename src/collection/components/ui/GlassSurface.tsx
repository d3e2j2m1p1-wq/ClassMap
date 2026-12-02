import React from "react";
import { cn } from "@/lib/cn";

type SurfaceVariant = "glass-thin" | "glass-regular" | "glass-thick" | "tier2";

interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
  radius?: "xs" | "sm" | "md" | "lg" | "full";
}

const radiusMap = {
  xs: "rounded-ios-xs",
  sm: "rounded-ios-sm",
  md: "rounded-ios-md",
  lg: "rounded-ios-lg",
  full: "rounded-full"
};

const variantMap: Record<SurfaceVariant, string> = {
  "glass-thin": "glass-thin",
  "glass-regular": "glass-regular",
  "glass-thick": "glass-thick",
  tier2: "surface-tier2"
};

export function GlassSurface({
  variant = "tier2",
  radius = "md",
  className,
  children,
  ...props
}: GlassSurfaceProps) {
  return (
    <div
      className={cn(variantMap[variant], radiusMap[radius], className)}
      {...props}
    >
      {children}
    </div>
  );
}
