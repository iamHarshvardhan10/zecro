import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

type ShapeVariant = "blob" | "cone" | "diamond" | "orb" | "pill";

type DecorShapeProps = {
  variant: ShapeVariant;
  className?: string;
  /** Static rotation applied together with the float animation. */
  rotate?: number;
  float?: "normal" | "slow" | false;
};

const VARIANT_CLASSES: Record<ShapeVariant, string> = {
  // Soft pink → purple squishy shape
  blob: "size-20 rounded-[42%_58%_55%_45%/50%_42%_58%_50%] bg-[radial-gradient(circle_at_30%_30%,#fde2f3,#f6a8d8_40%,#c48cf5_90%)]",
  // Blue/purple cone-like wedge
  cone: "h-20 w-14 rounded-[50%_50%_50%_50%/30%_30%_70%_70%] bg-[conic-gradient(from_200deg,#8ab8f7,#c48cf5,#f6a8d8,#8ab8f7)]",
  // Small green diamond
  diamond: "size-7 rounded-md bg-[linear-gradient(135deg,#d4f36b,#5ed17a)]",
  // Small glossy sphere
  orb: "size-6 rounded-full bg-[radial-gradient(circle_at_30%_30%,#ffffff,#8ab8f7_60%,#5b8fe0)]",
  // Short purple capsule
  pill: "h-14 w-9 rounded-full bg-[radial-gradient(circle_at_30%_25%,#f3e6ff,#c48cf5_60%,#9a5be0)]",
};

/**
 * Decorative 3D-looking shapes that float around hero / CTA sections.
 * Purely visual, hidden from assistive tech.
 */
export function DecorShape({
  variant,
  className,
  rotate = 0,
  float = "normal",
}: DecorShapeProps) {
  return (
    <span
      aria-hidden
      style={{ "--float-rotate": `${rotate}deg` } as CSSProperties}
      className={cn(
        "pointer-events-none absolute block shadow-lg",
        VARIANT_CLASSES[variant],
        float === "normal" && "animate-float",
        float === "slow" && "animate-float-slow",
        !float && "rotate-(--float-rotate)",
        className,
      )}
    />
  );
}
