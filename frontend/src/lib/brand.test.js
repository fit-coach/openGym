import { describe, it, expect } from 'vitest'
import { BRAND, BRANDED, brandText } from './brand.ts'

describe('brand (Kalokinesis fork)', () => {
  it('is openGym unless the build names another', () => {
    expect(BRAND).toBe('openGym')
    expect(BRANDED).toBe(false)
    expect(brandText('Welcome to openGym')).toBe('Welcome to openGym')
  })
})

describe('a branded build', () => {
  it('names itself in sentences and leaves addresses, paths and file names alone', async () => {
    const { vi } = await import('vitest')
    vi.stubEnv('VITE_BRAND', 'Kalokinesis')
    vi.resetModules()
    const b = await import('./brand.ts')
    expect(b.BRANDED).toBe(true)
    expect(b.brandText('Welcome to openGym.')).toBe('Welcome to Kalokinesis.')
    expect(b.brandText('openGym is taking too long')).toBe('Kalokinesis is taking too long')
    expect(b.brandText('Install openGym, then open openGym')).toBe('Install Kalokinesis, then open Kalokinesis')
    expect(b.brandText('see https://github.com/DuarteSantos8/openGym for more')).toBe('see https://github.com/DuarteSantos8/openGym for more')
    expect(b.brandText('saved to Documents/openGym')).toBe('saved to Documents/openGym')
    expect(b.brandText('openGym-backup.json')).toBe('openGym-backup.json')
    vi.unstubAllEnvs()
    vi.resetModules()
  })
})
