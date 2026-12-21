// Shared class strings (no 'use client' so server components can import them too).
export const btn =
  'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50'
export const btnPrimary = `${btn} bg-ink text-white hover:bg-black/80`
export const btnSoft = `${btn} bg-sky text-ink hover:bg-sky/80`
export const btnGhost = `${btn} border border-line bg-white text-ink hover:bg-canvas`
export const input =
  'h-11 w-full rounded-xl border border-[#d9dce0] bg-white px-3.5 text-sm outline-none transition placeholder:text-[#8a9096] focus:border-ink focus:ring-2 focus:ring-sky'
export const card = 'rounded-[20px] border border-line bg-white'

// Status colour system: grey = planned/raw, blue = in progress, amber = review,
// green = done/approved, red = blocked/urgent, purple = AI.
export const TONE = {
  grey: 'bg-[#f0f1f3] text-[#4a4f55]',
  blue: 'bg-sky-soft text-sky-deep',
  amber: 'bg-[#fff1d6] text-[#6b4200]',
  green: 'bg-[#dcf3e7] text-[#14532d]',
  red: 'bg-[#fde4e2] text-[#8a1c1c]',
  purple: 'bg-[#ece6fb] text-[#43297a]',
} as const
export type Tone = keyof typeof TONE

export const STATUS_TONE: Record<string, Tone> = {
  planning: 'grey',
  in_progress: 'blue',
  in_review: 'amber',
  delivered: 'green',
  on_hold: 'red',
  todo: 'grey',
  review: 'amber',
  done: 'green',
  raw: 'grey',
  exploring: 'blue',
  validated: 'green',
  building: 'blue',
  shelved: 'grey',
  urgent: 'red',
  high: 'amber',
  medium: 'blue',
  low: 'grey',
}

export const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
