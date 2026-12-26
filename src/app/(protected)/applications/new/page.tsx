import type { Metadata } from "next";
import { createDocumentRepositoryForRequest } from "@/adapters/supabase/document.repository";
import { readRequestTimeZone } from "@/app/_utils/request-time-zone";
import { getCurrentUser } from "@/app/auth/_utils/current-user";
import {
  APPLICATION_JSON_FORMAT_URL,
  citySearch,
  buildDocumentFileOpenPath,
  routes,
  sourceSearch,
} from "@/app/routes";
import { ApplicationForm } from "@/ui/applications/ApplicationForm";
import { toAttachableDocuments } from "@/ui/applications/attachable-documents";
import { messages } from "@/ui/messages";
import { ColumnWidth, PageColumn } from "@/ui/shell/PageColumn";
import { ScaledContent } from "@/ui/shell/ScaledContent";
import { uploadDocument } from "../../documents/actions";
import { createApplication } from "../actions";

export const metadata: Metadata = {
  title: messages.applications.form.title,
};

// Protected by living inside (protected); createApplication checks on its own.
export default async function NewApplicationPage() {
  const user = await getCurrentUser();
  // Only reachable while the layout is redirecting; that render is discarded.
  if (!user) {
    return null;
  }
  const [documents, timeZone] = await Promise.all([
    createDocumentRepositoryForRequest().then((repository) => repository.list(user.id)),
    readRequestTimeZone(),
  ]);

  return (
    <PageColumn width={ColumnWidth.Wide}>
      <ScaledContent>
        <h1 className="text-[30px] leading-tight font-semibold">
          {messages.applications.form.title}
        </h1>
        <ApplicationForm
          create={createApplication}
          backHref={routes.applications}
          citySearch={citySearch}
          sourceSearch={sourceSearch}
          jsonFormatHref={APPLICATION_JSON_FORMAT_URL}
          documents={toAttachableDocuments(
            documents,
            buildDocumentFileOpenPath,
            timeZone,
            new Date(),
          )}
          uploadDocument={uploadDocument}
        />
      </ScaledContent>
    </PageColumn>
  );
}
