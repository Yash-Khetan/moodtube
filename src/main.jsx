import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

// The Render backend in production. Empty in development, where Vite serves the API itself.
const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
// Render's free servers sleep when idle, so wake it while the person is still typing.
if (API) fetch(`${API}/health`).catch(() => {})

const ROLES = ['easy', 'deeper', 'wildcard']
const ROLE_NAMES = { easy: 'Easy yes', deeper: 'Something to chew on', wildcard: 'Wildcard' }
const EXAMPLES = [
  'Bahut thak gaya hoon, kuch halka sa dikha do',
  'Want something funny but not stupid',
  'Eating alone, want company',
  'Bored of everything, surprise me',
]
const REASONS = ['Seen it', 'Too serious', 'Too silly', 'Not my thing']
const MAX_SHUFFLES = 3

// Takes the next pick for a role, or the next of any role if that one has run out.
function take(deck, role) {
  const pick = deck.find((p) => p.role === role) ?? deck[0]
  return [pick, deck.filter((p) => p !== pick)]
}

function deal(deck) {
  const shown = []
  for (const role of ROLES) {
    const [pick, rest] = take(deck, role)
    if (pick) shown.push(pick)
    deck = rest
  }
  return { shown, deck }
}

async function fetchPicks(body) {
  const res = await fetch(`${API}/api/picks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('Could not reach MoodTube. Check your connection and try again.')
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'The server did not answer. Try again.')
  return data
}

function App() {
  const [mood, setMood] = useState('')
  const [minutes, setMinutes] = useState('') // what's typed in the box
  const [asked, setAsked] = useState(null) // what the current picks answer: { mood, minutes, missing }
  const [view, setView] = useState('ask') // ask | loading | picks | crisis
  const [tray, setTray] = useState({ shown: [], deck: [] })
  const [reading, setReading] = useState('')
  const [rejected, setRejected] = useState([])
  const [shuffles, setShuffles] = useState(0)
  const [asking, setAsking] = useState(false) // "what's missing?" panel
  const [swapping, setSwapping] = useState(null)
  const [playing, setPlaying] = useState(null)
  const [error, setError] = useState('')
  const heading = useRef(null)
  const prompt = useRef(null)
  const time = useRef(null)

  useEffect(() => {
    if (view !== 'ask') heading.current?.focus()
  }, [view, playing])

  async function serve(ask, turnedDown = []) {
    const from = view
    setError('')
    setView('loading')
    try {
      const data = await fetchPicks({ ...ask, rejected: turnedDown })
      if (data.crisis) return setView('crisis')
      setAsked(ask)
      setMinutes(String(ask.minutes))
      setRejected(turnedDown)
      setReading(data.reading)
      setTray(deal(data.picks))
      setShuffles(0)
      setAsking(false)
      setView('picks')
    } catch (err) {
      setError(err.message)
      setView(from)
    }
  }

  function useExample(text) {
    setMood(text)
    ;(minutes ? prompt : time).current.focus()
  }

  function shuffle() {
    setRejected([...rejected, ...tray.shown.map((p) => ({ id: p.id, title: p.title, reason: 'skipped' }))])
    if (shuffles >= MAX_SHUFFLES || tray.deck.length < 3) return setAsking(true)
    setTray(deal(tray.deck))
    setShuffles(shuffles + 1)
  }

  async function swap(old, reason) {
    const gone = [...rejected, { id: old.id, title: old.title, reason }]
    let { deck } = tray
    setError('')
    // "Seen it" says nothing about taste, so the next pick in line is fine. Anything else re-ranks.
    if (reason !== 'Seen it' || !deck.length) {
      setSwapping(old.id)
      try {
        const data = await fetchPicks({ ...asked, rejected: gone })
        const onTray = new Set(tray.shown.map((p) => p.id))
        deck = data.picks.filter((p) => !onTray.has(p.id))
      } catch (err) {
        if (!deck.length) setError(err.message)
      }
      setSwapping(null)
    }
    if (!deck.length) return
    const [pick, rest] = take(deck, old.role)
    setRejected(gone)
    setTray({ shown: tray.shown.map((p) => (p.id === old.id ? { ...pick, role: old.role } : p)), deck: rest })
  }

  function startOver() {
    setError('')
    setPlaying(null)
    setView('ask')
  }

  const left = MAX_SHUFFLES - shuffles

  if (playing)
    return (
      <main className="player">
        <button className="back" onClick={() => setPlaying(null)}>Back to your three</button>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${playing.id}?autoplay=1&rel=0`} title={playing.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <h1 ref={heading} tabIndex={-1}>{playing.title}</h1>
        <p>{playing.channel}</p>
        <a href={`https://www.youtube.com/watch?v=${playing.id}`} target="_blank" rel="noreferrer">Open on YouTube</a>
      </main>
    )

  return (
    <>
      <header>
        <button className="logo" onClick={startOver} disabled={view === 'loading'}>MoodTube</button>
      </header>

      <main className={view === 'ask' ? 'landing' : ''}>
        {view === 'ask' && (
          <div className="intro">
            <h1>What are you in the mood to watch?</h1>
            <p>Say how you feel and how many minutes you have. You get three videos, and no feed.</p>
          </div>
        )}

        {view !== 'crisis' && (
          <form
            className="composer"
            onSubmit={(e) => { e.preventDefault(); serve({ mood: mood.trim(), minutes: Number(minutes), missing: '' }) }}
          >
            <label className="hidden" htmlFor="mood">How are you feeling?</label>
            <textarea
              id="mood" ref={prompt} required maxLength={500} rows={view === 'ask' ? 3 : 1} value={mood}
              onChange={(e) => setMood(e.target.value)}
              placeholder="Long day, brain is mush, want something gentle but not boring. Hindi ya English, dono chalega."
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.form.requestSubmit()
                }
              }}
            />
            <div className="bar">
              <label htmlFor="minutes">Enter your time in minutes</label>
              <input
                id="minutes" ref={time} type="number" inputMode="numeric" required min={5} max={240} step={1}
                placeholder="30" value={minutes} onChange={(e) => setMinutes(e.target.value)}
              />
              <button className="primary" disabled={view === 'loading'}>Find my three</button>
            </div>
          </form>
        )}

        {error && <p className="error" role="alert">{error}</p>}

        {view === 'ask' && (
          <>
            <div className="examples" role="group" aria-label="Example moods">
              {EXAMPLES.map((x) => <button key={x} onClick={() => useExample(x)}>{x}</button>)}
            </div>
            <p className="fine">Your words go to Google’s Gemini to find videos, so leave out names and private details.</p>
          </>
        )}

        {view === 'loading' && (
          <section role="status">
            <h2 ref={heading} tabIndex={-1}>Finding your three. This usually takes a few seconds.</h2>
            <p className="slow">Still going. The server was asleep, so the first search can take about a minute.</p>
            <div className="picks waiting" aria-hidden="true"><div /><div /><div /></div>
          </section>
        )}

        {view === 'crisis' && (
          <section className="care">
            <h1 ref={heading} tabIndex={-1}>This sounds bigger than a video</h1>
            <p>
              If you might hurt yourself or you’re in danger, please reach someone now. In India, call Tele-MANAS
              on <a href="tel:14416">14416</a> for free mental health support, or <a href="tel:112">112</a> in an emergency.
            </p>
            <p>
              Anywhere else, <a href="https://findahelpline.com" target="_blank" rel="noreferrer">Find a Helpline</a> lists
              free, confidential lines by country. If you can, tell someone near you how you’re feeling tonight.
            </p>
            <button className="quiet" onClick={startOver}>Go back</button>
          </section>
        )}

        {view === 'picks' && (
          <section>
            <h2 ref={heading} tabIndex={-1}>{reading}</h2>
            <div className="picks">
              {tray.shown.map((p) => (
                <Pick
                  key={p.id} pick={p} busy={swapping === p.id} locked={swapping !== null || asking}
                  onPlay={() => setPlaying(p)} onSwap={(reason) => swap(p, reason)}
                />
              ))}
            </div>
            {asking ? (
              <Missing
                minutes={asked.minutes}
                onPick={(missing) => serve({ ...asked, missing }, rejected)}
                onShorter={() => serve({ ...asked, missing: 'something shorter', minutes: Math.round(asked.minutes / 2) }, rejected)}
              />
            ) : (
              <div className="shuffle">
                <button className="primary" onClick={shuffle} disabled={swapping !== null}>Shuffle all three</button>
                <span role="status">{left > 0 ? `${left} ${left === 1 ? 'shuffle' : 'shuffles'} left` : 'Last set'}</span>
              </div>
            )}
          </section>
        )}
      </main>
    </>
  )
}

