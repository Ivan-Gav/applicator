/**
 * `value` as one of `allowed`. The CHECK constraints keep such columns in
 * range; a value outside it means the schema and the domain have drifted apart.
 * `column` is table-qualified.
 */
export function toOneOf<T extends string>(allowed: readonly T[], value: string, column: string): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`${column} holds unknown value "${value}"`);
  }
  return value as T;
}
