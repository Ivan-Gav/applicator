import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type IllustrationProps = {
  /** Its height on narrow, where each picture is recomposed for the width. */
  narrowClassName: string;
  children: ReactNode;
};

/** The frame of one picture: hidden from assistive technology and from the pointer. */
export function Illustration({ narrowClassName, children }: IllustrationProps) {
  return (
    <div
      aria-hidden
      inert
      className={cn(
        "pointer-events-none relative h-115 min-w-0 flex-[1_1_520px] select-none",
        narrowClassName,
      )}
    >
      {children}
    </div>
  );
}
