// Kalokinesis fork: the name this build shows instead of "openGym", and where its source lives.
// Set at build time (frontend/.env.production). Unset, as in the tests and a plain dev server,
// everything reads as upstream openGym does, so upstream's own suite keeps passing on this fork.
declare global {
  interface ImportMeta { readonly env?: Record<string, string | undefined> }
}
const ENV = import.meta.env || {}

export const BRAND: string = ENV.VITE_BRAND || 'openGym'
export const BRANDED: boolean = BRAND !== 'openGym'

// "openGym" as a word in a sentence, never inside an address, a path or a file name
// (github.com/…/openGym, Documents/openGym, opengym-backup.json stay what they are).
// No lookbehind: Safari before 16.4 cannot parse one (see the boot watchdog in index.html).
const WORD = /(^|[^\w/.-])openGym(?![\w/-]|\.\w)/g
export const brandText = (s: string): string => (BRANDED && s.includes('openGym') ? s.replace(WORD, (_m, before: string) => before + BRAND) : s)
