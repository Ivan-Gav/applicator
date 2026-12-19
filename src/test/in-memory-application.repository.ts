import { randomUUID } from "node:crypto";
import type {
  Application,
  ApplicationStatus,
  ApplicationWithHistory,
  AttachedVersion,
  DocumentUse,
  StatusEvent,
} from "@/domain/application/model";
import type { ApplicationRepository, DistinctValueField } from "@/domain/application/repository";
import type { CreateApplication, UpdateApplication } from "@/domain/application/schema";
import { sortMostCommonFirst } from "@/lib/most-common-first";

type Stored = { userId: string; application: Application };
type Journalled = { userId: string; applicationId: string; event: StatusEvent };

/** The document a version of the user belongs to, or null when the user has no such version. */
export type VersionLookup = (
  userId: string,
  versionId: string,
) => Promise<{ documentId: string } | null>;

/** ApplicationRepository over an array, for tests that need no database. */
export class InMemoryApplicationRepository implements ApplicationRepository {
  // Oldest first: insertion order stands in for created_at.
  private readonly stored: Stored[] = [];
  // Stands in for the status_event trigger.
  private readonly journal: Journalled[] = [];
  // By application id, in list order.
  private readonly attachments = new Map<string, AttachedVersion[]>();

  constructor(
    private readonly now: () => Date = () => new Date(),
    // Stands in for the foreign key to document_version.
    private readonly findVersion: VersionLookup = () => Promise.resolve(null),
  ) {}

  listActive(userId: string): Promise<Application[]> {
    return this.list(userId, (application) => application.archivedAt === null);
  }

  listArchived(userId: string): Promise<Application[]> {
    return this.list(userId, (application) => application.archivedAt !== null);
  }

  async listWithStatusHistory(userId: string): Promise<ApplicationWithHistory[]> {
    const applications = await this.list(userId, () => true);
    return Promise.all(
      applications.map(async (application) => ({
        application,
        history: await this.listStatusHistory(userId, application.id),
      })),
    );
  }

  find(userId: string, id: string): Promise<Application | null> {
    const entry = this.findEntry(userId, id);
    return Promise.resolve(entry ? structuredClone(entry.application) : null);
  }

  create(userId: string, input: CreateApplication): Promise<Application> {
    const application: Application = {
      ...structuredClone(input),
      id: randomUUID(),
      statusChangedAt: this.now(),
      lastContactAt: null,
      archivedAt: null,
    };
    this.stored.push({ userId, application });
    this.journalStatus(userId, application);
    return Promise.resolve(structuredClone(application));
  }

  update(userId: string, id: string, patch: UpdateApplication): Promise<Application | null> {
    const entry = this.findEntry(userId, id);
    if (!entry) {
      return Promise.resolve(null);
    }
    const defined = Object.entries(structuredClone(patch)).filter(
      ([, value]) => value !== undefined,
    );
    entry.application = { ...entry.application, ...Object.fromEntries(defined) };
    return Promise.resolve(structuredClone(entry.application));
  }

  recordStatusTransition(
    userId: string,
    from: ApplicationStatus,
    moved: Application,
  ): Promise<boolean> {
    const entry = this.findEntry(userId, moved.id);
    if (!entry || entry.application.status !== from) {
      return Promise.resolve(false);
    }
    const before = entry.application;
    entry.application = {
      ...before,
      status: moved.status,
      statusChangedAt: moved.statusChangedAt,
      appliedAt: moved.appliedAt,
      lastContactAt: moved.lastContactAt,
    };
    if (
      before.status !== moved.status ||
      before.statusChangedAt.getTime() !== moved.statusChangedAt.getTime()
    ) {
      this.journalStatus(userId, entry.application);
    }
    return Promise.resolve(true);
  }

  archive(userId: string, id: string, at: Date): Promise<void> {
    const entry = this.findEntry(userId, id);
    if (entry && entry.application.archivedAt === null) {
      entry.application = { ...entry.application, archivedAt: at };
    }
    return Promise.resolve();
  }

