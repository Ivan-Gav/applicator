import type { Dataset, DatasetApplication } from "./model";

function isOldestFirst(instants: readonly Date[]): boolean {
  return instants.every(
    (at, index) => index === 0 || instants[index - 1]!.getTime() <= at.getTime(),
  );
}

function describe(application: DatasetApplication): string {
  return `${application.fields.companyName} / ${application.fields.positionTitle}`;
}

/**
 * Throws on the first thing in the dataset that could not be written as it
 * stands: an empty or unordered history, or an attachment naming no version.
 */
export function assertValidDataset(dataset: Dataset): void {
  const versionCounts = new Map<string, number>();
  for (const document of dataset.documents) {
    if (versionCounts.has(document.key)) {
      throw new Error(`Two documents have the key "${document.key}"`);
    }
    if (document.versions.length === 0) {
      throw new Error(`Document "${document.key}" has no version`);
    }
    if (!isOldestFirst(document.versions.map((version) => version.uploadedAt))) {
      throw new Error(`The versions of document "${document.key}" are not oldest first`);
    }
    versionCounts.set(document.key, document.versions.length);
  }

  for (const application of dataset.applications) {
    const history = application.history.map((step) => step.at);
    if (history.length === 0) {
      throw new Error(`${describe(application)} has no status history`);
    }
    if (!isOldestFirst(history)) {
      throw new Error(`The status history of ${describe(application)} is not oldest first`);
    }
    if (application.archivedAt !== null && application.archivedAt < history[0]!) {
      throw new Error(`${describe(application)} is archived before it was recorded`);
    }
    const attached = new Set<string>();
    for (const { document, version } of application.attachments) {
      const count = versionCounts.get(document);
      if (count === undefined || !Number.isInteger(version) || version < 0 || version >= count) {
        throw new Error(
          `${describe(application)} attaches version ${version} of "${document}", which does not exist`,
        );
      }
      if (attached.has(document)) {
        throw new Error(`${describe(application)} attaches "${document}" twice`);
      }
      attached.add(document);
    }
  }
}
