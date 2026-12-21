# ZestHub backend foundation

Internal workspace for Zest Sketchpad: auth, chat, ideas, projects, hackathons, 3D studio,
game dev, whiteboard and ZestBot. This package is everything **behind** the UI: database,
security rules, server actions, realtime hooks and the bot. Drop the generated UI pages in
`src/app/` and wire them to the actions below.

## 1. Supabase setup (10 minutes)

1. Create a project at supabase.com.
2. **SQL editor**: paste `supabase/migrations/20261219000000_init.sql` and run it once.
   (Or `supabase link` + `supabase db push`.)
3. **Authentication -> Providers**: enable *Email* (keep "Confirm email" ON) and *Google*
   (create OAuth credentials in Google Cloud; callback URL is shown in the Supabase Google provider panel).
4. **Authentication -> URL configuration**: Site URL = your app URL; add
   `http://localhost:3000/auth/callback` and your production `/auth/callback` to Redirect URLs.
5. **Realtime**: in Project Settings -> Realtime, turn OFF "Allow public access"
   (the whiteboard/presence channels are private and protected by the policies in the migration).
6. Copy `.env.example` to `.env.local` and fill in the Supabase keys and ONE bot provider (section 6). No paid AI plan is needed.

## 2. Who can get in

- **The first account to sign up becomes admin** and is auto-approved. Sign up yourself first.
- After that, a new account is approved automatically if its email was **invited**
  (`team.inviteMember`) or its domain is in `allowed_domains` (`team.addAllowedDomain('zestsketchpad.in')`).
- Everyone else lands on `/pending` until an admin approves them (`team.approveMember`).
- Roles: `admin` (manage team), `member` (read/write), `guest` (read-only).

## 3. Run it

```bash
npm install
npm run dev
```

When the UI scaffold arrives, merge its `package.json` with this one (needs `@supabase/ssr`,
`@supabase/supabase-js`, `openai` (used as a generic OpenAI-compatible client), `zod`, `server-only`; later `tldraw` and
`@react-three/fiber` + `@react-three/drei` for the whiteboard and 3D viewer) and keep `src/lib`,
`src/actions`, `src/hooks`, `src/app/auth`, `src/app/api`, `middleware.ts`.
Next.js 16: rename `middleware.ts` to `proxy.ts` and the export `middleware` to `proxy`.

Optional: `npm run db:types` (edit the project ref first) generates typed DB definitions.

## 4. Map: UI page -> server actions

| Page | Actions / hooks |
|---|---|
| /login, /signup, /forgot-password, /reset-password | `actions/auth` (`signInWithEmail`, `signUpWithEmail`, `signInWithGoogle`, `signInWithMagicLink`, `requestPasswordReset`, `updatePassword`); all form actions work with `useActionState` |
| /pending | shows while `profile.approved = false` |
| /onboarding | `completeOnboarding`; avatar via `storage.createUploadTarget('avatars', ...)` |
| App shell | `profile.getMe`, `useWorkspacePresence`, `useNotificationCount`, `dashboard.touchPresence`, `search.globalSearch` (Cmd+K), `signOut` |
| / dashboard | `dashboard.getDashboard`, `zestbot.generateDailyBrief` |
| /chat | `chat.listChannels` (+unread), `listMessages`, `sendMessage`, `listThread`, `toggleReaction`, `togglePin`, `editMessage`, `deleteMessage`, `startDm`, `createChannel`, `markChannelRead`, hooks `useChannelMessages`, `useTyping`; attachments via `createUploadTarget('chat-attachments', name, channelId)` |
| /ideas | `ideas.*` (`listIdeas`, `createIdea`, `toggleVote`, `setIdeaStatus`, `convertIdeaToProject`), `comments.*` |
| /projects | `projects.*`, `tasks.*` (Kanban drag: `moveTask`), `comments.*`; each project auto-gets a chat channel (`getProject().channelId`) |
| /hackathons | `hackathons.*` (`toggleParticipation`, `updateChecklist`), `comments.*` |
| /3d | `assets.list3dAssets`, `get3dAsset`, `create3dAsset`, `addAssetVersion`, `addAssetRender`, `listResources`, `comments.*`, `storage.getSignedUrl('assets-3d', path)` for the viewer |
| /game | `games.*` (builds, feedback, bugs, jams, design doc, roadmap), `tasks.*` with `gameId` |
| /whiteboard | `whiteboard.*` (sessions, presenting, snapshot, summary) + hook `useWhiteboardRoom` |
| /assistant + slide-over | `POST /api/zestbot` (streams NDJSON, see the doc comment in the route), `zestbot.*` for history |
| /team, /settings | `profile.listMembers`, `updateProfile`, `team.*` (admin) |
| /notifications | `notifications.*` |

