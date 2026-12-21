'use client'

import { createContext, useContext } from 'react'

export type Me = { id: string; name: string; email: string; avatar: string | null; role: 'admin' | 'member' | 'guest' }
type Ctx = { me: Me; onlineIds: Set<string> }

export const AppCtx = createContext<Ctx | null>(null)

export function useApp() {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp outside AppShell')
  return c
}
