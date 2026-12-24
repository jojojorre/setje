import { useState } from 'react'
import { goalOf, type Data, type Workout } from './db'
import { bestSet, NoteSheet } from './History'
import { monthKey, trainingDays, weekSummary } from './plan'
import { weekMessage } from './Progress'
import { setText } from './stats'
import { go, Head, Icon, Tile } from './ui'

/** Wat je net deed, met per oefening de beste set van nu en van de vorige keer. */
export function Summary({ data, w }: { data: Data; w: Workout }) {
  const [note, setNote] = useState(false)
  const sets = data.sets.filter(s => s.workoutId === w.id), end = sets.at(-1)?.at ?? w.startedAt, work = sets.filter(s => !s.warmup)
  const records = new Set(weekSummary(data, w.startedAt, end + 1).records.map(e => e.id)), days = trainingDays(data), d = new Date(end)
  const month = [...days].filter(x => x.startsWith(monthKey(d.getFullYear(), d.getMonth()))).length
  const rows = [...new Set(work.map(s => s.machineId))].flatMap(id => {
    const mine = work.filter(s => s.machineId === id), ex = data.byId.get(mine[0].exerciseId)
    if (!ex) return []
    const old = data.sets.filter(s => s.machineId === id && !s.warmup && s.workoutId !== w.id && s.at < w.startedAt), last = old.at(-1)?.workoutId
    return [{ id, ex, now: bestSet(ex, mine)!, before: bestSet(ex, old.filter(s => s.workoutId === last)) }]
  })
  return <><Head title="Goed gedaan!" over="Training afgerond" />
    <section className="card"><dl><div><dd>{Math.max(1, Math.round((end - w.startedAt) / 60_000))}</dd><dt>minuten</dt></div><div><dd>{work.length}</dd><dt>{work.length === 1 ? 'set' : 'sets'}</dt></div><div><dd>{records.size}</dd><dt>{records.size === 1 ? 'record' : 'records'}</dt></div></dl>
      <p><b>Dag {month} in {d.toLocaleDateString('nl-BE', { month: 'long' })}.</b> {weekMessage(days, goalOf(data), Date.now())}</p></section>
    <ul className="list">{rows.map(({ id, ex, now, before }) => <li key={id}><div className="line"><Tile ex={ex} /><div className="two"><strong>{ex.name}</strong>
      <span>{setText({ ...now, rir: null }, ex.load)}{before ? `, vorige keer ${setText({ ...before, rir: null }, ex.load)}` : ', eerste keer'}</span></div>{records.has(ex.id) && <b className="badge">Record</b>}</div></li>)}</ul>
    {w.note && <p className="memo">{w.note}</p>}
    <button className="primary big" onClick={() => go('')}>Klaar</button>
    <button className="quiet" onClick={() => setNote(true)}>{w.note ? 'Notitie aanpassen' : 'Notitie toevoegen'}</button>
    <a className="tip card" href="#/voortgang"><div className="two"><strong>Bekijk je maand</strong><span>Je kalender en weekdoel</span></div><Icon name="next" /></a>
    {note && <NoteSheet w={w} onClose={() => setNote(false)} />}</>
}
