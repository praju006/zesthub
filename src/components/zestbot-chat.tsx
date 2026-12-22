'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUp, Globe, Copy, Lightbulb, RefreshCw, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Zee } from './zee'
import { Markdown } from './markdown'
import { useToast } from './toast'
import { getConversation, rateBotMessage } from '@/actions/zestbot'
import { createIdea } from '@/actions/ideas'
import { cn } from '@/lib/cn'

type Source = { type: string; id: string; title: string; href: string }
type Msg = { id: string; role: 'user' | 'assistant'; content: string; sources?: Source[]; feedback?: number | null; pending?: boolean; tool?: string | null }

const SUGGESTIONS = ['What is due this week?', 'Summarise what changed in the last 24h', 'Which ideas have the most votes?', 'Brainstorm a hackathon idea for AI + 3D']

/** Streaming ZestBot chat. Used full-page on /assistant and inside the floating slide-over. */
export function ZestBotChat({
  conversationId,
  onConversation,
  compact,
}: {
  conversationId: string | null
  onConversation?: (id: string) => void
  compact?: boolean
}) {
  const toast = useToast()
  const [convId, setConvId] = useState<string | null>(conversationId)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [web, setWeb] = useState(false)
  const [topic, setTopic] = useState('')
  const [brainstorm, setBrainstorm] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const abort = useRef<AbortController | null>(null)

  // Load history when the selected conversation changes (skip while we are the ones creating it).
  useEffect(() => {
    if (conversationId === convId) return
    setConvId(conversationId)
    setMsgs([])
    if (!conversationId) return
    let live = true
    getConversation(conversationId).then((r) => {
      if (live && r.ok) setMsgs(r.data.map((m: any) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources ?? [], feedback: m.feedback })))
    })
    return () => {
      live = false
    }
  }, [conversationId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [msgs])

  useEffect(() => () => abort.current?.abort(), [])

  const send = useCallback(
    async (message: string) => {
      const m = message.trim()
      if (!m || busy) return
      if (web && !topic.trim()) return toast('Enter a public search topic first', 'error')
      const question = web ? 'Web ideas · ' + topic.trim() + '\n' + m : m
      setText('')
      setBusy(true)
      const uid = `u${Date.now()}`
      const aid = `a${Date.now()}`
      setMsgs((p) => [...p, { id: uid, role: 'user', content: question }, { id: aid, role: 'assistant', content: '', pending: true }])
      const patch = (fn: (x: Msg) => Msg) => setMsgs((p) => p.map((x) => (x.id === aid ? fn(x) : x)))
      const ctrl = new AbortController()
      abort.current = ctrl
      try {
        const res = await fetch('/api/zestbot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: question, topic: web ? topic.trim() : undefined, conversationId: convId, mode: brainstorm ? 'brainstorm' : 'chat' }),
          signal: ctrl.signal,
        })
        if (!res.ok || !res.body) throw new Error((await res.text().catch(() => '')) || 'ZestBot is unavailable')
        const reader = res.body.getReader()
        const dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          const lines = buf.split('\n')
          buf = lines.pop() ?? ''
          for (const line of lines) {
            if (!line.trim()) continue
            let ev: any
            try {
              ev = JSON.parse(line)
            } catch {
              continue
            }
            if (ev.type === 'conversation') {
              setConvId(ev.id)
              onConversation?.(ev.id)
            } else if (ev.type === 'text') patch((x) => ({ ...x, content: x.content + ev.delta, tool: null }))
            else if (ev.type === 'tool') patch((x) => ({ ...x, tool: ev.name }))
            else if (ev.type === 'sources') patch((x) => ({ ...x, sources: ev.items }))
            else if (ev.type === 'done') patch((x) => ({ ...x, id: ev.messageId ?? x.id, pending: false, tool: null }))
            else if (ev.type === 'error') {
              patch((x) => ({ ...x, content: x.content || ev.error, pending: false, tool: null }))
            }
          }
        }
        patch((x) => ({ ...x, pending: false, tool: null }))
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          patch((x) => ({ ...x, content: x.content || (e as Error).message, pending: false, tool: null }))
          toast((e as Error).message, 'error')
        }
      } finally {
        setBusy(false)
      }
    },
    [busy, convId, brainstorm, web, topic, onConversation, toast],
  )

  const lastUser = [...msgs].reverse().find((m) => m.role === 'user')?.content

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn('flex-1 overflow-y-auto', compact ? 'px-4 py-4' : 'px-4 py-6 md:px-8')}>
        {msgs.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col items-center gap-4 pt-6 text-center">
            <Zee size={compact ? 84 : 112} mood="happy" />
            <div>
              <h2 className="text-xl font-semibold">Hi, I&apos;m Zee</h2>
              <p className="mt-1 text-sm text-mute">Ask me about your projects, tasks, ideas and chats. I only use what&apos;s in ZestHub.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-line bg-white px-3.5 py-2 text-[13px] hover:bg-sky-soft">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {msgs.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-white">{m.content}</div>
                </div>
              ) : (
                <div key={m.id} className="flex gap-3">
                  <Zee size={32} head mood={m.pending ? 'thinking' : 'idle'} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    {m.tool && (
                      <p className="mb-1 flex items-center gap-1.5 text-xs text-mute">
                        <Sparkles size={12} /> Looking through {m.tool.replace(/_/g, ' ')}…
                      </p>
                    )}
                    {m.content ? <Markdown text={m.content} /> : m.pending && !m.tool ? <Dots /> : null}
                    {!!m.sources?.length && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.sources.map((s) => (
                          <Link key={s.type + s.id} href={s.href} target={s.type === "web" ? "_blank" : undefined} rel="noopener noreferrer" className="max-w-full break-words rounded-full bg-sky-soft px-2.5 py-1 text-xs font-medium text-sky-deep hover:bg-sky">
                            {s.title}
                          </Link>
                        ))}
                      </div>
                    )}
                    {!m.pending && m.content && (
                      <div className="mt-2 flex items-center gap-1 text-mute">
                        <Mini label="Copy" onClick={() => navigator.clipboard.writeText(m.content).then(() => toast('Copied'))}>
                          <Copy size={14} />
                        </Mini>
                        <Mini label="Regenerate" onClick={() => lastUser && send(lastUser)}>
                          <RefreshCw size={14} />
                        </Mini>
                        <Mini
                          label="Save as idea"
                          onClick={async () => {
                            const r = await createIdea({ title: (lastUser ?? 'ZestBot idea').slice(0, 100), pitch: m.content.slice(0, 480), tags: ['zestbot'] })
                            toast(r.ok ? 'Saved to Ideas' : r.error, r.ok ? 'ok' : 'error')
                          }}
                        >
                          <Lightbulb size={14} />
                        </Mini>
                        {/^[0-9a-f-]{36}$/.test(m.id) && (
                          <>
                            <Mini label="Good answer" active={m.feedback === 1} onClick={() => rate(m, 1)}>
                              <ThumbsUp size={14} />
                            </Mini>
                            <Mini label="Bad answer" active={m.feedback === -1} onClick={() => rate(m, -1)}>
                              <ThumbsDown size={14} />
                            </Mini>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <div className="border-t border-line bg-white p-3 md:p-4">
        <div className="mx-auto mb-2 max-w-3xl">
          <button type="button" disabled={busy} aria-pressed={web} onClick={() => setWeb(!web)}
            className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium', web ? 'border-sky bg-sky-soft text-sky-deep' : 'border-line text-mute')}>
            <Globe size={14} /> Web ideas{web ? ' · On' : ''}
          </button>
          {web && <div className="mt-2">
            <input aria-label="Public search topic" className="w-full rounded-lg border border-line px-3 py-2 text-sm" placeholder="Public keywords, e.g. robotics" maxLength={100} value={topic} onChange={e => setTopic(e.target.value)} />
            <p className="mt-1 text-xs text-mute">Only these keywords go to GitHub and Hacker News. This turn skips workspace tools and chat history.</p>
          </div>}
        </div>
        <form
          className="mx-auto flex max-w-3xl items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
        >
          <button
            type="button"
            disabled={web} onClick={() => setBrainstorm((b) => !b)}
            aria-pressed={brainstorm}
            title="Brainstorm mode"
            className={cn('flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium', brainstorm ? 'border-[#43297a] bg-[#ece6fb] text-[#43297a]' : 'border-line text-mute hover:bg-canvas')}
          >
            <Lightbulb size={15} />
            <span className="hidden sm:inline">Brainstorm</span>
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(text)
              }
            }}
            rows={1}
            placeholder={web ? "What kind of ideas do you want?" : "Ask ZestBot…"}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-[#d9dce0] px-3.5 py-2.5 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-sky"
          />
          <button disabled={busy || !text.trim()} aria-label="Send" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink text-white disabled:opacity-40">
            <ArrowUp size={18} />
          </button>
        </form>
      </div>
    </div>
  )

  function rate(m: Msg, v: 1 | -1) {
    const next = m.feedback === v ? null : v
    setMsgs((p) => p.map((x) => (x.id === m.id ? { ...x, feedback: next } : x)))
    rateBotMessage(m.id, next)
  }
}

function Mini({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn('flex h-8 w-8 items-center justify-center rounded-lg hover:bg-canvas', active && 'bg-sky-soft text-sky-deep')}>
      {children}
    </button>
  )
}

function Dots() {
  return (
    <span className="inline-flex gap-1 py-2" aria-label="ZestBot is thinking">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 rounded-full bg-sky-deep" style={{ animation: `zh-dot 1s ${i * 0.15}s infinite` }} />
      ))}
    </span>
  )
}
