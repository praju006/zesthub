'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, X } from 'lucide-react'
import { completeOnboarding } from '@/actions/auth'
import { createUploadTarget } from '@/actions/storage'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from './ui'
import { Field } from './modal'
import { btnPrimary, input } from './styles'
import { cn } from '@/lib/cn'
import { useToast } from './toast'

const ROLES = ['Developer', '3D Artist', 'Game Dev', 'Designer', 'Project Manager', 'Other'] as const

export function OnboardingForm({ defaultName, defaultAvatar }: { defaultName: string; defaultAvatar: string | null }) {
  const router = useRouter()
  const toast = useToast()
  const [name, setName] = useState(defaultName)
  const [role, setRole] = useState<(typeof ROLES)[number]>('Developer')
  const [skills, setSkills] = useState<string[]>([])
  const [skill, setSkill] = useState('')
  const [avatar, setAvatar] = useState<string | null>(defaultAvatar)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)

  async function onFile(file: File) {
    setUploading(true)
    const t = await createUploadTarget('avatars', file.name)
    if (!t.ok) {
      toast(t.error, 'error')
      setUploading(false)
      return
    }
    const supabase = createClient()
    const up = await supabase.storage.from(t.data.bucket).uploadToSignedUrl(t.data.path, t.data.token, file)
    if (up.error) toast(up.error.message, 'error')
    else setAvatar(supabase.storage.from(t.data.bucket).getPublicUrl(t.data.path).data.publicUrl)
    setUploading(false)
  }

  function addSkill() {
    const s = skill.trim()
    if (s && !skills.includes(s) && skills.length < 20) setSkills([...skills, s])
    setSkill('')
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    start(async () => {
      const res = await completeOnboarding({ full_name: name, team_role: role, skills, avatar_url: avatar })
      if (!res.ok) return setError(res.error)
      router.replace('/')
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-md flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[30px] font-semibold leading-tight tracking-tight">Set up your profile</h1>
        <p className="text-[15px] text-mute">Tell the team who you are. You can change this later.</p>
      </div>

      <div className="flex items-center gap-4">
        <Avatar name={name} src={avatar} size={72} />
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium hover:bg-canvas">
          <Camera size={16} /> {uploading ? 'Uploading…' : 'Upload photo'}
        </button>
      </div>

      <Field label="Display name"><input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} className={input} /></Field>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium">Your role</span>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <button type="button" key={r} onClick={() => setRole(r)} aria-pressed={role === r}
              className={cn('h-10 rounded-full border px-4 text-sm font-medium transition', role === r ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:bg-canvas')}>
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium">Skills</span>
        <div className="flex gap-2">
          <input value={skill} onChange={(e) => setSkill(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="Type a skill and press Enter" className={input} />
        </div>
        <div className="flex flex-wrap gap-2">
          {skills.map((s) => (
            <span key={s} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-sky-soft pl-3 pr-2 text-[13px] font-medium text-sky-deep">
              {s}
              <button type="button" aria-label={`Remove ${s}`} onClick={() => setSkills(skills.filter((x) => x !== s))}><X size={14} /></button>
            </span>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-[#fde4e2] px-3.5 py-2.5 text-sm text-[#8a1c1c]">{error}</p>}
      <button disabled={pending || uploading} className={`${btnPrimary} h-12 text-[15px]`}>{pending ? 'Saving…' : 'Enter ZestHub'}</button>
    </form>
  )
}
