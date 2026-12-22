import type { Source } from './tools'

type Hit = Source & { summary: string }
async function read(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'ZestHub-Ideas' }, redirect: 'error' })
  if (!res.ok) throw new Error('Source unavailable')
  return res.json()
}

export async function inspirations(topic: string): Promise<Hit[]> {
  const q = encodeURIComponent(topic)
  const [github, hn] = await Promise.all([
    read('https://api.github.com/search/repositories?per_page=4&q=' + q).catch(() => null),
    read('https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=4&query=' + q).catch(() => null),
  ])
  const hits: Hit[] = []
  for (let i = 0; i < 4; i++) {
    const repo = github?.items?.[i]
    if (repo && /^[\w.-]+\/[\w.-]+$/.test(repo.full_name)) {
      hits.push({ type: 'web', id: 'gh-' + repo.id, title: 'GitHub · ' + repo.full_name,
        href: 'https://github.com/' + repo.full_name, summary: String(repo.description ?? '').slice(0, 320) })
    }
    const story = hn?.hits?.[i]
    if (story?.title && /^\d+$/.test(story.objectID)) {
      hits.push({ type: 'web', id: 'hn-' + story.objectID, title: 'HN · ' + String(story.title).slice(0, 140),
        href: 'https://news.ycombinator.com/item?id=' + story.objectID, summary: String(story.story_text ?? '').replace(/<[^>]*>/g, ' ').slice(0, 320) })
    }
  }
  return hits.slice(0, 6)
}
