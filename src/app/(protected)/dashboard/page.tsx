import type { Metadata } from "next";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { readRequestTimeZone } from "@/app/_utils/request-time-zone";
import { getCurrentUser } from "@/app/auth/_utils/current-user";
import { parseDashboardQuery } from "@/app/routes";
import { toDashboardApplication } from "@/domain/application/dashboard";
import { messages } from "@/ui/messages";
import { ColumnWidth, PageColumn } from "@/ui/shell/PageColumn";
import { DashboardScreen } from "./_utils/DashboardScreen";

export const metadata: Metadata = {
  title: messages.dashboard.title,
};

// Protected by living inside (protected); the layout there decides on access.
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await getCurrentUser();
  // Only reachable while the layout is redirecting; that render is discarded.
  if (!user) {
    return null;
  }
  // One read; every card is computed from it in the browser.
  const [applications, timeZone, params] = await Promise.all([
    createApplicationRepositoryForRequest().then((repository) =>
      repository.listWithStatusHistory(user.id),
    ),
    readRequestTimeZone(),
    searchParams,
  ]);

  return (
    <PageColumn width={ColumnWidth.Wide}>
      <h1 className="sr-only">{messages.dashboard.title}</h1>
      <DashboardScreen
        initialQuery={parseDashboardQuery(params)}
        applications={applications.map(toDashboardApplication)}
        now={new Date()}
        timeZone={timeZone}
      />
    </PageColumn>
  );
}
