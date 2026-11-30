// Next.js passes a server error's digest to the client unchanged.
export const READ_ONLY_ACCOUNT_DIGEST = "READ_ONLY_ACCOUNT";

/**
 * A read-only account asked to change its data. Must stay free of imports:
 * client components import it to recognise the refusal.
 */
export class ReadOnlyAccountError extends Error {
  readonly digest = READ_ONLY_ACCOUNT_DIGEST;

  constructor() {
    super("This account is read-only; nothing was changed");
    this.name = "ReadOnlyAccountError";
  }
}

export function isReadOnlyAccount(error: { digest?: string }): boolean {
  return error.digest === READ_ONLY_ACCOUNT_DIGEST;
}
