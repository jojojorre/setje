import { useState } from 'react'
import { activeWorkout, db, deleteWorkout, machineOf, sessionsOf, type Data, type Exercise, type WSet } from './db'
import { bestIndex } from './scores'
import { fmt, setText } from './stats'
import { SetEditor, toast } from './ui'

const day = (t: number) => new Date(t).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export function History({ data }: { data: Data }) {
  const [open, setOpen] = useState<string | null>(null), [edit, setEdit] = useState<WSet | null>(null), [limit, setLimit] = useState(30)
  const active = activeWorkout(data.workouts, data.sets)
  const items = [
    ...data.workouts.map(w => ({ at: w.startedAt, w, sets: data.sets.filter(s => s.workoutId === w.id), c: null })).filter(x => x.sets.length),
    ...data.cardio.map(c => ({ at: c.at, w: null, sets: [], c })),
  ].sort((a, b) => b.at - a.at)
  const remove = async (id: string, sets: WSet[]) => {
    const w = data.workouts.find(x => x.id === id)!
    await deleteWorkout(id)
    toast('Training verwijderd', () => db.transaction('rw', db.workouts, db.sets, async () => { await db.workouts.put(w); await db.sets.bulkPut(sets) }))
  }
  return <><h1>Geschiedenis</h1>
    {!items.length && <p>Hier komen je trainingen. <a href="#/kies">Log je eerste set</a></p>}
    <ul className="list">{items.slice(0, limit).map(({ at, w, sets, c }) => c
      ? <li key={c.id}><div className="line"><strong>{day(at)}</strong><span>{c.type}, {fmt(c.minutes)} min{c.km !== null && `, ${fmt(c.km)} km`}</span>
          <button className="quiet" aria-label={`${c.type} verwijderen`} onClick={async () => { await db.cardio.delete(c.id); toast('Cardio verwijderd', () => db.cardio.add(c)) }}>Verwijderen</button></div></li>
      : <li key={w.id}><button aria-expanded={open === w.id} onClick={() => setOpen(open === w.id ? null : w.id)}><strong>{day(at)}</strong>
          <span>{sets.filter(s => !s.warmup).length} sets, {Math.max(1, Math.round((sets[sets.length - 1].at - at) / 60_000))} min{w === active && ', bezig'}</span></button>
        {open === w.id && <div className="detail">{[...Map.groupBy(sets, s => s.exerciseId)].map(([id, list]) => { const ex = data.byId.get(id)
          return ex && <div key={id}><a href={`#/oefening/${id}`}>{ex.name}</a><div className="chips">{list.map(s => <button key={s.id} onClick={() => setEdit(s)}>{setText(s, ex.load)}{s.warmup && ' (opwarmen)'}{s.pain && ' (pijn)'}</button>)}</div></div> })}
          <button className="danger" onClick={() => remove(w.id, sets)}>Training verwijderen</button></div>}</li>)}</ul>
    {items.length > limit && <button onClick={() => setLimit(limit + 30)}>Meer tonen</button>}
    {edit && <SetEditor set={edit} ex={data.byId.get(edit.exerciseId)!} onClose={() => setEdit(null)} />}</>
}

export function ExerciseHistory({ data, ex }: { data: Data; ex: Exercise }) {
  const ids = [...new Set(data.sets.filter(s => s.exerciseId === ex.id).map(s => s.machineId))]
  const strength = ex.load === 'external'
  return <><h1>{ex.name}</h1>
    <p className="muted">{strength ? 'Geschat gewicht dat je één keer kunt heffen, in kg.' : ex.load === 'duration' ? 'Langste set, in seconden.' : 'Meeste reps in één set.'}</p>
    {!ids.length && <p>Nog geen sets gelogd.</p>}
    {ids.map(id => {
      const s = sessionsOf(data.sets, id)
      const points = s.flatMap(x => { const v = strength ? bestIndex(ex, x.sets) : Math.max(0, ...x.sets.filter(y => !y.warmup).map(y => y.reps)) || null; return v === null ? [] : [{ at: x.at, v }] })
      return <section key={id}>{ids.length > 1 && <h2>{machineOf(data, ex, id).name || 'Standaard'}</h2>}<Chart points={points} />
        <ul className="list">{[...s].reverse().map(x => <li key={x.at}><div className="line"><strong>{day(x.at)}</strong><span>{x.sets.map(y => setText(y, ex.load) + (y.warmup ? ' (opwarmen)' : '')).join(' / ')}</span></div></li>)}</ul></section>
    })}
    <a className="button primary" href={`#/log/${ex.id}`}>Set loggen</a></>
}

function Chart({ points }: { points: { at: number; v: number }[] }) {
  if (points.length < 2) return <p className="muted">Na twee trainingen zie je hier een grafiek.</p>
  const v = points.map(p => p.v), lo = Math.min(...v), hi = Math.max(...v), t0 = points[0].at, t1 = points[points.length - 1].at
  const x = (t: number) => 46 + (264 * (t - t0)) / (t1 - t0 || 1), y = (n: number) => hi === lo ? 60 : 105 - (90 * (n - lo)) / (hi - lo)
  const d = (t: number) => new Date(t).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })
  return <svg className="chart" viewBox="0 0 320 135" role="img" aria-label={`Van ${fmt(Math.round(v[0]))} naar ${fmt(Math.round(v[v.length - 1]))} in ${points.length} trainingen`}>
    <path className="grid" d="M46 15H310M46 105H310" /><text x="40" y="19" textAnchor="end">{fmt(Math.round(hi))}</text>{hi !== lo && <text x="40" y="109" textAnchor="end">{fmt(Math.round(lo))}</text>}
    <polyline points={points.map(p => `${x(p.at)},${y(p.v)}`).join(' ')} />{points.map(p => <circle key={p.at} cx={x(p.at)} cy={y(p.v)} r="3.5" />)}
    <text x="46" y="127">{d(t0)}</text><text x="310" y="127" textAnchor="end">{d(t1)}</text></svg>
}
