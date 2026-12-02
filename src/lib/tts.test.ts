import { describe, it, expect } from 'vitest'
import { chunks, voiceScore } from './tts'

describe('text-to-speech', () => {
  it('splits long texts into sentences so Chrome does not cut them', () => {
    const long = 'First sentence here. ' + 'This is a much longer second sentence that keeps going and going. '.repeat(5)
    const parts = chunks(long, 180)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every((p) => p.length <= 180)).toBe(true)
    expect(parts.join(' ').replace(/\s+/g, ' ').trim()).toBe(long.replace(/\s+/g, ' ').trim())
  })
  it('ranks natural voices above robotic ones', () => {
    const natural = voiceScore({ name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)', lang: 'en-GB', localService: false })
    const google = voiceScore({ name: 'Google UK English Female', lang: 'en-GB', localService: false })
    const robot = voiceScore({ name: 'eSpeak English', lang: 'en', localService: true })
    expect(natural).toBeGreaterThan(robot)
    expect(google).toBeGreaterThan(robot)
  })
})
