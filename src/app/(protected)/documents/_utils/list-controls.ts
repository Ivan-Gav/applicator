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
import type { SortOption } from "@/ui/SortSelect";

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
      shownParam: documentsSearchParam.shown,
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

/**
 * The list in an order, keeping its search and filters. The one path both the
 * column headers and the narrow sort select lead to.
 */
function buildSortedPath(query: DocumentListQuery, sort: DocumentSort, direction: SortDirection) {
  return buildDocumentsPath({ ...query, sort, direction });
}

/** Each sortable column's header link: the ordered column reverses, any other starts in its first direction. */
export function buildDocumentSortLinks(query: DocumentListQuery): Record<DocumentSort, SortLink> {
  const buildSortLink = (sort: DocumentSort): SortLink => {
    const isOrdered = query.sort === sort;
    const direction = isOrdered
      ? reverseDirection(query.direction)
      : getFirstDocumentDirection(sort);
    return {
      href: buildSortedPath(query, sort, direction),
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

/** The orders the narrow sort select offers, in its order. */
const selectableOrders: readonly (readonly [DocumentSort, SortDirection])[] = [
  [DocumentSort.Uploaded, SortDirection.Descending],
  [DocumentSort.Uploaded, SortDirection.Ascending],
  [DocumentSort.Title, SortDirection.Ascending],
  [DocumentSort.Title, SortDirection.Descending],
  [DocumentSort.Type, getFirstDocumentDirection(DocumentSort.Type)],
  [DocumentSort.Language, getFirstDocumentDirection(DocumentSort.Language)],
];

/**
 * The narrow sort select's options. An order it does not offer, reached from a
 * column header on a wider screen, is added last, so the select can show it.
 */
export function buildDocumentSortOptions(query: DocumentListQuery): SortOption<DocumentSort>[] {
  const isCurrent = (sort: DocumentSort, direction: SortDirection) =>
    sort === query.sort && direction === query.direction;
  const orders = selectableOrders.some(([sort, direction]) => isCurrent(sort, direction))
    ? selectableOrders
    : [...selectableOrders, [query.sort, query.direction] as const];
  return orders.map(([sort, direction]) => ({
    sort,
    direction,
    href: buildSortedPath(query, sort, direction),
    isSelected: isCurrent(sort, direction),
  }));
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
