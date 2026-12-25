"use client";

import { type RefObject, useEffect, useState } from "react";

/**
 * Whether `content` is taller than the height `sheet` cuts it at, its
 * `--cut-height`. Measured again whenever the content's size changes, so also
 * when the width changes.
 */
export function useIsCut(
  sheetRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
): boolean {
  const [isCut, setIsCut] = useState(false);

  useEffect(() => {
    const sheet = sheetRef.current;
    const content = contentRef.current;
    if (sheet === null || content === null) {
      return;
    }
    function measure() {
      if (sheet === null || content === null) {
        return;
      }
      const cutHeight = Number.parseFloat(getComputedStyle(sheet).getPropertyValue("--cut-height"));
      setIsCut(content.offsetHeight > cutHeight);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [sheetRef, contentRef]);

  return isCut;
}
