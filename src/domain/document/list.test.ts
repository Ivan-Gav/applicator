import { describe, expect, it } from "vitest";
import { SortDirection } from "@/lib/sort-direction";
import { buildDocument, buildVersion } from "@/test/document.fixture";
import {
  DocumentSort,
  defaultDocumentListQuery,
  buildDocumentListView,
  getFirstDocumentDirection,
  isDocumentListFiltered,
  isOfferedForAttaching,
  matchesDocumentSearch,
  sortDocuments,
} from "./list";
import type { Document } from "./model";

const toDay = (date: string) => new Date(`${date}T09:00:00Z`);

function buildListDocument(
  id: string,
  overrides: Partial<Document> & { uploaded?: string } = {},
): Document {
  const { uploaded = "2026-09-01", ...rest } = overrides;
  return buildDocument({
    id,
    title: id,
    versions: [buildVersion({ id: `${id}-v`, uploadedAt: toDay(uploaded) })],
    ...rest,
  });
}

const listIds = (documents: readonly Document[]) => documents.map((each) => each.id);

describe("matchesDocumentSearch", () => {
  const cv = buildDocument({
    title: "Lebenslauf Frontend",
    versions: [
      buildVersion({
        fileName: "Ivan-Gavrilin-FrontEnd-Dev-DE-w-phone.pdf",
        label: "30.08.2026 DE",
      }),
      buildVersion({ fileName: "résumé-2025.pdf", label: null }),
    ],
  });

  it.each([
    ["the title", "lebenslauf"],
    ["a file name, its punctuation read as spaces", "frontend dev"],
    ["the label of any version", "30 08 2026"],
    ["an older version's file name, without accents", "resume 2025"],
    ["the title, with an accent it does not have", "lébenslauf"],
    ["nothing at all", "  "],
  ])("finds a document by %s", (_, search) => {
    expect(matchesDocumentSearch(cv, search)).toBe(true);
  });

  it("finds nothing that none of them holds", () => {
    expect(matchesDocumentSearch(cv, "backend")).toBe(false);
  });
});

describe("sortDocuments", () => {
  const older = buildListDocument("older", {
    uploaded: "2026-08-01",
    type: "diploma",
    language: "ru",
  });
  const newer = buildListDocument("newer", { uploaded: "2026-10-01", type: "cv", language: "en" });
  const middle = buildListDocument("middle", {
    uploaded: "2026-09-01",
    type: "cv",
    language: null,
  });

  it("orders by the newest upload, either way", () => {
    expect(
      listIds(
        sortDocuments([older, newer, middle], DocumentSort.Uploaded, SortDirection.Descending),
      ),
    ).toEqual(["newer", "middle", "older"]);
    expect(
      listIds(
        sortDocuments([older, newer, middle], DocumentSort.Uploaded, SortDirection.Ascending),
      ),
    ).toEqual(["older", "middle", "newer"]);
  });

  it("orders by type in list order, the newest first within a type", () => {
    expect(
      listIds(sortDocuments([older, middle, newer], DocumentSort.Type, SortDirection.Ascending)),
    ).toEqual(["newer", "middle", "older"]);
    expect(
      listIds(sortDocuments([older, middle, newer], DocumentSort.Type, SortDirection.Descending)),
    ).toEqual(["older", "newer", "middle"]);
  });

  it("puts what is reused before what is written for one application", () => {
    const pack = buildListDocument("pack", { type: "application_pack" });
    const letter = buildListDocument("letter", { type: "cover_letter" });
    const anlagen = buildListDocument("anlagen", { type: "attachment_set" });

    expect(
      listIds(
        sortDocuments([pack, letter, anlagen, newer], DocumentSort.Type, SortDirection.Ascending),
      ),
    ).toEqual(["newer", "anlagen", "letter", "pack"]);
  });

  it("orders by language in list order, without a language last either way", () => {
    expect(
      listIds(
        sortDocuments([middle, older, newer], DocumentSort.Language, SortDirection.Ascending),
      ),
    ).toEqual(["newer", "older", "middle"]);
    expect(
      listIds(
        sortDocuments([middle, older, newer], DocumentSort.Language, SortDirection.Descending),
      ),
    ).toEqual(["older", "newer", "middle"]);
  });

  it("orders by title alphabetically, ignoring case, either way", () => {
    const bayootec = buildListDocument("b", { title: "bayootec" });
    const anschreiben = buildListDocument("a", { title: "Anschreiben" });
    const curriculum = buildListDocument("c", { title: "Curriculum" });

    expect(
      listIds(
        sortDocuments(
          [bayootec, curriculum, anschreiben],
          DocumentSort.Title,
          SortDirection.Ascending,
        ),
      ),
    ).toEqual(["a", "b", "c"]);
    expect(
      listIds(
        sortDocuments(
          [bayootec, curriculum, anschreiben],
          DocumentSort.Title,
          SortDirection.Descending,
        ),
      ),
    ).toEqual(["c", "b", "a"]);
  });

  it("sorts by the newest version, not the first", () => {
    const revised = buildDocument({
      id: "revised",
      versions: [
        buildVersion({ uploadedAt: toDay("2026-10-15") }),
        buildVersion({ uploadedAt: toDay("2026-01-01") }),
      ],
    });

    expect(
      listIds(sortDocuments([newer, revised], DocumentSort.Uploaded, SortDirection.Descending)),
    ).toEqual(["revised", "newer"]);
  });
});

