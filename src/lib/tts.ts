/**
 * Text-to-speech through the Web Speech API. On Android/iOS/desktop the OS ships offline voices,
 * so listening exercises work without Internet.
 *
 * Quality matters: the best English voice is picked automatically (natural/neural/enhanced voices
 * first, robotic ones last), the learner can choose another one in Profile, pitch is never altered,
 * and long texts are spoken sentence by sentence (Chrome cuts long utterances after ~15 seconds).
 */
export const ttsAvailable = () => typeof window !== 'undefined' && 'speechSynthesis' in window

const VOICE_KEY = 'ep.tts.voice'
const RATE_KEY = 'ep.tts.rate'

let voicesCache: SpeechSynthesisVoice[] = []
if (ttsAvailable()) speechSynthesis.addEventListener?.('voiceschanged', () => (voicesCache = []))

/** English voices available on this device. */
export function englishVoices(): SpeechSynthesisVoice[] {
  if (!ttsAvailable()) return []
  if (!voicesCache.length) voicesCache = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en'))
  return voicesCache
}

/** Higher = sounds more natural. Robotic engines (eSpeak, compact voices) come last. */
export function voiceScore(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>): number {
  const n = v.name.toLowerCase()
  let s = 0
  if (/natural|neural|online|premium|enhanced|wavenet|siri/.test(n)) s += 50
  if (/google/.test(n)) s += 30
  if (/samantha|daniel|serena|karen|moira|tessa|arthur|martha|aria|jenny|guy|libby|sonia|ryan/.test(n)) s += 20
  if (/en[-_](gb|us)/i.test(v.lang)) s += 10
  if (/espeak|compact|robot|novelty|whisper|bad news|bells|boing|bubbles|cellos|trinoids|zarvox|albert|fred|junior|ralph|kathy|bahh|jester|organ|superstar/.test(n)) s -= 100
  return s
}

const read = (k: string) => {
  try { return localStorage.getItem(k) } catch { return null }
}
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v) } catch { /* private mode */ }
}

export const getVoicePref = () => read(VOICE_KEY)
export const setVoicePref = (uri: string) => write(VOICE_KEY, uri)
/** Speech speed chosen by the learner (default slightly slower than normal, clearer for learners). */
export const getRatePref = () => Number(read(RATE_KEY)) || 0.95
export const setRatePref = (r: number) => write(RATE_KEY, String(r))

/** Voices ranked best first; the learner's choice always comes first. */
export function rankedVoices(): SpeechSynthesisVoice[] {
  const pref = getVoicePref()
  return [...englishVoices()].sort((a, b) => (b.voiceURI === pref ? 1000 : voiceScore(b)) - (a.voiceURI === pref ? 1000 : voiceScore(a)))
}

/** Speaker 0 gets the best voice; speaker 1 gets the best voice with a different name, so dialogues have two people. */
function voiceFor(speaker: number) {
  const vs = rankedVoices()
  if (!vs.length) return undefined
  if (speaker % 2 === 0) return vs[0]
  return vs.find((v) => v.name !== vs[0].name && voiceScore(v) >= voiceScore(vs[0]) - 40) ?? vs[0]
}

/** Splits text into sentences of reasonable length. */
export function chunks(text: string, max = 180): string[] {
  const parts = text.match(/[^.!?;]+[.!?;]*\s*/g)?.map((p) => p.trim()).filter(Boolean) ?? [text]
  const out: string[] = []
  for (const p of parts) {
    if (out.length && (out[out.length - 1] + ' ' + p).length <= max) out[out.length - 1] += ' ' + p
    else out.push(p)
  }
  return out
}

export function speak(text: string, opts: { rate?: number; speaker?: number; onend?: () => void } = {}) {
  if (!ttsAvailable()) return opts.onend?.()
  const v = voiceFor(opts.speaker ?? 0)
  const parts = chunks(text)
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p)
    u.lang = v?.lang ?? 'en-GB'
    if (v) u.voice = v
    u.rate = (opts.rate ?? 1) * getRatePref()
    u.pitch = 1
    if (i === parts.length - 1) {
      u.onend = () => opts.onend?.()
      u.onerror = () => opts.onend?.()
    }
    speechSynthesis.speak(u)
  })
}

export function speakSequence(lines: { text: string; speaker: number }[], rate = 1, onLine?: (i: number) => void, onDone?: () => void) {
  stop()
  let i = 0
  const next = () => {
    if (i >= lines.length) return onDone?.()
    onLine?.(i)
    const l = lines[i++]
    speak(l.text, { rate, speaker: l.speaker, onend: () => setTimeout(next, 300) })
  }
  next()
}

export const stop = (): void => {
  if (ttsAvailable()) speechSynthesis.cancel()
}
