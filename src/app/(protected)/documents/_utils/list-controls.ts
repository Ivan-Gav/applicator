import { buildDocumentsPath, documentsSearchParam, routes } from "@/app/routes";
import {
  type DocumentListQuery,
  type DocumentListView,
  DocumentSort,
  defaultDocumentListQuery,
  getFirstDocumentDirection,
  isDocumentListFiltered,
} from "@/domain/document/list";
import { documentLanguages, documentTypes } from "@/domain/document/model";
import { SortDirection } from "@/lib/sort-direction";
import type { DocumentListControls } from "@/ui/documents/DocumentList";
import type { SortLink } from "@/ui/SortableHead";

/**
 * Search, filters and counts for the list, each control's link built here.
 * Every link starts the list over at its first page. Null while there is no
 * document at all.
 */
export function buildDocumentListControls(
  query: DocumentListQuery,
  list: DocumentListView,
): DocumentListControls | null {
  if (list.total === 0) {
    return null;
  }
  const buildPath = (changed: Partial<DocumentListQuery>) =>
    buildDocumentsPath({ ...query, ...changed });
  // A value filtered on stays offered, so it can be switched off, even once no document holds it.
  const typeCounts = new Map(list.typeCounts.map(({ value, count }) => [value, count]));
  const languageCounts = new Map(list.languageCounts.map(({ value, count }) => [value, count]));

  return {
    search: {
      action: routes.documents,
      name: documentsSearchParam.search,
      value: query.search,
      hiddenFields: [...new URLSearchParams(buildPath({ search: "" }).split("?")[1])],
    },
    types: documentTypes
      .filter((type) => typeCounts.has(type) || query.types.includes(type))
      .map((type) => ({
        type,
        count: typeCounts.get(type) ?? 0,
        isOn: query.types.includes(type),
        href: buildPath({ types: toggleValue(documentTypes, query.types, type) }),
      })),
    languages: documentLanguages
      .filter((language) => languageCounts.has(language) || query.languages.includes(language))
      .map((language) => ({
        language,
        count: languageCounts.get(language) ?? 0,
        isOn: query.languages.includes(language),
        href: buildPath({ languages: toggleValue(documentLanguages, query.languages, language) }),
      })),
    clearHref: isDocumentListFiltered(query)
      ? buildPath({
          search: defaultDocumentListQuery.search,
          types: defaultDocumentListQuery.types,
          languages: defaultDocumentListQuery.languages,
        })
      : null,
    total: list.total,
    matching: list.matching,
    isFiltered: isDocumentListFiltered(query),
  };
}

/** Each sortable column's header link: the ordered column reverses, any other starts in its first direction. */
export function buildDocumentSortLinks(query: DocumentListQuery): Record<DocumentSort, SortLink> {
  const buildSortLink = (sort: DocumentSort): SortLink => {
    const isOrdered = query.sort === sort;
    const direction = isOrdered
      ? reverseDirection(query.direction)
      : getFirstDocumentDirection(sort);
    return {
      href: buildDocumentsPath({ ...query, sort, direction }),
      direction: isOrdered ? query.direction : null,
    };
  };
  return {
    [DocumentSort.Title]: buildSortLink(DocumentSort.Title),
    [DocumentSort.Uploaded]: buildSortLink(DocumentSort.Uploaded),
    [DocumentSort.Type]: buildSortLink(DocumentSort.Type),
    [DocumentSort.Language]: buildSortLink(DocumentSort.Language),
  };
}

// The chosen values with `value` switched, kept in list order.
function toggleValue<T extends string>(all: readonly T[], chosen: readonly T[], value: T): T[] {
  return all.filter((candidate) =>
    candidate === value ? !chosen.includes(value) : chosen.includes(candidate),
  );
}

function reverseDirection(direction: SortDirection): SortDirection {
  return direction === SortDirection.Ascending ? SortDirection.Descending : SortDirection.Ascending;
}
