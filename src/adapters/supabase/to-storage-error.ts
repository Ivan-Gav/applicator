/** The error a failed Supabase call is thrown as; `operation` names the call. */
export function toStorageError(operation: string, error: { message: string }): Error {
  return new Error(`Supabase ${operation} failed: ${error.message}`, { cause: error });
}
