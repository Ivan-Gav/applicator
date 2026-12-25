"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/ui/kit/button";
import { messages } from "@/ui/messages";
import { JobDescriptionMarkdown } from "./JobDescriptionMarkdown";
import styles from "./job-description.module.css";
import { useIsCut } from "./use-is-cut";

const t = messages.applications.form.jobDescription;

export type JobDescriptionSheetProps = {
  text: string;
};

/** The rendered description on a sheet of its own; a long one is cut until shown in full. */
export function JobDescriptionSheet({ text }: JobDescriptionSheetProps) {
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const isCut = useIsCut(sheetRef, contentRef);

  function handleToggleClick() {
    if (!isExpanded) {
      setIsExpanded(true);
      return;
    }
    // Cut first, so the panel is brought into view where it then stands.
    flushSync(() => setIsExpanded(false));
    const isMotionReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    sheetRef.current
      ?.closest("details")
      ?.scrollIntoView?.({ block: "start", behavior: isMotionReduced ? "instant" : "smooth" });
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        id={sheetId}
        ref={sheetRef}
        className={styles.sheet}
        data-collapsed={isExpanded ? undefined : true}
        data-cut={isCut ? true : undefined}
      >
        <div ref={contentRef}>
          <JobDescriptionMarkdown text={text} />
        </div>
      </div>
      {isCut && (
        <Button
          type="button"
          variant="outline"
          aria-expanded={isExpanded}
          aria-controls={sheetId}
          className="h-8 self-center rounded-[3px] border-input bg-transparent px-3 text-[13px] dark:bg-transparent"
          onClick={handleToggleClick}
        >
          {isExpanded ? t.showLess : t.showAll}
        </Button>
      )}
    </div>
  );
}
