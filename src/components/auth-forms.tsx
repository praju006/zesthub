'use client'

import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import { MailCheck } from 'lucide-react'
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  updatePassword,
} from '@/actions/auth'
import { btnGhost, btnPrimary, input } from './styles'
import { Field } from './modal'
import { cn } from '@/lib/cn'

function ErrorLine({ state }: { state: { ok: boolean; error?: string } | null }) {
  if (!state || state.ok) return null
  return <p role="alert" className="rounded-xl bg-[#fde4e2] px-3.5 py-2.5 text-sm text-[#8a1c1c]">{state.error}</p>
}

export function GoogleButton() {
  return (
    <form action={signInWithGoogle}>
      <button type="submit" className={`${btnGhost} h-12 w-full gap-3 text-[15px] font-semibold`}>
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-soft text-xs font-bold text-sky-deep">G</span>
        Continue with Google
      </button>
    </form>
  )
}

const Divider = () => (
  <div className="flex items-center gap-3 text-xs text-mute">
    <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
  </div>
)

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const [state, action, pending] = useActionState(signInWithEmail, null)
  return (
    <div className="flex flex-col gap-5">
      <GoogleButton />
      <Divider />
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next ?? '/'} />
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" placeholder="you@zestsketchpad.in" className={input} />
        </Field>
        <Field label="Password">
          <input name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" className={input} />
        </Field>
        <Link href="/forgot-password" className="self-end text-[13px] font-medium text-sky-deep">Forgot password?</Link>
        {error && <p role="alert" className="rounded-xl bg-[#fde4e2] px-3.5 py-2.5 text-sm text-[#8a1c1c]">{error}</p>}
        <ErrorLine state={state} />
        <button disabled={pending} className={`${btnPrimary} h-12 text-[15px]`}>{pending ? 'Signing in…' : 'Log in'}</button>
      </form>
      <p className="text-center text-sm text-mute">
        New to the team? <Link href="/signup" className="font-semibold text-ink">Create an account</Link>
      </p>
    </div>
  )
}

function strength(pw: string) {
  let s = 0
  if (pw.length >= 8) s++
  if (pw.length >= 12) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++
  return s
}

export function PasswordStrength({ value }: { value: string }) {
  const s = useMemo(() => strength(value), [value])
  const names = ['Too short', 'Weak', 'Okay', 'Good', 'Strong']
  if (!value) return null
  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= s ? (s >= 3 ? 'bg-[#2e9e6b]' : 'bg-sky') : 'bg-line')} />
        ))}
      </div>
      <span className="text-xs text-mute">{names[s]}</span>
    </div>
  )
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUpWithEmail, null)
  const [pw, setPw] = useState('')

  if (state?.ok) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-[20px] bg-sky-soft p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky text-sky-deep"><MailCheck size={22} /></span>
        <h2 className="text-xl font-semibold">Verification sent</h2>
        <p className="text-sm text-sky-deep">{state.data.message ?? 'Check your inbox to verify your email, then sign in.'}</p>
        <Link href="/login" className={`${btnPrimary} mt-1`}>Back to log in</Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <GoogleButton />
      <Divider />
      <form action={action} className="flex flex-col gap-4">
        <Field label="Full name"><input name="full_name" required autoComplete="name" placeholder="Your name" className={input} /></Field>
        <Field label="Work email"><input name="email" type="email" required autoComplete="email" placeholder="you@zestsketchpad.in" className={input} /></Field>
        <Field label="Password">
          <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" value={pw} onChange={(e) => setPw(e.target.value)} className={input} />
        </Field>
        <PasswordStrength value={pw} />
        <ErrorLine state={state} />
        <button disabled={pending} className={`${btnPrimary} h-12 text-[15px]`}>{pending ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="text-center text-sm text-mute">
        Already have an account? <Link href="/login" className="font-semibold text-ink">Log in</Link>
      </p>
    </div>
  )
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null)
  if (state?.ok) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-[20px] bg-sky-soft p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky text-sky-deep"><MailCheck size={22} /></span>
        <p className="text-sm text-sky-deep">{state.data.message}</p>
        <Link href="/login" className={btnPrimary}>Back to log in</Link>
      </div>
    )
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Email"><input name="email" type="email" required placeholder="you@zestsketchpad.in" className={input} /></Field>
      <ErrorLine state={state} />
      <button disabled={pending} className={`${btnPrimary} h-12 text-[15px]`}>{pending ? 'Sending…' : 'Send reset link'}</button>
      <Link href="/login" className="text-center text-sm font-medium text-sky-deep">Back to log in</Link>
    </form>
  )
}

export function ResetForm() {
  const [state, action, pending] = useActionState(updatePassword, null)
  const [pw, setPw] = useState('')
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="New password">
        <input name="password" type="password" required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={input} />
      </Field>
      <PasswordStrength value={pw} />
      <ErrorLine state={state} />
      <button disabled={pending} className={`${btnPrimary} h-12 text-[15px]`}>{pending ? 'Saving…' : 'Update password'}</button>
    </form>
  )
}
