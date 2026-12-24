import { useEffect, useState } from 'react'
import { activeWorkout, db, defaultPrefs, finishWorkout, isLight, type Data, type Prefs } from './db'
import { Feed, NoteSheet } from './History'
import { Start } from './Routines'
import { hardWeeks, trainingDays } from './plan'
import { WeekStrip } from './Progress'
import { DAY } from './scores'
import { muscleStats, needsWork, why, type Muscle } from './stats'
import { go, Head, Icon, NumField, parse, Sheet, Tile, toast, type IconName } from './ui'

const POINTS: [IconName, string, string][] = [
  ['phone', 'Alles op je telefoon', 'Geen account, geen kosten en geen internet nodig.'],
  ['check', 'Log in twee tikken', 'Je tikt aan hoeveel reps je nog had gekund (RIR). Dat stuurt je volgende voorstel.'],
  ['heart', 'Luister naar je lichaam', 'De voorstellen zijn geen medisch advies. Stop bij pijn.'],
]
export function Welcome({ prefs }: { prefs: Prefs }) {
  const start = async (target: number) => { await db.prefs.put({ ...defaultPrefs(target), rest: prefs.rest, onboarded: true }); scrollTo(0, 0) }
  return <main className="screen welcome"><img className="art" src="welkom.webp" alt="" /><h1>Welkom bij Setje</h1>
    <ul>{POINTS.map(([icon, title, text]) => <li key={title}><Icon name={icon} /><div><strong>{title}</strong><p>{text}</p></div></li>)}</ul>
    <div className="choose"><h2>Hoe lang train je al?</h2>
      <button className="primary" onClick={() => start(6)}>Minder dan een jaar</button>
      <button className="primary" onClick={() => start(12)}>Langer dan een jaar</button>
      <p className="muted">Dit bepaalt je weekdoel: 6 of 12 sets per spier. Je past het later aan bij Instellingen.</p></div>
  </main>
}

function Ring({ m }: { m: Muscle }) {
  const full = m.training >= 100
  return <a href={`#/lichaam/${m.id}`} className={full ? 'ring full' : 'ring'} aria-label={`${m.name}: ${why(m)}`}>
    <span><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32" />{m.training > 0 && <circle className="arc" cx="36" cy="36" r="32" pathLength="100" strokeDasharray={`${m.training} 100`} />}</svg>
      {full ? <Icon name="check" /> : <b>{Math.round(m.training)}<small>%</small></b>}</span>{m.name}</a>
}

