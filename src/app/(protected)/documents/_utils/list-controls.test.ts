import { describe, expect, it } from "vitest";
import { buildDocumentsPath, documentsSearchParam, routes } from "@/app/routes";
import {
  type DocumentListQuery,
  DocumentSort,
  defaultDocumentListQuery,
  buildDocumentListView,
} from "@/domain/document/list";
import { SortDirection } from "@/lib/sort-direction";
import { buildDocument } from "@/test/document.fixture";
import {
  buildDocumentListControls,
  buildDocumentSortLinks,
  buildDocumentSortOptions,
} from "./list-controls";

const documents = [
  buildDocument({ id: "a", type: "cv", language: "en" }),
  buildDocument({ id: "b", type: "cv", language: "de" }),
  buildDocument({ id: "c", type: "diploma", language: null }),
];

function buildControls(query: DocumentListQuery) {
  return buildDocumentListControls(query, buildDocumentListView(documents, query, 20));
}

describe("buildDocumentListControls", () => {
  it("offers nothing while there is no document", () => {
    expect(
      buildDocumentListControls(
        defaultDocumentListQuery,
        buildDocumentListView([], defaultDocumentListQuery, 20),
      ),
    ).toBeNull();
  });

  it("offers the types and languages the documents hold, counted, each switching itself", () => {
    const query = { ...defaultDocumentListQuery, types: ["cv"] as const };
    const result = buildControls(query);

    expect(result?.types).toEqual([
      { type: "cv", count: 2, isOn: true, href: buildDocumentsPath(defaultDocumentListQuery) },
      {
        type: "diploma",
        count: 1,
        isOn: false,
        href: buildDocumentsPath({ ...query, types: ["cv", "diploma"] }),
      },
    ]);
    expect(result?.languages.map(({ language, count }) => [language, count])).toEqual([
      ["en", 1],
      ["de", 1],
    ]);
  });

  it("keeps a filter that is on offered though no document holds its value", () => {
    const result = buildControls({ ...defaultDocumentListQuery, languages: ["ru"] });

    expect(result?.languages.at(-1)).toMatchObject({ language: "ru", count: 0, isOn: true });
  });

  it("clears search and filters but keeps the order, and searches keeping the rest", () => {
    const query = {
      ...defaultDocumentListQuery,
      search: "cv",
      types: ["cv"] as const,
      sort: DocumentSort.Type,
      direction: SortDirection.Ascending,
    };
    const result = buildControls(query);

    expect(result?.clearHref).toBe(
      buildDocumentsPath({
        ...defaultDocumentListQuery,
        sort: query.sort,
        direction: query.direction,
      }),
    );
    expect(result?.search).toMatchObject({
      action: routes.documents,
      name: documentsSearchParam.search,
      value: "cv",
    });
    expect(result?.search.hiddenFields).not.toContainEqual([documentsSearchParam.search, "cv"]);
    expect(result).toMatchObject({ total: 3, matching: 2, isFiltered: true });
  });
});

describe("buildDocumentSortLinks", () => {
  it("reverses the order it has, and starts any other in its first direction", () => {
    const query = { ...defaultDocumentListQuery, search: "cv" };
    const links = buildDocumentSortLinks(query);

    expect(links[DocumentSort.Uploaded]).toEqual({
      direction: SortDirection.Descending,
      href: buildDocumentsPath({ ...query, direction: SortDirection.Ascending }),
    });
    for (const sort of [DocumentSort.Title, DocumentSort.Type, DocumentSort.Language]) {
      expect(links[sort]).toEqual({
        direction: null,
        href: buildDocumentsPath({ ...query, sort, direction: SortDirection.Ascending }),
      });
    }
  });
});

describe("buildDocumentSortOptions", () => {
  const reverse = (direction: SortDirection) =>
    direction === SortDirection.Ascending ? SortDirection.Descending : SortDirection.Ascending;

  it("offers the narrow orders in their order, the list's own selected", () => {
    const options = buildDocumentSortOptions(defaultDocumentListQuery);

    expect(options.map(({ sort, direction }) => [sort, direction])).toEqual([
      [DocumentSort.Uploaded, SortDirection.Descending],
      [DocumentSort.Uploaded, SortDirection.Ascending],
      [DocumentSort.Title, SortDirection.Ascending],
      [DocumentSort.Title, SortDirection.Descending],
      [DocumentSort.Type, SortDirection.Ascending],
      [DocumentSort.Language, SortDirection.Ascending],
    ]);
    expect(options.filter(({ isSelected }) => isSelected)).toEqual([
      expect.objectContaining({ sort: DocumentSort.Uploaded, direction: SortDirection.Descending }),
    ]);
  });

  // One contract, two controls: from the same list, an option and the column
  // header that leads to the same order lead to the same URL.
  it.each(
    buildDocumentSortOptions(defaultDocumentListQuery).map(({ sort, direction }) => [
      sort,
      direction,
    ]),
  )("leads to %s, %s exactly where the column header does", (sort, direction) => {
    const query: DocumentListQuery = {
      ...defaultDocumentListQuery,
      search: "cv",
      types: ["cv"],
      languages: ["en"],
      // The header reverses the order it is in, so start from the opposite one.
      sort,
      direction: reverse(direction),
    };

    const header = buildDocumentSortLinks(query)[sort];
    const option = buildDocumentSortOptions(query).find(
      (candidate) => candidate.sort === sort && candidate.direction === direction,
    );

    expect(option?.href).toBe(header.href);
    expect(header.href).toBe(buildDocumentsPath({ ...query, direction }));
  });

  it("adds an order it does not offer, selected, when the list is in it", () => {
    const query = {
      ...defaultDocumentListQuery,
      sort: DocumentSort.Type,
      direction: SortDirection.Descending,
    };

    expect(buildDocumentSortOptions(query).at(-1)).toMatchObject({
      sort: DocumentSort.Type,
      direction: SortDirection.Descending,
      isSelected: true,
    });
  });
});
