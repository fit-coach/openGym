// Kalokinesis fork: this build ships none of the catalogue's licensed pictures. The server keeps
// its own stills and clips in a folder mounted over exercise-media/ and lists them in
// exercise-media/index.json:
//
//   { "v": 1, "media": { "0001": { "img": "0001.jpg", "gif": "0001.mp4" }, "0027": { "gif": "0027.mp4" } } }
//
// `img` is a file under exercise-media/still/, `gif` one under exercise-media/clip/ (the catalogue's
// own two fields, so every screen that shows an exercise goes on working unchanged). An exercise the
// list does not name has no picture: the same plain tile as an exercise of your own without one.
//
// The list is read from this device's copy before the first screen draws and fetched again in the
// background, so a new clip shows from the next start. Off unless the build sets VITE_OWN_MEDIA
// (frontend/.env.production): the tests and a plain dev server see the catalogue as upstream does.
import type { CatalogueExercise } from '../types/library.ts'

declare global {
  interface ImportMeta { readonly env?: Record<string, string | undefined> }
}
const ENV = import.meta.env || {}

export const OWN_MEDIA: boolean = ENV.VITE_OWN_MEDIA === '1'
const INDEX_URL = 'exercise-media/index.json'
const KEY = 'kk_exercise_media_v1'
// A plain file name, nothing that could leave the folder or name another host.
const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/

export interface OwnMediaEntry { img?: string; gif?: string }
export type OwnMediaMap = Record<string, OwnMediaEntry>

/** The usable part of an index.json, whatever was in the file. */
export function parseOwnMedia(raw: unknown): OwnMediaMap {
  const media = raw && typeof raw === 'object' ? (raw as { media?: unknown }).media : null
  const out: OwnMediaMap = {}
  if (!media || typeof media !== 'object') return out
  for (const [id, entry] of Object.entries(media as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue
    const { img, gif } = entry as { img?: unknown; gif?: unknown }
    const e: OwnMediaEntry = {}
    if (typeof img === 'string' && FILE.test(img)) e.img = img
    if (typeof gif === 'string' && FILE.test(gif)) e.gif = gif
    if (e.img || e.gif) out[id] = e
  }
  return out
}

/**
 * Gives each catalogue exercise the server's own picture and clip, and takes the catalogue's away
 * from every other one. The second drawing some exercises have (`fv`, `mv`) goes too: this build
 * has one recording per exercise, whoever is in it.
 */
export function applyOwnMedia(list: CatalogueExercise[], map: OwnMediaMap): void {
  for (const ex of list) {
    const own = map[ex.id]
    const e = ex as CatalogueExercise & { img?: string; gif?: string; fv?: string; mv?: string }
    delete e.fv
    delete e.mv
    if (own?.img) e.img = own.img; else delete e.img
    if (own?.gif) e.gif = own.gif; else delete e.gif
  }
}

const stored = (): OwnMediaMap => {
  try { return parseOwnMedia(JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null')) } catch { return {} }
}

let catalogue: CatalogueExercise[] | null = null

/** Called once where the catalogue is built (lib/exercises.ts). Does nothing in an upstream build. */
export function initOwnMedia(list: CatalogueExercise[]): void {
  if (!OWN_MEDIA) return
  catalogue = list
  applyOwnMedia(list, stored())
  refreshOwnMedia()
}

/**
 * Asks the server for the list again. Also called on sign-in: the server gives it to signed-in
 * people only, so the request at start-up is refused on a device that is not signed in yet.
 */
export function refreshOwnMedia(): void {
  const list = catalogue
  if (!list || typeof fetch !== 'function' || typeof document === 'undefined') return
  fetch(INDEX_URL, { cache: 'no-cache', credentials: 'same-origin' })
    .then(r => (r.ok ? r.json() : null))
    .then(json => {
      if (!json) return // refused or missing: the copy from last time stands
      const map = parseOwnMedia(json)
      try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ v: 1, media: map })) } catch { /* private mode, a full disk */ }
      applyOwnMedia(list, map)
    })
    .catch(() => { /* offline: the copy from last time stands */ })
}
