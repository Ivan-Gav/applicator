import type { User } from "@/domain/user/model";
import { canWrite } from "@/domain/user/rules";
import { ReadOnlyAccountError } from "./read-only-account-error";
import { requireUser } from "./require-user";

/**
 * requireUser() for actions that change data. Throws ReadOnlyAccountError
 * for a user who may not write, before anything is read or stored.
 */
export async function requireWriter(): Promise<User> {
  const user = await requireUser();
  if (!canWrite(user)) {
    throw new ReadOnlyAccountError();
  }
  return user;
}