describe("buildDocumentListView", () => {
  const documents = [
    buildListDocument("cv-en", { type: "cv", language: "en", uploaded: "2026-10-01" }),
    buildListDocument("cv-de", { type: "cv", language: "de", uploaded: "2026-09-01" }),
    buildListDocument("letter-de", {
      type: "cover_letter",
      language: "de",
      uploaded: "2026-08-01",
    }),
    buildListDocument("diploma", { type: "diploma", language: null, uploaded: "2026-07-01" }),
  ];

  it("filters by any of the chosen types and any of the chosen languages, together", () => {
    const view = buildDocumentListView(
      documents,
      { ...defaultDocumentListQuery, types: ["cv", "cover_letter"], languages: ["de"] },
      20,
    );

    expect(listIds(view.shown)).toEqual(["cv-de", "letter-de"]);
    expect(view.matching).toBe(2);
    expect(view.total).toBe(4);
  });

  it("counts types and languages over every document, in list order, leaving out the absent", () => {
    const view = buildDocumentListView(
      documents,
      { ...defaultDocumentListQuery, search: "cv" },
      20,
    );

    expect(view.typeCounts).toEqual([
      { value: "cv", count: 2 },
      { value: "diploma", count: 1 },
      { value: "cover_letter", count: 1 },
    ]);
    expect(view.languageCounts).toEqual([
      { value: "en", count: 1 },
      { value: "de", count: 2 },
    ]);
  });

  it("shows at most `limit` of the matching documents", () => {
    const view = buildDocumentListView(documents, defaultDocumentListQuery, 2);

    expect(listIds(view.shown)).toEqual(["cv-en", "cv-de"]);
    expect(view.matching).toBe(4);
  });
});

describe("isDocumentListFiltered and firstDocumentDirection", () => {
  it("count search and filters, not the order", () => {
    expect(isDocumentListFiltered(defaultDocumentListQuery)).toBe(false);
    expect(isDocumentListFiltered({ ...defaultDocumentListQuery, search: " " })).toBe(false);
    expect(
      isDocumentListFiltered({ ...defaultDocumentListQuery, sort: DocumentSort.Language }),
    ).toBe(false);
    expect(isDocumentListFiltered({ ...defaultDocumentListQuery, languages: ["ru"] })).toBe(true);
  });

  it("start dates newest first and everything else from the start", () => {
    expect(getFirstDocumentDirection(DocumentSort.Uploaded)).toBe(SortDirection.Descending);
    expect(getFirstDocumentDirection(DocumentSort.Title)).toBe(SortDirection.Ascending);
    expect(getFirstDocumentDirection(DocumentSort.Type)).toBe(SortDirection.Ascending);
    expect(getFirstDocumentDirection(DocumentSort.Language)).toBe(SortDirection.Ascending);
  });
});

describe("isOfferedForAttaching", () => {
  const letter = { type: "cover_letter" as const, title: "Anschreiben Kestrel Robotics" };

  it("offers every document for blank text and no type", () => {
    expect(isOfferedForAttaching(letter, null, "  ")).toBe(true);
  });

  it("ignores accents", () => {
    const summary = { type: "cv" as const, title: "Résumé für Zürich" };

    expect(isOfferedForAttaching(summary, null, "resume fur zurich")).toBe(true);
  });

  it("finds the text in the title, ignoring case", () => {
    expect(isOfferedForAttaching(letter, null, "kestrel")).toBe(true);
    expect(isOfferedForAttaching(letter, null, "nordlicht")).toBe(false);
  });

  it("keeps only the chosen type", () => {
    expect(isOfferedForAttaching(letter, "cover_letter", "")).toBe(true);
    expect(isOfferedForAttaching(letter, "cv", "kestrel")).toBe(false);
  });
});
