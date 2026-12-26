import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { createDocumentRepositoryForRequest } from "@/adapters/supabase/document.repository";
import { readRequestTimeZone } from "@/app/_utils/request-time-zone";
import { getCurrentUser } from "@/app/auth/_utils/current-user";
import {
  buildApplicationsPath,
  citySearch,
  buildDocumentFileOpenPath,
  sourceSearch,
} from "@/app/routes";
import { applicationIdSchema } from "@/domain/application/schema";
import { ApplicationFacts } from "@/ui/applications/ApplicationFacts";
import { ApplicationForm } from "@/ui/applications/ApplicationForm";
import { toAttachableDocuments } from "@/ui/applications/attachable-documents";
import { StatusTag, StatusTagSize } from "@/ui/applications/StatusTag";
import { StatusHistory } from "@/ui/applications/StatusHistory";
import { messages } from "@/ui/messages";
import { ColumnWidth, PageColumn } from "@/ui/shell/PageColumn";
import { ScaledContent } from "@/ui/shell/ScaledContent";
import { uploadDocument } from "../../documents/actions";
import { changeApplicationStatus, updateApplication } from "../actions";

const t = messages.applications;

// The signed-in user, a repository acting for them, and the id if it is one.
// Shared by generateMetadata and the page within one request, as is the application.
const loadRequest = cache(async (id: string) => {
  const user = await getCurrentUser();
  const applicationId = applicationIdSchema.safeParse(id);
  if (!user || !applicationId.success) {
    return null;
  }
  return {
    user,
    repository: await createApplicationRepositoryForRequest(),
    id: applicationId.data,
  };
});

const loadApplication = cache(async (id: string) => {
  const request = await loadRequest(id);
  if (request === null) {
    return null;
  }
  return request.repository.find(request.user.id, request.id);
});

export async function generateMetadata({
  params,
}: PageProps<"/applications/[id]">): Promise<Metadata> {
  const application = await loadApplication((await params).id);
  return { title: application === null ? t.title : t.name(application) };
}

// Protected by living inside (protected); the actions check on their own.
export default async function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  const { id } = await params;
  const request = await loadRequest(id);
  if (request === null) {
    notFound();
  }
  const { user, repository } = request;
  // Read beside the application, not after it: RLS answers nothing for an id the user does not own.
  const [application, history, attached, documents, timeZone] = await Promise.all([
    loadApplication(id),
    repository.listStatusHistory(user.id, request.id),
    repository.listAttachedVersions(user.id, request.id),
    createDocumentRepositoryForRequest().then((documentRepository) =>
      documentRepository.list(user.id),
    ),
    readRequestTimeZone(),
  ]);
  if (application === null) {
    notFound();
  }
  const { companyName, positionTitle, status } = application;

  return (
    <PageColumn width={ColumnWidth.Wide}>
      <ScaledContent>
        <div className="flex flex-col gap-4.5">
          <Link
            href={buildApplicationsPath()}
            className="inline-flex items-center self-start text-[13px] text-muted-foreground underline-offset-4 hover:underline max-wide:min-h-11"
          >
            {t.back}
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-[30px] leading-tight font-semibold max-medium:text-[26px]">
              {companyName}
            </h1>
            <p className="text-lg text-muted-foreground max-medium:text-base">{positionTitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
            <StatusTag
              application={{ id: application.id, name: t.name(application), status }}
              changeStatus={changeApplicationStatus}
              size={StatusTagSize.Page}
            />
            <ApplicationFacts application={application} timeZone={timeZone} now={new Date()} />
          </div>
        </div>

        <StatusHistory events={history} timeZone={timeZone} />

        {/* No box of its own, so that the form's buttons stick within the whole column. */}
        <section aria-labelledby="application-details-title" className="contents">
          <h2 id="application-details-title" className="-mb-3.5 text-xl font-medium">
            {t.page.details}
          </h2>
          <ApplicationForm
            application={application}
            update={updateApplication}
            backHref={buildApplicationsPath()}
            citySearch={citySearch}
            sourceSearch={sourceSearch}
            documents={toAttachableDocuments(
              documents,
              buildDocumentFileOpenPath,
              timeZone,
              new Date(),
            )}
            attached={attached}
            uploadDocument={uploadDocument}
          />
        </section>
      </ScaledContent>
    </PageColumn>
  );
}
