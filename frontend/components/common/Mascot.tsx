import { useId } from "react";

import { cn } from "@/lib/utils";

type MascotProps = {
  className?: string;
  /** Adds the slow floating animation. */
  float?: boolean;
};

/** The lime smiley blob used as the brand mascot. Pure SVG, scales with `className` size. */
export function Mascot({ className, float = false }: MascotProps) {
  // Each instance needs its own gradient id, otherwise copies on the page clash.
  const gradientId = `mascot-body-${useId()}`;

  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden
      className={cn("size-24 drop-shadow-xl", float && "animate-float", className)}
    >
      <defs>
        <radialGradient id={gradientId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#f4ffc2" />
          <stop offset="45%" stopColor="#c9ef4a" />
          <stop offset="100%" stopColor="#88b80c" />
        </radialGradient>
      </defs>
      <path
        d="M60 6c6 0 9 6 15 7s12-3 17 1 3 11 7 16 11 6 12 13-5 11-5 17 6 11 3 17-10 6-14 11-4 12-11 14-11-3-17-3-11 5-17 3-7-9-11-14-11-5-14-11 3-11 3-17-6-10-5-17 8-8 12-13 2-12 7-16 11 0 17-1S54 6 60 6Z"
        fill={`url(#${gradientId})`}
      />
      <path
        d="M44 52q4-5 8 0M68 52q4-5 8 0"
        stroke="#2b3a05"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M46 66q14 12 28 0"
        stroke="#2b3a05"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
