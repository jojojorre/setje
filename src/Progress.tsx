import { useState } from 'react'
import { db, goalOf, machineOf, MUSCLES, type Data } from './db'
import { Chart, chartOf } from './History'
import { dayKey, monthCells, monthKey, nextStone, trainingDays, weekCount, weekDays, weekStart, weekStreak, weekSummary } from './plan'
import { fmt, recordsOf, setText } from './stats'
import { go, Head, Icon, Tile } from './ui'

const times = (n: number) => `${n} ${n === 1 ? 'training' : 'trainingen'}`
const DAYS = ['M', 'D', 'W', 'D', 'V', 'Z', 'Z']

/** Eén regel die eerlijk zegt hoe je week ervoor staat. */
export function weekMessage(days: Set<string>, goal: number, now: number): string {
  const left = goal - weekCount(days, now), today = dayKey(now)
  const free = weekDays(now).filter(k => k >= today && !days.has(k)).length
  return left <= 0 ? 'Weekdoel gehaald. Sterk gedaan!' : left > free ? 'Je weekdoel lukt niet meer, maar elke training telt.' : `Nog ${times(left)} voor je weekdoel.`
}

export function WeekStrip({ data }: { data: Data }) {
  const now = Date.now(), days = trainingDays(data), goal = goalOf(data), today = dayKey(now)
  return <a className="card strip" href="#/voortgang"><div className="two"><strong>{weekCount(days, now)} van {goal} deze week</strong><span>{weekMessage(days, goal, now)}</span></div>
    <span className="dots" aria-hidden="true">{weekDays(now).map((k, i) => <i key={k} className={days.has(k) ? 'on' : k === today ? 'today' : ''}>{DAYS[i]}</i>)}</span></a>
}

