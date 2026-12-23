import type { Metadata } from "next";
import { getGeonamesCityIndex } from "@/adapters/geonames/cities";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { readRequestTimeZone } from "@/app/_utils/request-time-zone";
import { getCurrentUser } from "@/app/auth/_utils/current-user";
import {
  ApplicationsView,
  buildApplicationPath,
  parseApplicationsListState,
  APPLICATIONS_PAGE_SIZE,
  buildApplicationsPath,
  routes,
} from "@/app/routes";
import { buildApplicationListView } from "@/domain/application/list";
import { buildCityIndex } from "@/domain/city/search";
import { getDayInZone } from "@/lib/calendar-day";
import { ApplicationList } from "@/ui/applications/ApplicationList";
import { messages } from "@/ui/messages";
import { ColumnWidth, PageColumn } from "@/ui/shell/PageColumn";
import {
  buildApplicationListControls,
  buildApplicationSortLinks,
  buildApplicationSortOptions,
  buildSelectionScope,
} from "./_utils/list-controls";
import {
  archiveApplication,
  archiveApplications,
  changeApplicationStatus,
  changeApplicationsStatus,
  deleteApplication,
  deleteApplications,
  unarchiveApplication,
  unarchiveApplications,
} from "./actions";

export const metadata: Metadata = {
  title: messages.applications.title,
};

const actions = {
  changeStatus: changeApplicationStatus,
  archive: archiveApplication,
  unarchive: unarchiveApplication,
  delete: deleteApplication,
};

const bulkActions = {
  changeStatus: changeApplicationsStatus,
  archive: archiveApplications,
  unarchive: unarchiveApplications,
  delete: deleteApplications,
};

// Protected by living inside (protected); the layout there decides on access.
export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  const user = await getCurrentUser();
  // Only reachable while the layout is redirecting; that render is discarded.
  if (!user) {
    return null;
  }
  const { view, query, shown } = parseApplicationsListState(await searchParams);
  const isArchived = view === ApplicationsView.Archived;
  const [applications, timeZone] = await Promise.all([
    createApplicationRepositoryForRequest().then((repository) =>
      isArchived ? repository.listArchived(user.id) : repository.listActive(user.id),
    ),
    readRequestTimeZone(),
  ]);
  const now = new Date();
  // Only a search reads the city list, and its first build in a process takes ~100 ms.
  const cities = query.search.trim() === "" ? buildCityIndex([]) : getGeonamesCityIndex();
  // The whole view is filtered here; only the rows to show reach the browser.
  const list = buildApplicationListView(applications, query, shown, { now, cities, timeZone });
  const today = getDayInZone(timeZone)(now);

  return (
    <PageColumn width={ColumnWidth.Wide}>
      <h1 className="sr-only">{messages.applications.title}</h1>
      <ApplicationList
        applications={list.shown}
        isArchived={isArchived}
        isFilteredToNothing={list.total > 0 && list.matching === 0}
        controls={buildApplicationListControls({ view, query }, list, today)}
        sorting={buildApplicationSortLinks({ view, query })}
        sortOptions={buildApplicationSortOptions({ view, query })}
        allMatching={list.allMatching}
        selectionScope={buildSelectionScope({ view, query })}
        showMoreHref={
          list.shown.length < list.matching
            ? buildApplicationsPath(view, query, shown + APPLICATIONS_PAGE_SIZE)
            : null
        }
        addHref={routes.newApplication}
        activeHref={buildApplicationsPath(ApplicationsView.Active)}
        archivedHref={buildApplicationsPath(ApplicationsView.Archived)}
        applicationHref={buildApplicationPath}
        timeZone={timeZone}
        now={now}
        actions={actions}
        bulkActions={bulkActions}
      />
    </PageColumn>
  );
}
