'use client'

import type { ReactNode } from 'react'
import { useApp } from './app-context'
import { cn } from '@/lib/cn'

/** Wraps an avatar and shows a green dot when the person is online (workspace presence). */
export function OnlineDot({ id, children }: { id: string; children: ReactNode }) {
  const { onlineIds } = useApp()
  const on = onlineIds.has(id)
  return (
    <span className="relative inline-flex">
      {children}
      <span className={cn('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white', on ? 'bg-[#2e9e6b]' : 'bg-[#b7bcc2]')} />
    </span>
  )
}
