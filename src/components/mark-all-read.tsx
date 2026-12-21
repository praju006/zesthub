'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { markAllNotificationsRead } from '@/actions/notifications'
import { btnGhost } from './styles'

export function MarkAllRead() {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      disabled={pending}
      className={btnGhost}
      onClick={() => start(async () => { await markAllNotificationsRead(); router.refresh() })}
    >
      Mark all read
    </button>
  )
}
