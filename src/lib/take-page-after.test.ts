import { describe, expect, it } from "vitest";
import { takePageAfter } from "./take-page-after";

const items = ["a", "b", "c", "d", "e"].map((id) => ({ id }));

describe("takePageAfter", () => {
  it("starts at the first item without an id to follow", () => {
    expect(takePageAfter(items, undefined, 2)).toEqual({
      items: [{ id: "a" }, { id: "b" }],
      hasMore: true,
    });
  });

  it("starts right after the item with the id", () => {
    expect(takePageAfter(items, "b", 2)).toEqual({
      items: [{ id: "c" }, { id: "d" }],
      hasMore: true,
    });
  });

  it("says nothing more follows when the page reaches the last item", () => {
    expect(takePageAfter(items, "c", 2)).toEqual({
      items: [{ id: "d" }, { id: "e" }],
      hasMore: false,
    });
  });

  it("returns an empty last page after the last item", () => {
    expect(takePageAfter(items, "e", 2)).toEqual({ items: [], hasMore: false });
  });

  it("walks every item once, page by page", () => {
    const walked: string[] = [];
    let afterId: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const page = takePageAfter(items, afterId, 2);
      walked.push(...(page?.items.map(({ id }) => id) ?? []));
      afterId = page?.items.at(-1)?.id;
      hasMore = page?.hasMore ?? false;
    }

    expect(walked).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("returns null when no item has the id", () => {
    expect(takePageAfter(items, "z", 2)).toBeNull();
  });
});
