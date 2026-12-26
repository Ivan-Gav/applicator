import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import styles from "./scaled-content.module.css";

export type ScaledContentProps = {
  children: ReactNode;
};

/**
 * A page's content that grows with its PageColumn on wide screens, up to 1.2.
 * The column itself keeps its width and padding. Inside, `--content-scale` is
 * the current scale. Popovers and menus are not scaled, wherever they render.
 */
export function ScaledContent({ children }: ScaledContentProps) {
  return (
    <div className={styles.container}>
      <div className={cn(styles.content, "flex flex-col gap-8")}>{children}</div>
    </div>
  );
}
