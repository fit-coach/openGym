// Kalokinesis fork: a comment for the trainer, written at an exercise (components/TrainerComment.jsx).
// A note stays the client's own; this is the one text that goes to the trainer, at once. A gym
// cellar has no signal, so a comment is first kept on this device and leaves it only when the
// server has it; the id made here is what stops a second try from becoming a second email.
// The words are here and not in locales/: the fork speaks Polish and English only.
import { api } from './api.js'
import { getLang } from './i18n.js'

const PL: Record<string, string> = {
  'Comment for your trainer': 'Komentarz do trenera',
  'Your trainer will see this.': 'Zobaczy to Twój trener.',
  'What should your trainer know about this exercise?': 'Co trener ma wiedzieć o tym ćwiczeniu?',
  'Which exercise?': 'Do którego ćwiczenia?',
  'Send': 'Wyślij',
  'Sending…': 'Wysyłam…',
  'Sent to your trainer': 'Wysłane do trenera',
  'No internet. It goes out by itself when you are back online.': 'Brak internetu. Wyśle się samo, gdy wrócisz do sieci.',
  'You are not connected to a trainer.': 'Nie masz połączonego trenera.',
  'It could not be sent. Try again.': 'Nie udało się wysłać. Spróbuj jeszcze raz.',
  'Earlier comments': 'Wcześniejsze komentarze',
  'waiting for internet': 'czeka na internet',
  'Comments from the client': 'Komentarze od klienta',
  'New': 'Nowy',
}
export const tc = (s: string): string => (String(getLang()).startsWith('pl') ? PL[s] || s : s)
export const commentFlag = (n: number): string => (String(getLang()).startsWith('pl') ? `Nowe komentarze: ${n}` : `New comments: ${n}`)

export interface Comment {
  id: string; text: string; d: string; time: string
  workoutId?: string; ex?: string; exName?: string; workout?: string; plan?: string; sets?: string
}
interface Queued extends Comment { uid: string }
interface Failure { status?: number; code?: string; data?: { code?: string } }
export type Outcome = 'sent' | 'queued' | 'no-trainer' | 'failed'

const QUEUE = 'kk_trainer_comments_v1', TRAINER = 'kk_trainer_v1'
const read = <T,>(key: string, none: T): T => { try { return (JSON.parse(localStorage.getItem(key) || 'null') as T | null) ?? none } catch { return none } }
const write = (key: string, v: unknown): boolean => { try { localStorage.setItem(key, JSON.stringify(v)); return true } catch { return false } }

let uid: string | null = null

interface Sharing { connections?: { status?: string; paused?: string | null; scopes?: { workouts?: string } }[] }
/** Whether there is a trainer to write to, kept so the menu knows it without signal too. */
export function rememberTrainer<T extends Sharing | null | undefined>(d: T): T {
  if (uid) write(TRAINER, { uid, on: !!d?.connections?.some(c => c.status === 'active' && !c.paused && c.scopes?.workouts !== 'off') })
  return d
}
export const hasTrainer = (): boolean => { const x = read<{ uid?: string; on?: boolean }>(TRAINER, {}); return !!uid && x.uid === uid && !!x.on }

const queue = (): Queued[] => { const q = read<Queued[]>(QUEUE, []); return Array.isArray(q) ? q : [] }
export const waitingFor = (ex: string): Queued[] => queue().filter(c => c.uid === uid && c.ex === ex)
const drop = (id: string): void => { write(QUEUE, queue().filter(c => c.id !== id)) }

const post = (c: Queued): Promise<unknown> => {
  const { uid: _uid, ...body } = c
  return api('/api/sharing/comment', { method: 'POST', body: JSON.stringify(body) }) as Promise<unknown>
}
// What the server said no to for good; everything else (no signal, signed out, busy) is tried again.
const refused = (e: Failure): boolean => [400, 409, 413].includes(e?.status || 0)

async function deliver(c: Queued): Promise<Outcome> {
  try { await post(c); drop(c.id); return 'sent' }
  catch (err) {
    const e = err as Failure
    if (!refused(e)) return 'queued'
    drop(c.id)
    return e.data?.code === 'no-trainer' ? 'no-trainer' : 'failed'
  }
}

export async function sendComment(c: Omit<Comment, 'id'>): Promise<Outcome> {
  if (!uid) return 'failed'
  const row: Queued = { ...c, uid, id: globalThis.crypto.randomUUID() }
  const kept = write(QUEUE, [...queue(), row])
  const r = await deliver(row)
  return r === 'queued' && !kept ? 'failed' : r
}

let running = false
/** Sends what waited, oldest first; stops at the first one that still cannot go. */
export async function flushComments(): Promise<void> {
  if (running || !uid) return
  running = true
  try { for (const c of queue().filter(x => x.uid === uid)) if (await deliver(c) === 'queued') break }
  finally { running = false }
}

export const ownComments = (): Promise<{ comments?: (Comment & { at: number })[] }> => api('/api/sharing/comments') as Promise<{ comments?: (Comment & { at: number })[] }>

/** Called for whoever is signed in now (null for nobody): the trainer is looked up, what waited goes out. */
export async function commentsFor(user: { id: string } | null | undefined): Promise<void> {
  uid = user?.id || null
  if (!uid) return
  const mine = uid
  void flushComments()
  try { const d = await (api('/api/sharing') as Promise<Sharing>); if (uid === mine) rememberTrainer(d) }
  catch (e) { if ((e as Failure)?.status === 404 && uid === mine) rememberTrainer(null) }
}

interface Store { getState: () => { user?: { id: string } | null }; subscribe: (fn: (s: { user?: { id: string } | null }) => void) => unknown }
export function startTrainerComments(store: Store): void {
  let last: string | null | undefined
  const check = (s: { user?: { id: string } | null }): void => { const id = s.user?.id || null; if (id !== last) { last = id; void commentsFor(s.user) } }
  check(store.getState())
  store.subscribe(check)
  window.addEventListener('online', () => { void flushComments() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void commentsFor(store.getState().user) })
  setInterval(() => { if (queue().length) void flushComments() }, 60000)
}
