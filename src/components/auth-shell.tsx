import type { ReactNode } from 'react'
import { Zee } from './zee'

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/zest-logo.jpg" alt="Zest Sketchpad" className="h-11 w-11 rounded-xl" />
          <span className="text-lg font-semibold tracking-tight">ZestHub</span>
        </div>
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky/15" />
        <div className="flex flex-col items-start gap-8">
          <div className="zh-float rounded-[32px] bg-sky-soft/10 p-8">
            <Zee size={150} mood="happy" />
          </div>
          <h2 className="max-w-md text-5xl font-semibold leading-[1.05] tracking-tight">Where Zest Sketchpad builds together</h2>
          <p className="max-w-sm text-base text-white/60">Chat, ideas, projects and ZestBot, in one calm workspace for the team.</p>
        </div>
        <p className="text-xs text-white/40">Internal workspace · Bengaluru</p>
      </aside>
      <main className="flex items-center justify-center bg-white px-6 py-10 sm:px-12">
        <div className="flex w-full max-w-sm flex-col gap-7">
          <div className="flex items-center gap-3 lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/zest-logo.jpg" alt="Zest Sketchpad" className="h-11 w-11 rounded-xl" />
            <span className="text-lg font-semibold tracking-tight">ZestHub</span>
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="text-[30px] font-semibold leading-tight tracking-tight">{title}</h1>
            {subtitle && <p className="text-[15px] text-mute">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
