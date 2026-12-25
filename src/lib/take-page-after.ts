export type Page<T> = {
  items: T[];
  /** Whether more items follow the last one. */
  hasMore: boolean;
};

/**
 * At most `size` items, starting right after the item whose id is `afterId`,
 * or at the first when it is undefined. `null` when no item has that id.
 */
export function takePageAfter<T extends { id: string }>(
  items: readonly T[],
  afterId: string | undefined,
  size: number,
): Page<T> | null {
  const start = afterId === undefined ? 0 : items.findIndex(({ id }) => id === afterId) + 1;
  if (afterId !== undefined && start === 0) {
    return null;
  }
  return { items: items.slice(start, start + size), hasMore: start + size < items.length };
}
