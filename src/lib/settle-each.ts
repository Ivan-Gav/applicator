export type SettledItems<T> = {
  succeeded: T[];
  failed: T[];
};

/**
 * Runs `task` once for each item, at most `concurrency` at a time. An item
 * fails when its task resolves false or rejects; the others still run. Each
 * list keeps the items' order.
 */
export async function settleEach<T>(
  items: readonly T[],
  task: (item: T) => Promise<boolean>,
  concurrency: number,
): Promise<SettledItems<T>> {
  const hasSucceeded: boolean[] = [];
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      try {
        hasSucceeded[index] = await task(items[index] as T);
      } catch {
        hasSucceeded[index] = false;
      }
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, runWorker));
  return {
    succeeded: items.filter((_item, index) => hasSucceeded[index]),
    failed: items.filter((_item, index) => !hasSucceeded[index]),
  };
}
