"use client";

import { useActionState } from "react";
import type { DemoEntryFailure } from "@/domain/user/model";
import { GithubIcon } from "@/ui/icons/GithubIcon";
import { Button } from "@/ui/kit/button";
import { messages } from "@/ui/messages";

export type HeroActionsProps = {
  /** Signs in to the demo and redirects; resolves only with why it could not. */
  enterDemo: () => Promise<DemoEntryFailure>;
  repositoryHref: string;
};

const t = messages.home;
// Narrow: stacked, the full width.
const HERO_BUTTON_CLASS =
  "h-12 gap-2.5 rounded-[3px] px-5.5 text-[15px] font-semibold max-medium:w-full";

export function HeroActions({ enterDemo, repositoryHref }: HeroActionsProps) {
  // The server action itself, so the form also works before hydration.
  const [failure, openDemo, isOpening] = useActionState<DemoEntryFailure | null>(enterDemo, null);

  return (
    <div className="flex flex-col items-center gap-3 max-medium:w-full">
      <div className="flex flex-wrap justify-center gap-3 max-medium:w-full max-medium:flex-col">
        <form action={openDemo} className="max-medium:w-full">
          <Button type="submit" disabled={isOpening} className={HERO_BUTTON_CLASS}>
            {isOpening ? t.openingDemo : t.openDemo}
          </Button>
        </form>
        <Button
          asChild
          variant="outline"
          className={`${HERO_BUTTON_CLASS} border-input bg-transparent dark:bg-transparent`}
        >
          <a href={repositoryHref}>
            <GithubIcon className="size-4.5" />
            {t.viewOnGithub}
          </a>
        </Button>
      </div>
      {failure !== null && (
        <p role="alert" className="text-sm text-destructive">
          {t.demoFailed[failure]}
        </p>
      )}
    </div>
  );
}
