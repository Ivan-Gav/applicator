// Next.js passes a server error's digest to the client unchanged.
export const readOnlyAccountDigest = "READ_ONLY_ACCOUNT";

/**
 * A read-only account asked to change its data. Must stay free of imports:
 * client components import it to recognise the refusal.
 */
export class ReadOnlyAccountError extends Error {
  readonly digest = readOnlyAccountDigest;

  constructor() {
    super("This account is read-only; nothing was changed");
    this.name = "ReadOnlyAccountError";
  }
}

export function isReadOnlyAccount(error: { digest?: string }): boolean {
  return error.digest === readOnlyAccountDigest;
}
