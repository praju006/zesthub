import type { ReactNode } from 'react'
import { cn, initials } from '@/lib/cn'
import { TONE, STATUS_TONE, label, type Tone } from './styles'

const AVATAR_BG = ['bg-ink text-white', 'bg-sky text-ink', 'bg-[#e8eaed] text-ink']

export function Avatar({
  name,
  src,
  size = 32,
  online,
  className,
}: {
  name?: string | null
  src?: string | null
  size?: number
  online?: boolean
  className?: string
}) {
  const seed = (name ?? '?').split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name ?? ''} className="h-full w-full rounded-full object-cover" />
      ) : (
        <span
          className={cn('flex h-full w-full items-center justify-center rounded-full font-semibold', AVATAR_BG[seed % 3])}
          style={{ fontSize: Math.max(10, size * 0.36) }}
          aria-label={name ?? undefined}
        >
          {initials(name)}
        </span>
      )}
      {online !== undefined && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-white',
            online ? 'bg-[#2e9e6b]' : 'bg-[#b7bcc2]',
          )}
          style={{ width: Math.max(8, size * 0.3), height: Math.max(8, size * 0.3) }}
        />
      )}
    </span>
  )
}

export function Badge({ tone = 'grey', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold', TONE[tone], className)}>
      {children}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'grey'}>{label(status)}</Badge>
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('zh-skeleton rounded-xl', className)} />
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[20px] border border-dashed border-[#d9dce0] bg-white px-6 py-12 text-center">
      <p className="text-sm font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-mute">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight md:text-[32px]">{title}</h1>
        {subtitle && <p className="text-sm text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}
