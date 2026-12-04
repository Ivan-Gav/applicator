import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import { Logo } from "@/ui/shell/Logo";
import { ColumnWidth, PageColumn } from "@/ui/shell/PageColumn";
import { ApplicationIllustration } from "./ApplicationIllustration";
import { DashboardIllustration } from "./DashboardIllustration";
import { HeroActions, type HeroActionsProps } from "./HeroActions";
import { ListIllustration } from "./ListIllustration";

export type LandingPageProps = HeroActionsProps;

const t = messages.home;
// Where "What it does" scrolls to.
const FIRST_SECTION_ID = "what-it-does";

/** The public page at `/`: the hero, then what the app does in three sections. */
export function LandingPage({ enterDemo, repositoryHref }: LandingPageProps) {
  return (
    <>
      <section
        aria-labelledby="landing-title"
        // The first screen under the header: 61px with its border; on narrow 56px, without it.
        className="relative flex min-h-[calc(100svh-61px)] flex-col items-center justify-center px-6 pt-12 pb-24 text-center max-medium:min-h-[calc(100svh-56px)] max-medium:px-4"
      >
        <div className="flex flex-col items-center gap-7 max-medium:w-full max-medium:gap-6">
          <Logo className="size-56 text-primary max-medium:size-30" />
          <h1
            id="landing-title"
            className="font-wordmark text-[112px] leading-[.95] font-bold tracking-[-0.02em] text-balance text-primary italic max-medium:text-[clamp(44px,13vw,112px)]"
          >
            {t.headline}
          </h1>
          <p className="max-w-160 text-xl leading-[1.55] text-muted-foreground max-medium:text-[17px]">
            {t.lead}
          </p>
          <HeroActions enterDemo={enterDemo} repositoryHref={repositoryHref} />
          <p className="text-sm text-muted-foreground max-medium:text-[13px]">{t.note}</p>
        </div>
        <a
          href={`#${FIRST_SECTION_ID}`}
          className="absolute bottom-7 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 rounded-xs font-mono text-xs whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-wide:min-h-11 max-wide:justify-center"
        >
          {t.whatItDoes}
          <svg
            aria-hidden
            focusable="false"
            width="14"
            height="14"
            viewBox="0 0 8 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <path d="M1 2.5l3 3 3-3" />
          </svg>
        </a>
      </section>

      <PageColumn width={ColumnWidth.Wide}>
        <div className="pb-18">
          <LandingSection id={FIRST_SECTION_ID} section="list">
            <ListIllustration />
          </LandingSection>
          <LandingSection section="application" isPictureFirst>
            <ApplicationIllustration />
          </LandingSection>
          <LandingSection section="dashboard">
            <DashboardIllustration />
          </LandingSection>
        </div>
      </PageColumn>
    </>
  );
}

type LandingSectionProps = {
  id?: string;
  section: keyof typeof t.sections;
  /** The picture on the left. */
  isPictureFirst?: boolean;
  children: ReactNode;
};

function LandingSection({ id, section, isPictureFirst = false, children }: LandingSectionProps) {
  const { eyebrow, title, text } = t.sections[section];
  const titleId = `landing-${section}-title`;

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn(
        "flex scroll-mt-15 flex-wrap items-center gap-x-18 gap-y-14 py-24 max-medium:gap-y-8 max-medium:pt-10 max-medium:pb-14",
        isPictureFirst && "flex-row-reverse",
      )}
    >
      <div className="flex max-w-110 flex-[1_1_340px] flex-col gap-4">
        <span className="font-mono text-[13px] tracking-[.04em] text-primary">{eyebrow}</span>
        <h2
          id={titleId}
          className="text-[44px] leading-[1.05] font-semibold tracking-[-0.01em] max-medium:text-[32px]"
        >
          {title}
        </h2>
        <p className="text-lg leading-[1.55] text-muted-foreground max-medium:text-base">{text}</p>
      </div>
      {children}
    </section>
  );
}