function Pick({ pick, busy, locked, onPlay, onSwap }) {
  const [open, setOpen] = useState(false)
  return (
    <article aria-busy={busy}>
      <button className="watch" onClick={onPlay} disabled={busy}>
        <span className="thumb">
          <img src={pick.thumb} alt="" />
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" /></svg>
          <span className="length">{pick.minutes} min</span>
        </span>
        <span className="role">{ROLE_NAMES[pick.role]}</span>
        <span className="name">{pick.title}</span>
        <span className="channel">{pick.channel}</span>
      </button>
      <p>{pick.reason}</p>
      {open && !busy ? (
        <div className="chips" role="group" aria-label="Why not this one?">
          {REASONS.map((r) => <button key={r} disabled={locked} onClick={() => { setOpen(false); onSwap(r) }}>{r}</button>)}
        </div>
      ) : (
        <button className="quiet" disabled={locked} onClick={() => setOpen(true)}>{busy ? 'Swapping…' : 'Not this'}</button>
      )}
    </article>
  )
}

function Missing({ minutes, onPick, onShorter }) {
  const [wish, setWish] = useState('')
  return (
    <form className="missing" onSubmit={(e) => { e.preventDefault(); if (wish.trim()) onPick(wish.trim()) }}>
      <h2>None of those? What’s missing?</h2>
      <div className="chips">
        <button type="button" onClick={() => onPick('funnier')}>Funnier</button>
        <button type="button" onClick={() => onPick('calmer')}>Calmer</button>
        {minutes >= 10 && <button type="button" onClick={onShorter}>Shorter</button>}
      </div>
      <div className="wish">
        <input aria-label="Something else" placeholder="Something else, like “more real people”" maxLength={200} value={wish} onChange={(e) => setWish(e.target.value)} />
        <button className="primary">Search again</button>
      </div>
    </form>
  )
}

createRoot(document.getElementById('root')).render(<App />)
