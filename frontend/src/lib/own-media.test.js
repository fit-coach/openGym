import { describe, it, expect } from 'vitest'
import { parseOwnMedia, applyOwnMedia, OWN_MEDIA } from './own-media.ts'

describe('own media (Kalokinesis fork)', () => {
  it('is off in a build that does not ask for it', () => {
    expect(OWN_MEDIA).toBe(false)
  })

  it('keeps plain file names and drops everything else', () => {
    const map = parseOwnMedia({ v: 1, media: {
      '0001': { img: '0001.jpg', gif: '0001.v2.mp4' },
      '0002': { gif: '../secret.mp4' },
      '0003': { img: 'https://example.com/a.jpg' },
      '0004': { img: 7 },
      '0005': null,
    } })
    expect(map).toEqual({ '0001': { img: '0001.jpg', gif: '0001.v2.mp4' } })
  })

  it('reads nothing from a file that is not a list', () => {
    expect(parseOwnMedia(null)).toEqual({})
    expect(parseOwnMedia('x')).toEqual({})
    expect(parseOwnMedia({ media: [] })).toEqual({})
  })

  it('gives listed exercises their own files and leaves the others without a picture', () => {
    const list = [
      { id: '0001', n: 'a', bp: 'waist', eq: 'body weight', tg: 'abs', img: '0001.webp', gif: '0001.mp4', fv: '2476' },
      { id: '0002', n: 'b', bp: 'waist', eq: 'body weight', tg: 'abs', img: '0002.webp', gif: '0002.mp4', mv: '9' },
      { id: '0003', n: 'c', bp: 'waist', eq: 'body weight', tg: 'abs', img: '0003.webp', gif: '0003.mp4' },
    ]
    applyOwnMedia(list, { '0001': { img: 'squat.jpg', gif: 'squat.mp4' }, '0003': { gif: 'row.mp4' } })
    expect(list[0]).toMatchObject({ img: 'squat.jpg', gif: 'squat.mp4' })
    expect(list[0].fv).toBeUndefined()
    expect(list[1].img).toBeUndefined()
    expect(list[1].gif).toBeUndefined()
    expect(list[1].mv).toBeUndefined()
    expect(list[2].img).toBeUndefined()
    expect(list[2].gif).toBe('row.mp4')
  })

  it('takes a picture away again when the list no longer names it', () => {
    const list = [{ id: '0001', n: 'a', bp: 'waist', eq: 'body weight', tg: 'abs' }]
    applyOwnMedia(list, { '0001': { img: 'a.jpg' } })
    applyOwnMedia(list, {})
    expect(list[0].img).toBeUndefined()
  })
})
