/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback = '/') {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback
}

/** Strip characters that could break PostgREST filter strings or ilike patterns. */
export function cleanSearch(q: string) {
  return q.replace(/[%_,()*\\]/g, ' ').trim()
}

export function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)
}
