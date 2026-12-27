// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
const api = vi.hoisted(() => vi.fn())
vi.mock('./api.js', () => ({ api }))
import { commentsFor, flushComments, hasTrainer, sendComment, waitingFor } from './trainer-comments.ts'

const conn = over => ({ connections: [{ status: 'active', paused: null, scopes: { workouts: 'view' }, ...over }] })
const c = { text: 'hi', d: '2026-12-27', time: '10:00', ex: 'rdl' }
const as = async (id, sharing = conn()) => { api.mockImplementation(async () => sharing); await commentsFor(id && { id }); api.mockReset() }

describe('trainer comments', () => {
  beforeEach(async () => { localStorage.clear(); api.mockReset(); await as('u1') })

  it('offers the comment only while a trainer is connected', async () => {
    expect(hasTrainer()).toBe(true)
    await as('u1', conn({ paused: 'gym-off' })); expect(hasTrainer()).toBe(false)
    await as('u1', conn({ scopes: { workouts: 'off' } })); expect(hasTrainer()).toBe(false)
    await as('u1'); api.mockRejectedValue(new Error('offline'))
    await commentsFor({ id: 'u1' }); expect(hasTrainer()).toBe(true)
    await commentsFor({ id: 'u2' }); expect(hasTrainer()).toBe(false)
    await as(null); expect(hasTrainer()).toBe(false)
  })

  it('keeps a comment while offline and sends the same one later', async () => {
    api.mockRejectedValue(new Error('offline'))
    expect(await sendComment(c)).toBe('queued')
    expect(waitingFor('rdl')).toHaveLength(1)
    const first = JSON.parse(api.mock.calls[0][1].body)
    expect(first.uid).toBeUndefined()
    api.mockResolvedValue({ ok: true })
    await flushComments()
    expect(JSON.parse(api.mock.calls.at(-1)[1].body).id).toBe(first.id)
    expect(waitingFor('rdl')).toHaveLength(0)
  })

  it('says so when the server refuses, and never sends one person’s words as another', async () => {
    api.mockRejectedValue(Object.assign(new Error('x'), { status: 409, data: { code: 'no-trainer' } }))
    expect(await sendComment(c)).toBe('no-trainer')
    expect(waitingFor('rdl')).toHaveLength(0)
    api.mockRejectedValue(new Error('offline'))
    await sendComment(c)
    await as('u2')
    await flushComments()
    expect(api).not.toHaveBeenCalled()
  })
})
