/**
 * Conversation practice: speech recognition (browser, needs Internet on most phones) and a simple,
 * forgiving check that the answer contains the expected ideas.
 */

type Recognition = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

const Ctor = () =>
  typeof window === 'undefined' ? undefined : ((window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition)

export const speechRecognitionAvailable = () => !!Ctor()

/** Listens once and resolves with what was said (empty string if nothing was understood). */
export function listen(lang = 'en-GB'): { result: Promise<string>; stop: () => void } {
  const R = Ctor()
  if (!R) return { result: Promise.reject(new Error('not-supported')), stop: () => {} }
  const r = new R()
  r.lang = lang
  r.interimResults = false
  r.maxAlternatives = 1
  const result = new Promise<string>((resolve, reject) => {
    let text = ''
    r.onresult = (e) => (text = Array.from(e.results).map((x) => x[0].transcript).join(' '))
    r.onerror = (e) => (e.error === 'no-speech' ? resolve('') : reject(new Error(e.error)))
    r.onend = () => resolve(text)
  })
  r.start()
  return { result, stop: () => r.stop() }
}

const norm = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%' ]+/g, ' ').replace(/\s+/g, ' ').trim()} `

/** Each keyword group ("a|b") counts if any alternative appears in the answer. */
export function checkAnswer(answer: string, keywords: string[]) {
  const a = norm(answer)
  const found = keywords.filter((k) => k.split('|').some((alt) => a.includes(norm(alt))))
  const missing = keywords.filter((k) => !found.includes(k)).map((k) => k.split('|')[0])
  const words = a.trim().split(' ').filter(Boolean).length
  return { ok: found.length === keywords.length && words >= 2, found: found.length, total: keywords.length, missing, words }
}
