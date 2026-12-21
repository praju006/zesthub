const STOP = new Set(['the','and','for','with','what','whats','who','how','when','where','which','status','about','this','that','are','our','have','has','was','were','can','you','tell','give','show','from','into','all','any','does','did','last','new'])

/** Natural-language question -> loose `a or b or c` websearch query. */
export function toOrQuery(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
  return Array.from(new Set(words)).slice(0, 8).join(' or ')
}
