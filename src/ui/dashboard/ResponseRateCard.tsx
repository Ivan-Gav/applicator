import type { ResponseRate } from "@/domain/application/dashboard";
import { messages } from "@/ui/messages";
import { DashboardCard, HINT_CLASS, HUGE_NUMBER_CLASS } from "./DashboardCard";
import { PeriodSpan } from "./PeriodSpan";

const t = messages.dashboard.responseRate;

export type ResponseRateCardProps = {
  responseRate: ResponseRate;
  /** The period, as shown beside the title. */
  span: string;
};

export function ResponseRateCard({ responseRate, span }: ResponseRateCardProps) {
  const { answered, sent, share } = responseRate;

  return (
    <DashboardCard title={t.title} isRoomy className="grow" aside={<PeriodSpan span={span} />}>
      <div className="mt-auto flex flex-col gap-1.5">
        {share === null ? (
          <span className="text-[15px]">{t.answered(answered, sent)}</span>
        ) : (
          <>
            <span className={HUGE_NUMBER_CLASS}>{messages.dashboard.summary.share(share)}</span>
            <span className={HINT_CLASS}>{t.answered(answered, sent)}</span>
          </>
        )}
      </div>
    </DashboardCard>
  );
}
