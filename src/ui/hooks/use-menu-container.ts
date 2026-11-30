import { type RefCallback, useCallback, useState } from "react";

export type MenuContainer = {
  /** The page's <main>; null until the trigger is mounted. */
  menuContainer: HTMLElement | null;
  /** For the menu's trigger. */
  triggerRef: RefCallback<HTMLElement>;
};

/**
 * Where a menu is portalled: the page's <main>, not <body>, so the menu stays
 * inside a landmark.
 */
export function useMenuContainer(): MenuContainer {
  const [menuContainer, setMenuContainer] = useState<HTMLElement | null>(null);
  const triggerRef = useCallback((trigger: HTMLElement | null) => {
    setMenuContainer(trigger?.closest("main") ?? null);
  }, []);
  return { menuContainer, triggerRef };
}
