'use client'

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle } from 'lucide-react'

type Kind = 'ok' | 'error'
type Toast = { id: number; msg: string; kind: Kind }
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {})

export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((msg: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((t) => [...t, { id, msg, kind }])
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 3800)
  }, [])

  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className="zh-fade pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-lg"
          >
            {t.kind === 'ok' ? <CheckCircle2 size={16} className="text-sky" /> : <AlertCircle size={16} className="text-[#f5a3a0]" />}
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}