export function Today({ data }: { data: Data }) {
  const [cardio, setCardio] = useState(false), [note, setNote] = useState(false)
  const active = activeWorkout(data.workouts, data.sets)
  const now = active ? data.sets.filter(s => s.workoutId === active.id) : []
  const list = active ? [...new Set([...active.plan, ...now.map(s => s.exerciseId)])].filter(id => data.byId.has(id)) : []
  const muscles = muscleStats(data).filter(m => m.on).sort((a, b) => b.attention - a.attention), tip = needsWork(muscles)[0]
  const overdue = data.sets.length > 0 && Date.now() - Math.max(data.prefs.lastBackup, data.sets[0].at) > 14 * DAY
  // Hoogstens één melding tegelijk, de belangrijkste eerst.
  const light = isLight(data), weeks = hardWeeks(trainingDays(data), Date.now(), data.prefs.light?.to)
  const setLight = (n: number) => db.prefs.update('prefs', { light: { from: Date.now(), to: Date.now() + n * DAY } })
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches
  return <>
    <Head title="Vandaag" over={new Date().toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' })} />
    <a className="round corner" href="#/instellingen" aria-label="Instellingen"><Icon name="gear" /></a>
    {ios && <p className="note">Zet Setje eerst op je beginscherm: tik in Safari op Deel en dan op “Zet op beginscherm”. Log pas daarna, want Safari en het icoon bewaren je trainingen apart.</p>}
    <div className="scroller rings" role="group" aria-label="Weekdoel per spiergroep">{[...muscles].sort((a, b) => b.training - a.training).map(m => <Ring key={m.id} m={m} />)}</div>
    {active ? <section className="card live"><header><div className="two"><h2>Bezig met trainen</h2><Elapsed from={active.startedAt} /></div>
        <button className="quiet" aria-label="Training afronden" onClick={async () => { await finishWorkout(active); if (now.length) go(`klaar/${active.id}`); else toast('Lege training gewist') }}>Afronden</button></header>
      <ul className="rows">{list.map(id => { const n = now.filter(s => s.exerciseId === id && !s.warmup).length, ex = data.byId.get(id)!
        return <li key={id}><a href={`#/log/${id}`}><Tile ex={ex} /><div className="two"><strong>{ex.name}</strong><span>{n ? `${n} ${n === 1 ? 'set' : 'sets'}` : 'nog te doen'}</span></div><Icon name="next" /></a></li> })}</ul>
      {active.note && <p className="memo">{active.note}</p>}
      <button className="primary" onClick={() => go('kies')}>Oefening toevoegen</button>
      <button className="quiet" onClick={() => setNote(true)}>{active.note ? 'Notitie aanpassen' : 'Notitie bij deze training'}</button></section>
      : <Start data={data} />}
    {note && active && <NoteSheet w={active} onClose={() => setNote(false)} />}
    <WeekStrip data={data} />
    {light ? <div className="tip card"><div className="two"><strong>Lichtere week</strong><span>Tot en met {new Date(data.prefs.light!.to).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' })}: de helft van je sets.</span></div><button className="quiet" onClick={() => setLight(0)}>Stoppen</button></div>
      : active ? null : weeks >= 6 ? <section className="card"><h2>Tijd voor een lichtere week?</h2><p>Je traint al {weeks} weken na elkaar. Met een week halve sets kan je lichaam bijkomen.</p><div className="duo"><button onClick={() => setLight(7)}>Lichtere week</button><button className="quiet" onClick={() => setLight(0)}>Niet nu</button></div></section>
      : overdue ? <a className="tip card" href="#/instellingen"><div className="two"><strong>Maak een back-up</strong><span>De vorige is meer dan twee weken oud.</span></div><Icon name="next" /></a>
      : data.sets.length > 0 && tip && <a className="tip card" href={`#/kies/${tip.id}`}><div className="two"><strong>{tip.name} kan aandacht gebruiken</strong><span>{why(tip)}</span></div><Icon name="next" /></a>}
    <div className="title"><h2>Je trainingen</h2><button className="quiet" onClick={() => setCardio(true)}>Cardio toevoegen</button></div>
    <Feed data={data} />
    {cardio && <CardioSheet onClose={() => setCardio(false)} />}
  </>
}

function Elapsed({ from }: { from: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t) }, [])
  const min = Math.max(0, Math.floor((now - from) / 60_000))
  return <span>{min < 1 ? 'net begonnen' : `${min} min bezig`}</span>
}

function CardioSheet({ onClose }: { onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID()), [type, setType] = useState('Loopband'), [min, setMin] = useState('20'), [km, setKm] = useState(''), [error, setError] = useState('')
  const save = async () => {
    const minutes = parse(min), dist = km.trim() ? parse(km) : null
    if (!(minutes > 0 && minutes <= 1440)) return setError('Vul het aantal minuten in.')
    if (dist !== null && !(dist <= 1000)) return setError('Vul een geldige afstand in, of laat het veld leeg.')
    await db.cardio.put({ id, at: Date.now(), type, minutes, km: dist })
    toast('Cardio bewaard')
    onClose()
  }
  return <Sheet title="Cardio" onClose={onClose}>
    <label className="field">Toestel<select value={type} onChange={e => setType(e.target.value)}>{['Loopband', 'Fiets', 'Crosstrainer', 'Roeitoestel', 'Buiten lopen', 'Andere'].map(t => <option key={t}>{t}</option>)}</select></label>
    <NumField label="Minuten" value={min} onChange={setMin} step={5} />
    <NumField label="Kilometer (mag leeg)" value={km} onChange={setKm} step={0.5} />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={save}>Opslaan</button></Sheet>
}
