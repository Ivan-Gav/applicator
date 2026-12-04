import type { FirstResponseSummary } from "@/domain/application/dashboard";
import { messages } from "@/ui/messages";
import { DashboardCard, HINT_CLASS, HUGE_NUMBER_CLASS } from "./DashboardCard";
import { PeriodSpan } from "./PeriodSpan";

const t = messages.dashboard.firstResponse;

export type FirstResponseCardProps = {
  firstResponse: FirstResponseSummary;
  /** The period, as shown beside the title. */
  span: string;
};

export function FirstResponseCard({ firstResponse, span }: FirstResponseCardProps) {
  const { median, answers } = firstResponse;

  return (
    <DashboardCard title={t.title} isRoomy className="grow" aside={<PeriodSpan span={span} />}>
      <div className="mt-auto flex flex-col gap-1.5">
        <span className={HINT_CLASS}>{t.median}</span>
        {median === null ? (
          <span className="text-[15px]">{t.none}</span>
        ) : (
          <>
            <span className="flex items-baseline gap-2">
              <span className={HUGE_NUMBER_CLASS}>{median}</span>
              <span className="text-[15px]">{t.days(median)}</span>
            </span>
            <span className={HINT_CLASS}>{t.answers(answers)}</span>
          </>
        )}
      </div>
    </DashboardCard>
  );
}
