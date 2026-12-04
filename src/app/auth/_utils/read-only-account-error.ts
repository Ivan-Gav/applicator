// Next.js passes a server error's digest to the client unchanged.
const READ_ONLY_ACCOUNT_DIGEST = "READ_ONLY_ACCOUNT";

/** A read-only account asked to change its data. */
export class ReadOnlyAccountError extends Error {
  readonly digest = READ_ONLY_ACCOUNT_DIGEST;

  constructor() {
    super("This account is read-only; nothing was changed");
    this.name = "ReadOnlyAccountError";
  }
}
