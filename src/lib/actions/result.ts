/** Discriminated result returned by server actions so validation/plan errors
 *  survive Next.js production error sanitization (thrown Errors are stripped). */
export type ActionResult<T = void> =
  | (T extends void ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: string };

export function actionOk(): ActionResult<void>;
export function actionOk<T>(data: T): ActionResult<T>;
export function actionOk<T>(data?: T): ActionResult<T> {
  return (data === undefined ? { ok: true } : { ok: true, data }) as ActionResult<T>;
}

export function actionErr(error: string): ActionResult<never> {
  return { ok: false, error };
}

/** Client-side helper: throws `new Error(result.error)` on `{ ok: false }` so
 *  existing `try/catch` + `toast.error` handlers receive the real server message
 *  in production. */
export function unwrapActionResult<T>(result: ActionResult<T>): T extends void ? void : T {
  if (!result.ok) {
    throw new Error(result.error);
  }
  return ("data" in result ? result.data : undefined) as T extends void ? void : T;
}