  unarchive(userId: string, id: string): Promise<void> {
    const entry = this.findEntry(userId, id);
    if (entry) {
      entry.application = { ...entry.application, archivedAt: null };
    }
    return Promise.resolve();
  }

  delete(userId: string, id: string): Promise<void> {
    const index = this.stored.findIndex(
      (entry) => entry.userId === userId && entry.application.id === id,
    );
    if (index !== -1) {
      this.stored.splice(index, 1);
      this.attachments.delete(id);
      for (let i = this.journal.length - 1; i >= 0; i--) {
        if (this.journal[i]?.applicationId === id) {
          this.journal.splice(i, 1);
        }
      }
    }
    return Promise.resolve();
  }

  listStatusHistory(userId: string, applicationId: string): Promise<StatusEvent[]> {
    return Promise.resolve(
      this.journal
        .filter((entry) => entry.userId === userId && entry.applicationId === applicationId)
        .map((entry) => structuredClone(entry.event))
        .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()),
    );
  }

  listAttachedVersions(userId: string, applicationId: string): Promise<AttachedVersion[]> {
    const attached = this.findEntry(userId, applicationId)
      ? this.attachments.get(applicationId)
      : [];
    return Promise.resolve(structuredClone(attached ?? []));
  }

  async replaceAttachedVersions(
    userId: string,
    applicationId: string,
    versionIds: readonly string[],
  ): Promise<boolean> {
    if (!this.findEntry(userId, applicationId)) {
      return false;
    }
    const found = await Promise.all(
      versionIds.map(async (versionId) => {
        const version = await this.findVersion(userId, versionId);
        return version && { documentId: version.documentId, versionId };
      }),
    );
    const attached = found.filter((version) => version !== null);
    const documents = new Set(attached.map(({ documentId }) => documentId));
    if (attached.length !== versionIds.length || documents.size !== attached.length) {
      return false;
    }
    this.attachments.set(applicationId, attached);
    return true;
  }

  async attachVersion(userId: string, applicationId: string, versionId: string): Promise<boolean> {
    const attached = await this.listAttachedVersions(userId, applicationId);
    return this.replaceAttachedVersions(userId, applicationId, [
      ...attached.map((version) => version.versionId),
      versionId,
    ]);
  }

  listDocumentUses(userId: string): Promise<DocumentUse[]> {
    return Promise.resolve(
      this.stored
        .filter((entry) => entry.userId === userId)
        .reverse()
        .flatMap(({ application }) =>
          (this.attachments.get(application.id) ?? []).map((attached) => ({
            ...attached,
            application: structuredClone(application),
          })),
        ),
    );
  }

  /** The ids of every version attached anywhere, standing in for the restricting foreign key. */
  listAttachedVersionIds(): Set<string> {
    return new Set([...this.attachments.values()].flat().map(({ versionId }) => versionId));
  }

  listDistinctValues(userId: string, field: DistinctValueField): Promise<string[]> {
    return Promise.resolve(
      sortMostCommonFirst(
        this.stored
          .filter((entry) => entry.userId === userId)
          .map((entry) => entry.application[field]),
      ),
    );
  }

  /** Every stored application with its owner, for assertions on what was written. */
  listAllStored(): Stored[] {
    return structuredClone(this.stored);
  }

  private list(userId: string, keep: (application: Application) => boolean) {
    return Promise.resolve(
      this.stored
        .filter((entry) => entry.userId === userId && keep(entry.application))
        .map((entry) => structuredClone(entry.application))
        .reverse(),
    );
  }

  private findEntry(userId: string, id: string): Stored | undefined {
    return this.stored.find((entry) => entry.userId === userId && entry.application.id === id);
  }

  private journalStatus(userId: string, application: Application) {
    this.journal.push({
      userId,
      applicationId: application.id,
      event: { status: application.status, occurredAt: application.statusChangedAt },
    });
  }
}
