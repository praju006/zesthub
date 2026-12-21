'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, Eraser, Hand, Presentation, Trash2 } from 'lucide-react'
import { Avatar } from './ui'
import { useApp } from './app-context'
import { useToast } from './toast'
import { btnGhost, btnPrimary } from './styles'
import { cn } from '@/lib/cn'
import { useWhiteboardRoom } from '@/hooks/use-whiteboard-room'
import { endWhiteboardSession, saveWhiteboardSnapshot, setPresenting } from '@/actions/whiteboard'

type Stroke = { id: string; color: string; width: number; pts: [number, number][] }
const COLORS = ['#0A0A0A', '#1D4663', '#4f9fd4', '#d9534f', '#2e9e6b']
const W = 1600
const H = 1000

/** Dependency-free freehand whiteboard. Strokes are transported through the room hook and autosaved by the host. */
export function WhiteboardRoom({ session, isHost }: { session: any; isHost: boolean }) {
  const { me } = useApp()
  const toast = useToast()
  const ended = session.status === 'ended'
  const initial: Stroke[] = Array.isArray(session.snapshot) ? session.snapshot : []
  const strokes = useRef<Stroke[]>(initial)
  const live = useRef<Stroke | null>(null)
  const cvs = useRef<HTMLCanvasElement>(null)
  const [color, setColor] = useState(COLORS[0])
  const [erase, setErase] = useState(false)
  const [, bump] = useState(0)
  const dirty = useRef(false)

  const draw = useCallback(() => {
    const c = cvs.current; if (!c) return
    const g = c.getContext('2d')!
    g.clearRect(0, 0, W, H)
    g.lineCap = 'round'; g.lineJoin = 'round'
    for (const s of [...strokes.current, ...(live.current ? [live.current] : [])]) {
      g.strokeStyle = s.color; g.lineWidth = s.width
      g.beginPath()
      s.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      if (s.pts.length === 1) g.lineTo(s.pts[0][0] + 0.1, s.pts[0][1])
      g.stroke()
    }
  }, [])

  const meP = useMemo(() => ({ id: me.id, name: me.name, avatar: me.avatar }), [me.id, me.name, me.avatar])
  const room = useWhiteboardRoom(session.id, meP, isHost, {
    onDocUpdate: (p: any) => {
      if (p.type === 'stroke') strokes.current = [...strokes.current.filter((s) => s.id !== p.stroke.id), p.stroke]
      if (p.type === 'clear') strokes.current = []
      if (p.type === 'undo') strokes.current = strokes.current.filter((s) => s.id !== p.id)
      draw()
    },
    onSnapshotRequested: (from) => room.sendDocSnapshot(from, strokes.current),
    onDocSnapshot: (snap) => { if (Array.isArray(snap)) { strokes.current = snap as Stroke[]; draw() } },
    onPresentingChange: () => {},
  })

  useEffect(draw, [draw])

  // host autosave
  useEffect(() => {
    if (!isHost || ended) return
    const t = setInterval(() => { if (dirty.current) { dirty.current = false; saveWhiteboardSnapshot(session.id, strokes.current) } }, 8000)
    return () => clearInterval(t)
  }, [isHost, ended, session.id])

  const pos = (e: React.PointerEvent) => {
    const r = cvs.current!.getBoundingClientRect()
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)] as [number, number]
  }

  function down(e: React.PointerEvent) {
    if (ended) return
    cvs.current!.setPointerCapture(e.pointerId)
    live.current = { id: crypto.randomUUID(), color: erase ? '#ffffff' : color, width: erase ? 28 : 4, pts: [pos(e)] }
    draw()
  }
  function move(e: React.PointerEvent) {
    if (!live.current) return
    live.current.pts.push(pos(e)); draw()
  }
  function up() {
    const s = live.current; if (!s) return
    live.current = null
    strokes.current = [...strokes.current, s]; dirty.current = true
    room.sendDocUpdate({ type: 'stroke', stroke: s }); bump((n) => n + 1)
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/whiteboard" className="mb-1 inline-flex items-center gap-1 text-[13px] text-mute hover:text-ink"><ChevronLeft size={14} /> Whiteboard</Link>
          <h1 className="text-2xl font-semibold tracking-tight">{session.title} {ended && <span className="text-sm font-normal text-mute">(ended)</span>}</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">{room.participants.map((p) => <span key={p.id} title={p.name + (p.handRaised ? ' ✋' : '')} className="relative"><Avatar name={p.name} src={p.avatar} size={30} className="rounded-full ring-2 ring-white" />{p.handRaised && <span className="absolute -right-1 -top-1 text-xs">✋</span>}</span>)}</div>
          {!ended && <button className={btnGhost} onClick={() => room.toggleHand()}><Hand size={15} /> Hand</button>}
          {isHost && !ended && <>
            <button className={room.presenting ? btnPrimary : btnGhost} onClick={async () => { const next = !room.presenting; room.setPresenting(next); await setPresenting(session.id, next) }}><Presentation size={15} /> {room.presenting ? 'Presenting' : 'Present'}</button>
            <button className={btnGhost} onClick={async () => { const r = await endWhiteboardSession(session.id, strokes.current); toast(r.ok ? 'Session ended' : r.error, r.ok ? 'ok' : 'error'); if (r.ok) location.reload() }}>End</button>
          </>}
        </div>
      </div>

      {!ended && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2">
          {COLORS.map((c) => <button key={c} aria-label={`Colour ${c}`} onClick={() => { setColor(c); setErase(false) }} className={cn('h-8 w-8 rounded-full border-2', color === c && !erase ? 'border-sky-deep' : 'border-white ring-1 ring-line')} style={{ background: c }} />)}
          <button className={cn('flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm', erase ? 'bg-sky text-ink' : 'hover:bg-canvas')} onClick={() => setErase((v) => !v)}><Eraser size={15} /> Eraser</button>
          <button className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm hover:bg-canvas" onClick={() => { const last = strokes.current.at(-1); if (!last) return; strokes.current = strokes.current.slice(0, -1); dirty.current = true; room.sendDocUpdate({ type: 'undo', id: last.id }); draw() }}>Undo</button>
          <button className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-[#8a1c1c] hover:bg-canvas" onClick={() => { strokes.current = []; dirty.current = true; room.sendDocUpdate({ type: 'clear' }); draw() }}><Trash2 size={15} /> Clear</button>
          <div className="ml-auto flex gap-1">{['👍', '🎉', '❤️', '🤔'].map((e) => <button key={e} onClick={() => room.sendReaction(e)} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-canvas">{e}</button>)}</div>
        </div>
      )}

      <div className="relative overflow-hidden rounded-[20px] border border-line bg-white">
        <canvas ref={cvs} width={W} height={H} className="block aspect-[16/10] w-full touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-2">{room.reactions.map((r) => <span key={r.id} className="zh-fade text-3xl">{r.emoji}</span>)}</div>
      </div>
    </div>
  )
}
