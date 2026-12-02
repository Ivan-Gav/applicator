import { waitsLong } from "@/domain/application/list";
import type { WaitingFields } from "@/domain/application/rules";

/**
 * The colour and weight of a count of days waiting: a long wait, as
 * {@link waitsLong} judges, stands out; a shorter one, or none, recedes.
 */
export function getWaitingEmphasisClass(application: WaitingFields, now: Date): string {
  return waitsLong(application, now) ? "font-semibold text-foreground" : "text-muted-foreground";
}
