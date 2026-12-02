import type { Metadata } from "next";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { createDocumentRepositoryForRequest } from "@/adapters/supabase/document.repository";
import { readRequestTimeZone } from "@/app/_utils/request-time-zone";
import { getCurrentUser } from "@/app/auth/_utils/current-user";
import {
  buildApplicationPath,
  buildDocumentFileOpenPath,
  buildDocumentFilePath,
  parseDocumentsListState,
  DOCUMENTS_PAGE_SIZE,
  buildDocumentsPath,
} from "@/app/routes";
import { buildDocumentListView } from "@/domain/document/list";
import { DocumentList } from "@/ui/documents/DocumentList";
import { messages } from "@/ui/messages";
import { ColumnWidth, PageColumn } from "@/ui/shell/PageColumn";
import {
  buildDocumentListControls,
  buildDocumentSortLinks,
  buildDocumentSortOptions,
} from "./_utils/list-controls";
import { addDocumentVersion, deleteDocument, renameDocument, uploadDocument } from "./actions";

export const metadata: Metadata = {
  title: messages.documents.title,
};

const actions = {
  upload: uploadDocument,
  addVersion: addDocumentVersion,
  rename: renameDocument,
  delete: deleteDocument,
};

// Protected by living inside (protected); the layout there decides on access.
export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const user = await getCurrentUser();
  // Only reachable while the layout is redirecting; that render is discarded.
  if (!user) {
    return null;
  }
  const { query, shown } = parseDocumentsListState(await searchParams);
  const [documents, uses, timeZone] = await Promise.all([
    createDocumentRepositoryForRequest().then((repository) => repository.list(user.id)),
    createApplicationRepositoryForRequest().then((repository) =>
      repository.listDocumentUses(user.id),
    ),
    readRequestTimeZone(),
  ]);
  // The whole list is filtered here; only the documents to show reach the browser.
  const list = buildDocumentListView(documents, query, shown);

  return (
    <PageColumn width={ColumnWidth.Wide}>
      <h1 className="sr-only">{messages.documents.title}</h1>
      <DocumentList
        documents={list.shown}
        controls={buildDocumentListControls(query, list)}
        sorting={buildDocumentSortLinks(query)}
        sortOptions={buildDocumentSortOptions(query)}
        isFilteredToNothing={list.total > 0 && list.matching === 0}
        showMoreHref={
          list.shown.length < list.matching
            ? buildDocumentsPath(query, shown + DOCUMENTS_PAGE_SIZE)
            : null
        }
        fileHref={buildDocumentFilePath}
        fileOpenHref={buildDocumentFileOpenPath}
        uses={uses}
        applicationHref={buildApplicationPath}
        timeZone={timeZone}
        now={new Date()}
        actions={actions}
      />
    </PageColumn>
  );
}
