export const SortDirection = {
  Ascending: "asc",
  Descending: "desc",
} as const;
export type SortDirection = (typeof SortDirection)[keyof typeof SortDirection];

export function reverseDirection(direction: SortDirection): SortDirection {
  return direction === SortDirection.Ascending ? SortDirection.Descending : SortDirection.Ascending;
}
