import { describe, expect, it } from 'vitest'
import { isClient, CLIENT_SETTINGS } from './client-view.ts'
import { PAGES } from '../views/settings-pages.js'

const cfg = (trainer, lead) => ({ trainers: { on: true, roles: { trainer, lead } } })
describe('client view (Kalokinesis fork)', () => {
  it('is for signed-in clients of the branded app only', () => {
    expect(isClient({}, cfg(false, false), true)).toBe(true)
    expect(isClient({}, null, true)).toBe(true)
    expect(isClient({}, cfg(false, false), false)).toBe(false)
    expect(isClient(null, null, true)).toBe(false)
    expect(isClient({ admin: true }, null, true)).toBe(false)
    expect(isClient({}, cfg(true, false), true)).toBe(false)
    expect(isClient({}, cfg(false, true), true)).toBe(false)
  })
  it('names real pages, and keeps About (the licence and the source link)', () => {
    for (const id of CLIENT_SETTINGS) expect(PAGES[id], id).toBeTruthy()
    expect(CLIENT_SETTINGS).toContain('about')
  })
})