## 5. Uploading files

Browser uploads go straight to Supabase Storage (so big 3D files never pass through the server):

```ts
const t = await createUploadTarget('assets-3d', file.name)       // server action
if (t.ok) await supabase.storage.from(t.data.bucket).uploadToSignedUrl(t.data.path, t.data.token, file)
// then: create3dAsset(meta, { file_path: t.data.path, file_size: file.size })
```
Supabase's free plan caps each file at 50 MB (buckets are set to that). Raise it on a paid plan.

## 6. ZestBot (free / local models)

ZestBot speaks the standard OpenAI-compatible chat API, so it runs on free or local models.
Set `LLM_BASE_URL`, `LLM_MODEL` (and `LLM_API_KEY` if the provider needs one) in `.env.local`:

| Option | Cost | Notes |
|---|---|---|
| **Ollama** (local) | free, no limits | `ollama pull <model>`, base URL `http://localhost:11434/v1`. Works for local dev or a server you host yourself; NOT on Vercel (it can't reach your laptop). |
| **Google AI Studio** | free key | base URL `https://generativelanguage.googleapis.com/v1beta/openai/`. Works when deployed. Free limits are per model and change. |
| **Groq / OpenRouter free models** | free key | Free daily caps are small and change often. Good as the *fallback*. |

- **Always check the provider's current model list** and put a real id in `LLM_MODEL`; free models get retired regularly.
- **`LLM_TOOLS=off`** (recommended for small local models, ~8B and under): instead of letting the model call tools,
  ZestBot pre-loads your live workspace data (projects, ideas, tasks, hackathons, workload, search hits) into the prompt.
  Use `on` for larger or hosted models that handle function calling well (then it can also create ideas/tasks on request).
- **Fallback**: set `LLM_FALLBACK_*` (same variables) and ZestBot switches automatically on rate limits, outages or an unreachable primary.
- Expect smaller free models to be less sharp than a frontier model; brainstorming and Q&A over your data still work well.
- It runs **as the signed-in user**, so row-level security applies: it can never read a private channel or DM the user can't open.
- Search uses Postgres full-text (`bot_documents`, kept in sync by DB triggers), so no embeddings service is needed.

## 7. Tested

- Migration applied on a clean Postgres with Supabase-style stubs. Verified: first user becomes admin,
  unapproved users see nothing, privilege escalation is blocked, project -> channel auto-creation,
  idea -> project conversion, mention and assignment notifications, DMs, activity log, ZestBot search.
- ZestBot's streaming, tool-call assembly and provider fallback tested against a mock OpenAI-compatible server.
- `tsc --noEmit` passes. Not yet exercised against a live Supabase project (needs your keys).

## 8. Next (once the UI is in)

Wire pages to the actions, add the tldraw canvas to the whiteboard room (the hook already handles
presence, hand raise, reactions, follow-the-host and document transport), and the react-three-fiber viewer to the 3D page.

## UI (added)

Pages live in `src/app`. Wired to the server actions: login/signup/forgot/reset, pending, onboarding, dashboard, chat, projects (list + Kanban), ideas, ZestBot (`/assistant` + floating panel), team, notifications, ⌘K search.
Placeholder pages (backend ready, UI not built): hackathons, 3d, game, whiteboard, settings.
Design tokens are in `src/app/globals.css`; the Zee mascot is `src/components/zee.tsx`.
Not yet tested against a live Supabase project: add keys to `.env.local` and run the migration first.
