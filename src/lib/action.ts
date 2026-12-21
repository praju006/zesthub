import { z } from 'zod'

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string }

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data })
export const fail = (error: string): ActionResult<never> => ({ ok: false, error })

export function errMsg(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? 'Invalid input'
  if (e instanceof Error) return e.message
  return 'Something went wrong'
}

/** Runs fn and converts thrown errors into { ok:false, error }. Never wrap redirect() in this. */
export async function guarded<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return ok(await fn())
  } catch (e) {
    return fail(errMsg(e))
  }
}

/** Throws on a Supabase error, returns the (non-null) data otherwise. */
export function unwrap<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message)
  return res.data as NonNullable<T>
}

export function unwrapOk(res: { error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message)
}
