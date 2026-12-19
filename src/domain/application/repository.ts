import type {
  Application,
  ApplicationStatus,
  ApplicationWithHistory,
  AttachedVersion,
  DocumentUse,
  StatusEvent,
} from "./model";
import type { CreateApplication, UpdateApplication } from "./schema";

/** The free-text fields whose distinct values can be listed. */
export type DistinctValueField = "source";

/**
 * Every method acts only on the given user's applications; another user's
 * application behaves as if it did not exist.
 */
export interface ApplicationRepository {
  /** Applications not archived, most recently created first. */
  listActive(userId: string): Promise<Application[]>;

  /** Archived applications, most recently created first. */
  listArchived(userId: string): Promise<Application[]>;

  /** Every application, archived ones included, each with its status history; most recently created first. */
  listWithStatusHistory(userId: string): Promise<ApplicationWithHistory[]>;

  find(userId: string, id: string): Promise<Application | null>;

  create(userId: string, application: CreateApplication): Promise<Application>;

  /** `null` when there is no such application. */
  update(userId: string, id: string, patch: UpdateApplication): Promise<Application | null>;

  /**
   * Stores the status, `statusChangedAt`, `appliedAt` and `lastContactAt` of
   * `moved`, a result of buildStatusTransition(), only while the stored status is still
   * `from`. Returns whether it was stored.
   */
  recordStatusTransition(
    userId: string,
    from: ApplicationStatus,
    moved: Application,
  ): Promise<boolean>;

  archive(userId: string, id: string, at: Date): Promise<void>;

  unarchive(userId: string, id: string): Promise<void>;

  delete(userId: string, id: string): Promise<void>;

  /** Every status the application has held, oldest first. */
  listStatusHistory(userId: string, applicationId: string): Promise<StatusEvent[]>;

  /** The versions attached to the application, in the order they are listed. */
  listAttachedVersions(userId: string, applicationId: string): Promise<AttachedVersion[]>;

  /**
   * Makes `versionIds`, in this order, the versions attached to the
   * application, all or none. Returns false, storing nothing, when a version
   * is not the user's, two are of one document, or there is no such application.
   */
  replaceAttachedVersions(
    userId: string,
    applicationId: string,
    versionIds: readonly string[],
  ): Promise<boolean>;

  /**
   * Attaches a version after those already attached. Returns false, storing
   * nothing, when the version is not the user's, a version of the same document
   * is attached already, or there is no such application.
   */
  attachVersion(userId: string, applicationId: string, versionId: string): Promise<boolean>;

  /** Every attached version with its application, archived ones included, the newest application first. */
  listDocumentUses(userId: string): Promise<DocumentUse[]>;

  /**
   * Every value the field holds across the user's applications, archived ones
   * included, each once as stored, the most used first. Backs the source
   * suggestions.
   */
  listDistinctValues(userId: string, field: DistinctValueField): Promise<string[]>;
}
