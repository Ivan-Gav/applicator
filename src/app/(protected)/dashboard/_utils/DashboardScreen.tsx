"use client";

import { useCallback, useState } from "react";
import {
  ApplicationsView,
  buildApplicationPath,
  buildApplicationsPath,
  buildDashboardPath,
} from "@/app/routes";
import type { DashboardApplication, DashboardQuery } from "@/domain/application/dashboard";
import { defaultListQuery } from "@/domain/application/list";
import { waitingStatuses } from "@/domain/application/rules";
import { DashboardView } from "@/ui/dashboard/DashboardView";

// The list showing what Waiting now counts.
const waitingListHref = buildApplicationsPath(ApplicationsView.Active, {
  ...defaultListQuery,
  statuses: waitingStatuses,
});

export type DashboardScreenProps = {
  /** As the request's URL asked. */
  initialQuery: DashboardQuery;
  applications: readonly DashboardApplication[];
  now: Date;
  timeZone: string;
};

/**
 * The dashboard, its query held here and mirrored in the URL. A change
 * replaces the URL in place: the data is already here, so nothing is fetched
 * again. The router reads a replaced URL only later, too late for a
 * controlled input, so the URL is not read back.
 */
export function DashboardScreen({
  initialQuery,
  applications,
  now,
  timeZone,
}: DashboardScreenProps) {
  const [query, setQuery] = useState(initialQuery);
  const handleQueryChange = useCallback((nextQuery: DashboardQuery) => {
    setQuery(nextQuery);
    window.history.replaceState(null, "", buildDashboardPath(nextQuery));
  }, []);

  return (
    <DashboardView
      applications={applications}
      query={query}
      onQueryChange={handleQueryChange}
      applicationHref={buildApplicationPath}
      waitingListHref={waitingListHref}
      now={now}
      timeZone={timeZone}
    />
  );
}
