import { Fragment, type ReactNode } from 'react'

// Small dependency-free markdown for ZestBot answers: paragraphs, headings, lists,
// tables, fenced code, **bold**, `code`.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
      return (
        <code key={i} className="rounded bg-[#f0f1f3] px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      )
    return <Fragment key={i}>{part}</Fragment>
  })
}

const isRow = (l: string) => l.trim().startsWith('|') && l.trim().endsWith('|')
const cells = (l: string) => l.trim().slice(1, -1).split('|').map((c) => c.trim())

function TextBlock({ text }: { text: string }) {
  const lines = text.split('\n')
  const out: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }

    if (isRow(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const head = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && isRow(lines[i])) rows.push(cells(lines[i++]))
      out.push(
        <div key={out.length} className="my-2 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#f4f5f7] text-xs text-mute">
              <tr>{head.map((h, k) => <th key={k} className="px-3 py-2 font-semibold">{inline(h)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, k) => (
                <tr key={k} className="border-t border-[#f0f1f3]">
                  {r.map((c, j) => <td key={j} className="px-3 py-2">{inline(c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }

    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line)
      const items: string[] = []
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''))
      const Tag = ordered ? 'ol' : 'ul'
      out.push(
        <Tag key={out.length} className={`my-2 flex flex-col gap-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>
          {items.map((t, k) => <li key={k}>{inline(t)}</li>)}
        </Tag>,
      )
      continue
    }

    const h = line.match(/^(#{1,4})\s+(.*)$/)
    if (h) {
      out.push(<p key={out.length} className="mb-1 mt-3 text-[15px] font-semibold">{inline(h[2])}</p>)
      i++
      continue
    }

    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !isRow(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !/^#{1,4}\s/.test(lines[i])) para.push(lines[i++])
    out.push(<p key={out.length} className="my-1.5">{inline(para.join(' '))}</p>)
  }
  return <>{out}</>
}

export function Markdown({ text }: { text: string }) {
  const parts = text.split('```')
  return (
    <div className="text-sm leading-relaxed">
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="my-2 overflow-x-auto rounded-xl border border-line bg-[#f4f5f7] p-3 font-mono text-[12.5px] leading-relaxed">
            {p.replace(/^[a-z0-9+-]*\n/i, '')}
          </pre>
        ) : (
          <TextBlock key={i} text={p} />
        ),
      )}
    </div>
  )
}
