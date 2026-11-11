import { afterEach, describe, expect, it, vi } from 'vitest'
import { rememberedCompetition, rememberCompetition } from './preferences'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('the device display preference (competitor-shell.md WI-3)', () => {
  it('remembers the competition chosen and reads it back', () => {
    expect(rememberedCompetition()).toBeUndefined()
    rememberCompetition('c-taupo')
    expect(rememberedCompetition()).toBe('c-taupo')
  })

  it('never throws when the browser refuses storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(rememberedCompetition()).toBeUndefined()
    expect(() => rememberCompetition('c-taupo')).not.toThrow()
  })
})
