import type { User } from "./model";

/** Whether the user may create, change or delete any of their data. */
export function canWrite(user: Pick<User, "isReadOnly">): boolean {
  return !user.isReadOnly;
}
