/**
 * Exhaustiveness check for a `switch` over a union: call it in the `default`
 * branch. When every member is handled the value is narrowed to `never` and
 * this compiles; when a member is added to the union and not handled, the
 * call no longer type-checks, so the gap is caught at build time instead of
 * silently falling through at runtime.
 *
 * @param value - The narrowed value; `never` once all cases are handled.
 * @returns Never returns.
 * @throws Error if reached at runtime (data that escaped the types, e.g. an old client).
 *
 * @example
 * switch (res.reason) {
 *   case "not_found": return notFound();
 *   case "own": return badRequest();
 *   default: return assertNever(res);
 * }
 */
export function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}
