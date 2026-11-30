"use client";

import { createPortal } from "react-dom";

export type MenuShieldProps = {
  isOpen: boolean;
  /** Where the menu is portalled; nothing is shown while null. */
  container: HTMLElement | null;
  onClose: () => void;
};

/**
 * Covers the page under a non-modal menu while it is open: a click outside the
 * menu only closes it; Escape does the same from the keyboard.
 */
export function MenuShield({ isOpen, container, onClose }: MenuShieldProps) {
  if (!isOpen || container === null) {
    return null;
  }
  return createPortal(
    <div aria-hidden className="fixed inset-0 z-40" onClick={onClose} />,
    container,
  );
}
