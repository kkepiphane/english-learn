import { describe, it, expect } from 'vitest'
import { checkAnswer } from './talk'
import { CONVERSATIONS, LESSONS, UNITS, lessonsFor, trackLessons, trackUnits } from '../content'
import { LEVELS } from '../content/types'

describe('conversations', () => {
  it('accepts answers containing the expected ideas, in any case or punctuation', () => {
    expect(checkAnswer("Hi! I'm from Lomé.", ['from']).ok).toBe(true)
    expect(checkAnswer('CAN I HAVE a coffee, PLEASE', ["can i have|i'd like", 'please']).ok).toBe(true)
    const r = checkAnswer('A coffee.', ["can i have|i'd like", 'please'])
    expect(r.ok).toBe(false)
    expect(r.missing).toEqual(['can i have', 'please'])
  })
  it.each(CONVERSATIONS.map((c) => [c.id, c] as const))('%s: every example answer passes its own check', (_, c) => {
    expect(c.turns.length).toBeGreaterThanOrEqual(3)
    for (const t of c.turns) {
      expect(t.keywords.length).toBeGreaterThan(0)
      expect(checkAnswer(t.model, t.keywords).ok, t.model).toBe(true)
    }
  })
})

describe('specialty track', () => {
  it('Big Data lessons exist but never appear in the level paths', () => {
    expect(trackUnits('bigdata').length).toBe(4)
    expect(trackLessons('bigdata').length).toBe(8)
    const levelIds = new Set(LEVELS.flatMap((l) => lessonsFor(l).map((x) => x.id)))
    for (const l of trackLessons('bigdata')) {
      expect(levelIds.has(l.id)).toBe(false)
      expect(LESSONS.some((x) => x.id === l.id)).toBe(true)
    }
    expect(UNITS.filter((u) => u.track).every((u) => u.track === 'bigdata')).toBe(true)
  })
})