export function Progress({ data }: { data: Data }) {
  const [back, setBack] = useState(0)
  const now = Date.now(), d = new Date(now), days = trainingDays(data), all = [...days], goal = goalOf(data), today = dayKey(now)
  const first = new Date(d.getFullYear(), d.getMonth() + back, 1), y = first.getFullYear(), m = first.getMonth()
  const count = (k: string) => all.filter(x => x.startsWith(k)).length
  const n = count(monthKey(y, m)), cells = monthCells(y, m)
  // De lopende maand vergelijken we tot en met dezelfde dag van de vorige maand.
  const prev = all.filter(x => x.startsWith(monthKey(y, m - 1)) && (back < 0 || Number(x.slice(8)) <= d.getDate())).length
  const streak = weekStreak(days, goal, now), stone = nextStone(all.length)
  const months = Array.from({ length: 6 }, (_, i) => { const f = new Date(y, m - 5 + i, 1); return { f, n: count(monthKey(f.getFullYear(), f.getMonth())) } }), top = Math.max(1, ...months.map(x => x.n))
  const name = first.toLocaleDateString('nl-BE', { month: 'long', ...(y !== d.getFullYear() && { year: 'numeric' }) })
  return <><Head title="Voortgang" />
    <section className="card month-card"><div className="monthnav"><button className="mini" aria-label="Vorige maand" onClick={() => setBack(back - 1)}><Icon name="back" /></button><h2 aria-live="polite">{name}</h2>
        <button className="mini" aria-label="Volgende maand" disabled={back === 0} onClick={() => setBack(back + 1)}><Icon name="next" /></button></div>
      <p className="hero"><b>{n}</b><span>{n === 1 ? 'dag getraind' : 'dagen getraind'}{(n > 0 || prev > 0) && <small>{n > prev ? `${n - prev} meer dan ${back ? 'de maand ervoor' : 'vorige maand rond deze dag'}` : n === prev ? `evenveel als ${back ? 'de maand ervoor' : 'vorige maand rond deze dag'}` : `${back ? 'de maand ervoor' : 'vorige maand rond deze dag'}: ${prev}`}</small>}</span></p>
      <div className="cal" role="img" aria-label={`Getraind op ${cells.filter(k => k && days.has(k)).map(k => Number(k!.slice(8))).join(', ') || 'geen enkele dag'}`}>{DAYS.map((x, i) => <b key={i}>{x}</b>)}
        {cells.map((k, i) => <i key={k ?? i} className={!k ? '' : days.has(k) ? 'on' : k === today ? 'today' : k > today ? 'later' : ''}>{k && Number(k.slice(8))}</i>)}</div></section>
    <section className="card goal"><div className="title inside"><h2>Weekdoel</h2><select aria-label="Dagen per week trainen" value={goal} onChange={e => db.prefs.update('prefs', { goal: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7].map(x => <option key={x} value={x}>{x} {x === 1 ? 'dag' : 'dagen'} per week</option>)}</select></div>
      <div className="meter" role="img" aria-label={`${weekCount(days, now)} van ${goal} deze week`}>{Array.from({ length: goal }, (_, i) => <i key={i} className={i < weekCount(days, now) ? 'on' : ''} />)}</div>
      <p>{weekMessage(days, goal, now)} {streak > 1 && <b>Al {streak} weken op rij gehaald.</b>}</p>
      <p className="muted">{all.length ? `Je trainde al ${all.length} ${all.length === 1 ? 'dag' : 'dagen'}. Nog ${stone - all.length} tot ${stone}.` : 'Je eerste training vult de eerste dag op je kalender.'}</p></section>
    <section className="card"><h2>Laatste zes maanden</h2><div className="bars" role="img" aria-label={months.map(x => `${x.f.toLocaleDateString('nl-BE', { month: 'long' })}: ${x.n}`).join(', ')}>
      {months.map(x => <div key={x.f.getTime()}><b>{x.n}</b><i style={{ height: `${x.n ? Math.max(6, 100 * x.n / top) : 2}%` }} className={x.f.getTime() === first.getTime() ? 'on' : ''} /><span>{x.f.toLocaleDateString('nl-BE', { month: 'short' }).replace('.', '')}</span></div>)}</div></section>
    {data.sets.length > 0 && <><Week data={data} /><ExerciseChart data={data} /><Records data={data} /></>}</>
}

/** Grafiek van de oefening die je kiest; de laatst gedane staat klaar. */
function ExerciseChart({ data }: { data: Data }) {
  const done = [...new Set(data.sets.map(s => s.exerciseId).reverse())].flatMap(id => data.byId.get(id) ?? [])
  const [pick, setPick] = useState('')
  const ex = data.byId.get(pick) ?? done[0]
  if (!ex) return null
  // Elk toestel heeft eigen gewichten, dus tonen we het laatst gebruikte toestel.
  const machine = data.sets.findLast(s => s.exerciseId === ex.id)?.machineId ?? ex.id
  const { points, text } = chartOf(data, ex, machine)
  return <section><h2>Grafiek per oefening</h2>
    <label className="field">Oefening
      <select value={ex.id} onChange={e => setPick(e.target.value)}>{done.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
    <Chart points={points} />
    <p className="muted">{text}</p>
    <button onClick={() => go(`oefening/${ex.id}`)}>Alle trainingen van deze oefening</button>
  </section>
}

/** Je sterkste set per oefening en toestel, nieuwste record eerst. */
function Records({ data }: { data: Data }) {
  const [all, setAll] = useState(false)
  const records = recordsOf(data)
  if (!records.length) return null
  return <section>
    <h2>Records</h2>
    <p className="muted">Je sterkste set per oefening, op basis van gewicht, reps en reps over.</p>
    <ul className="list">{records.slice(0, all ? undefined : 5).map(({ id, ex, set }) => <li key={id}><a href={`#/oefening/${ex.id}`}><Tile ex={ex} />
      <div className="two"><strong>{ex.name}</strong>
        <span>{setText({ ...set, rir: null }, ex.load)} · {new Date(set.at).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' })}{id !== ex.id && ` · ${machineOf(data, ex, id).name}`}</span></div>
      <Icon name="next" /></a></li>)}</ul>
    {records.length > 5 && <button onClick={() => setAll(!all)}>{all ? 'Minder records' : `Alle ${records.length} records`}</button>}
  </section>
}

function Week({ data }: { data: Data }) {
  const [back, setBack] = useState(0), now = Date.now()
  const w = weekSummary(data, weekStart(now, back), weekStart(now, back + 1)), p = weekSummary(data, weekStart(now, back - 1), weekStart(now, back))
  const shown = w.behind.slice(0, 3), sets = (n: number) => `${n} ${n === 1 ? 'zware set' : 'zware sets'}`
  return <section className="card week"><h2>Weekoverzicht</h2>
    <div className="segment" role="group" aria-label="Week">{[[0, 'Deze week'], [-1, 'Vorige week']].map(([k, v]) => <button key={k} aria-pressed={back === k} onClick={() => setBack(k as number)}>{v}</button>)}</div>
    <dl><div><dd>{w.workouts}</dd><dt>{w.workouts === 1 ? 'training' : 'trainingen'}</dt></div><div><dd>{w.hard}</dd><dt>{w.hard === 1 ? 'zware set' : 'zware sets'}</dt></div><div><dd>{w.records.length}</dd><dt>{w.records.length === 1 ? 'record' : 'records'}</dt></div></dl>
    <p className="muted">De week ervoor: {times(p.workouts)} en {sets(p.hard)}.</p>
    {w.records.length > 0 && <p><b>Nieuw record:</b> {w.records.map(e => e.name).join(', ')}.</p>}
    <p>{!shown.length ? 'Je haalde al je weekdoelen per spier.' : <><b>{back ? 'Bleef achter:' : 'Nog te gaan:'}</b> {shown.map(b => `${MUSCLES[b.id].toLowerCase()} (${fmt(b.load)} van ${b.target})`).join(', ')}{w.behind.length > 3 && ` en nog ${w.behind.length - 3} ${w.behind.length === 4 ? 'spiergroep' : 'spiergroepen'}`}.</>}</p></section>
}
