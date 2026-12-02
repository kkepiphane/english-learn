import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import clsx from 'clsx'
import { ArrowRight, ChatsCircle, CheckCircle, Microphone, MicrophoneStage, PaperPlaneRight, SpeakerHigh, Stop, WarningCircle } from '@phosphor-icons/react'
import { db } from '../db/db'
import { CONVERSATIONS, getConversation } from '../content'
import type { Conversation } from '../content/types'
import { LEVELS } from '../content/types'
import { Card, Notice, PageTitle } from '../components/ui'
import { useOnline, useProfile, useStudyTimer } from '../hooks/hooks'
import { speak, stop } from '../lib/tts'
import { checkAnswer, listen, speechRecognitionAvailable } from '../lib/talk'
import { addXp } from '../lib/repo'
import { celebrate } from '../lib/fx'

export const TALK_XP = 20
const doneKey = (id: string) => `talk.${id}`

/** Conversations the learner can see (specialty ones only if the track is on). */
export const visibleConversations = (tracks: string[] = []) => CONVERSATIONS.filter((c) => !c.track || tracks.includes(c.track))

export function TalkList() {
  const tracks = useProfile()?.tracks ?? []
  const done = useLiveQuery(async () => new Set((await db.kv.where('key').startsWith('talk.').toArray()).map((r) => r.key.slice(5))), [], new Set<string>())
  const list = visibleConversations(tracks).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
  return (
    <div className="space-y-4">
      <PageTitle back="/practice" title="Talk" subtitle="Real conversations: listen, then answer out loud." />
      <Link to="/speaking" className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-flame-50 text-flame-600 dark:bg-flame-900/30 dark:text-flame-300" aria-hidden><MicrophoneStage size={24} /></span>
        <span className="flex-1"><span className="block font-display font-bold">Free speaking</span><span className="text-sm text-ink-500">Topic of the day · record yourself 1–3 min</span></span>
      </Link>
      <ul className="space-y-2">
        {list.map((c) => (
          <li key={c.id}>
            <Link to={`/talk/${c.id}`} className="card flex items-center gap-3 p-3.5 transition hover:border-brand-300">
              <span className="chip bg-brand-100 font-bold text-brand-800 dark:bg-brand-900/50 dark:text-brand-200">{c.level}</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{c.title}</span><span className="block truncate text-xs text-ink-400">{c.track === 'bigdata' ? 'Big Data · ' : ''}{c.turns.length} exchanges</span></span>
              {done.has(c.id) ? <CheckCircle size={24} className="text-sun-500" aria-label="done" /> : <ArrowRight className="text-ink-300" weight="bold" aria-hidden />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

type Answer = { text: string; ok: boolean }

export default function TalkPage() {
  const c = getConversation(useParams().id ?? '')
  if (!c) return <Notice tone="error">Conversation not found.</Notice>
  return <TalkRun key={c.id} c={c} />
}

function TalkRun({ c }: { c: Conversation }) {
  useStudyTimer()
  const online = useOnline()
  const canListen = speechRecognitionAvailable() && online
  const [turn, setTurn] = useState(0)
  // Learner answers by turn; the conversation is rebuilt from the script, so nothing is ever shown twice.
  const [answers, setAnswers] = useState<Answer[]>([])
  const [typed, setTyped] = useState('')
  const [rec, setRec] = useState<null | { stop: () => void }>(null)
  const [feedback, setFeedback] = useState<ReturnType<typeof checkAnswer> | null>(null)
  const [showModel, setShowModel] = useState(false)
  const [err, setErr] = useState('')
  const [finished, setFinished] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const t = c.turns[turn]

  // The other person speaks when a new turn starts.
  useEffect(() => {
    if (!t) return
    speak(t.app, { speaker: 1 })
    return () => stop()
  }, [t])
  const lines = c.turns.slice(0, turn + 1).flatMap((x, i) => [
    { who: 'them' as const, text: x.app },
    ...(answers[i] ? [{ who: 'you' as const, ...answers[i] }] : []),
  ])
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [answers, turn, feedback])

  const submit = (answer: string) => {
    if (!answer.trim()) return setErr('Say or type an answer first.')
    setErr('')
    const f = checkAnswer(answer, t.keywords)
    setAnswers((a) => { const n = [...a]; n[turn] = { text: answer, ok: f.ok }; return n })
    setFeedback(f)
    setTyped('')
  }
  const record = async () => {
    setErr('')
    const r = listen()
    setRec(r)
    try {
      const text = await r.result
      if (text) submit(text)
      else setErr("I didn't hear anything. Try again, closer to the microphone.")
    } catch {
      setErr('Speech recognition is not available right now. Type your answer instead.')
    } finally {
      setRec(null)
    }
  }
  const next = async () => {
    setFeedback(null)
    setShowModel(false)
    if (turn + 1 < c.turns.length) return setTurn(turn + 1)
    setFinished(true)
    if (!(await db.kv.get(doneKey(c.id)))) {
      await db.kv.put({ key: doneKey(c.id), value: Date.now() })
      await addXp(TALK_XP)
    }
    celebrate()
  }

  return (
    <div className="space-y-4">
      <PageTitle back="/talk" title={c.title} subtitle={c.scenario} />
      <ol className="space-y-3" aria-live="polite">
        {lines.map((l, i) => (
          <li key={`${l.who}-${i}`} className={clsx('flex', l.who === 'you' ? 'justify-end' : 'justify-start')}>
            <div className={clsx('max-w-[85%] animate-rise rounded-3xl px-4 py-3 text-[16px]', l.who === 'them' ? 'rounded-bl-md bg-white shadow-[0_3px_0_0_theme(colors.ink.200)] dark:bg-ink-800 dark:shadow-[0_3px_0_0_theme(colors.ink.950)]' : 'ok' in l && l.ok ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-br-md bg-flame-500 text-white')}>
              {l.who === 'them' && <button className="float-right ml-2 text-brand-600 dark:text-brand-300" onClick={() => speak(l.text, { speaker: 1 })} aria-label="Listen again"><SpeakerHigh size={20} /></button>}
              {l.text}
            </div>
          </li>
        ))}
      </ol>

      {!finished && t && !feedback && (
        <Card className="space-y-3">
          <p className="flex items-center gap-2 font-bold"><ChatsCircle size={22} className="text-brand-600" aria-hidden />Your turn: {t.task}</p>
          {canListen ? (
            <button className={clsx('flex w-full flex-col items-center gap-2 rounded-3xl py-5 font-bold text-white transition active:translate-y-[3px]', rec ? 'animate-pulse bg-rose-500 shadow-[0_5px_0_0_theme(colors.rose.700)]' : 'bg-flame-500 shadow-[0_5px_0_0_theme(colors.flame.700)]')}
              onClick={() => (rec ? rec.stop() : void record())}>
              {rec ? <Stop size={36} /> : <Microphone size={36} />}
              {rec ? 'Listening… tap to stop' : 'Tap and speak'}
            </button>
          ) : (
            <p className="flex items-start gap-2 rounded-2xl bg-ink-100 p-3 text-sm text-ink-600 dark:bg-ink-800 dark:text-ink-300"><WarningCircle size={18} className="mt-0.5 shrink-0" aria-hidden />{online ? 'Voice answers need Chrome or Safari. Say your answer out loud, then type it below.' : 'Voice answers need Internet. Say your answer out loud, then type it below.'}</p>
          )}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(typed) }}>
            <input className="input" value={typed} onChange={(e) => { setTyped(e.target.value); setErr('') }} placeholder="Or type your answer" aria-label="Your answer" />
            <button className="btn-primary px-4" aria-label="Send"><PaperPlaneRight size={20} /></button>
          </form>
          {err && <p className="text-sm text-rose-600" role="alert">{err}</p>}
          <button className="text-sm font-semibold text-brand-600 dark:text-brand-300" onClick={() => setShowModel(!showModel)}>{showModel ? 'Hide' : 'Show'} an example answer</button>
          {showModel && <p className="flex items-center gap-2 rounded-2xl bg-brand-50 p-3 text-sm italic dark:bg-brand-900/30"><button onClick={() => speak(t.model)} aria-label="Listen to the example"><SpeakerHigh size={18} className="text-brand-600" /></button>{t.model}</p>}
        </Card>
      )}

      {feedback && t && (
        <Card className={clsx('space-y-2 border-2', feedback.ok ? 'border-emerald-300 dark:border-emerald-800' : 'border-flame-300 dark:border-flame-800')}>
          <p className={clsx('font-display text-lg font-extrabold', feedback.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-flame-700 dark:text-flame-300')}>
            {feedback.ok ? 'Great answer!' : feedback.found ? 'Good start!' : 'Try to answer the question.'}
          </p>
          {!feedback.ok && feedback.missing.length > 0 && <p className="text-sm">Try to include: <b>{feedback.missing.join(', ')}</b></p>}
          <p className="flex items-center gap-2 text-sm italic text-ink-600 dark:text-ink-300"><button onClick={() => speak(t.model)} aria-label="Listen to the example"><SpeakerHigh size={18} className="text-brand-600" /></button>Example: {t.model}</p>
          <div className="flex gap-2 pt-1">
            {!feedback.ok && <button className="btn-ghost flex-1" onClick={() => { setFeedback(null); setAnswers((a) => a.slice(0, turn)) }}>Try again</button>}
            <button className="btn-primary flex-1" onClick={() => void next()} autoFocus>Continue <ArrowRight weight="bold" aria-hidden /></button>
          </div>
        </Card>
      )}

      {finished && (
        <Card className="py-6 text-center">
          <p className="animate-pop text-5xl" aria-hidden>🗣️</p>
          <p className="mt-2 font-display text-2xl font-extrabold">Conversation complete!</p>
          <p className="mt-1 text-sm text-ink-500">+{TALK_XP} XP the first time. Do it again to sound even more natural.</p>
          <div className="mt-4 flex justify-center gap-2"><Link to="/talk" className="btn-primary">More conversations</Link></div>
        </Card>
      )}
      <div ref={bottom} />
    </div>
  )
}
