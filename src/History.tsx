import { useState } from 'react'
import uitleg from './data/uitleg.json'
import { activeWorkout, addSets, db, deleteWorkout, machineOf, sessionsOf, startWorkout, type Cardio, type Data, type Exercise, type Routine, type Workout, type WSet } from './db'
import { bodyIndex, bodyKg, dayKey, usesBody } from './plan'
import { Search } from './Picker'
import { RoutineSheet } from './Routines'
import { bestIndex, type Session } from './scores'
import { bestSet, fmt, setText } from './stats'
import { checkSet, go, Head, Icon, NumField, parse, Rir, SetEditor, show, Sheet, Tile, toast } from './ui'

const day = (t: number) => new Date(t).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' })
const month = (t: number) => new Date(t).toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' })

export function History({ data }: { data: Data }) {
  const [add, setAdd] = useState(false)
  return <><Head title="Logboek" /><button className="round corner" aria-label="Vroegere training toevoegen" onClick={() => setAdd(true)}><Icon name="plus" /></button>
    <Feed data={data} months />{add && <PastSheet data={data} onClose={() => setAdd(false)} />}</>
}

export function NoteSheet({ w, onClose }: { w: Workout; onClose: () => void }) {
  const [note, setNote] = useState(w.note ?? '')
  return <Sheet title="Notitie" onClose={onClose}>
    <label className="field">Hoe ging deze training?<textarea value={note} maxLength={300} rows={3} placeholder="Bijvoorbeeld slecht geslapen" onChange={e => setNote(e.target.value)} /></label>
    <button className="primary" onClick={async () => { await db.workouts.update(w.id, { note: note.trim() }); onClose() }}>Opslaan</button></Sheet>
}

/** Trainingen en cardio als kaarten, nieuwste eerst. */
export function Feed({ data, months }: { data: Data; months?: boolean }) {
  const [limit, setLimit] = useState(months ? 30 : 3)
  const active = activeWorkout(data.workouts, data.sets)
  const perWorkout = Map.groupBy(data.sets, s => s.workoutId)
  const items = [
    ...data.workouts.map(w => ({ at: w.startedAt, w, sets: perWorkout.get(w.id) ?? [], c: null })).filter(x => x.sets.length && (months || x.w !== active)),
    ...data.cardio.map(c => ({ at: c.at, w: null, sets: [], c })),
  ].sort((a, b) => b.at - a.at)
  if (!items.length) return <div className="empty card"><img className="art" src="logboek.webp" alt="" /><h2>Nog geen trainingen</h2><p>Je trainingen verschijnen hier zodra je je eerste set logt.</p></div>
  return <>{items.slice(0, limit).map(({ at, w, sets, c }, i, all) => <div className="post" key={c ? c.id : w.id}>
    {months && (i === 0 || month(at) !== month(all[i - 1].at)) && <h2 className="month">{month(at)}</h2>}
    {c ? <CardioCard c={c} /> : <WorkoutCard data={data} w={w} sets={sets} active={active} />}</div>)}
    {items.length > limit && (months ? <button onClick={() => setLimit(limit + 30)}>Meer tonen</button> : <button onClick={() => go('geschiedenis')}>Alle trainingen</button>)}</>
}

function CardioCard({ c }: { c: Cardio }) {
  return <article className="card"><header><span className="tile"><Icon name="run" /></span><div className="two"><strong>{day(c.at)}</strong>
    <span>{c.type}, {fmt(c.minutes)} min{c.km !== null && `, ${fmt(c.km)} km`}</span></div>
    <button className="quiet" aria-label={`${c.type} verwijderen`} onClick={async () => { await db.cardio.delete(c.id); toast('Cardio verwijderd', () => db.cardio.add(c)) }}>Wissen</button></header></article>
}

/** Een training van vroeger invullen, of sets toevoegen aan een bestaande training. */
function PastSheet({ data, w, onClose }: { data: Data; w?: Workout; onClose: () => void }) {
  const local = (t: number) => `${dayKey(t)}T${new Date(t).toTimeString().slice(0, 5)}`
  const [when, setWhen] = useState(() => `${dayKey(Date.now() - 86_400_000)}T18:00`), [target, setTarget] = useState(w), [ex, setEx] = useState<Exercise | null>(null)
  const [weight, setWeight] = useState(''), [reps, setReps] = useState(''), [count, setCount] = useState('3'), [rir, setRir] = useState<number | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const saved = target ? data.sets.filter(s => s.workoutId === target.id) : []
  const pick = (e: Exercise) => { const last = data.sets.findLast(s => s.exerciseId === e.id && !s.warmup); setEx(e); setWeight(show(last?.weight ?? (e.load === 'external' ? null : 0))); setReps(show(last?.reps ?? null)); setRir(null); setError('') }
  const save = async () => {
    const startedAt = target?.startedAt ?? new Date(when).getTime(), n = parse(count), kg = ex!.unit ? parse(weight) : 0, r = parse(reps)
    if (!(startedAt > 0 && startedAt <= Date.now())) return setError('Kies een moment in het verleden.')
    const wrong = checkSet(ex!, kg, r, rir, false)
    if (wrong) return setError(wrong)
    if (!(Number.isInteger(n) && n >= 1 && n <= 20)) return setError('Vul 1 tot 20 sets in.')
    setBusy(true)
    const to = target ?? { id: crypto.randomUUID(), startedAt, endedAt: startedAt, plan: [] }
    const machineId = data.sets.findLast(s => s.exerciseId === ex!.id)?.machineId ?? ex!.id
    try { await addSets(to, Array.from({ length: n }, () => ({ exerciseId: ex!.id, machineId, weight: kg, reps: r, rir: ex!.load === 'duration' ? null : rir, warmup: false, pain: false }))); setTarget(to); setEx(null) }
    catch { setError('Bewaren lukte niet. Probeer het opnieuw.') } finally { setBusy(false) }
  }
  return <Sheet title={w ? 'Sets toevoegen' : 'Vroegere training'} onClose={onClose}>
    {target ? <p className="muted">{day(target.startedAt)}, {saved.length} {saved.length === 1 ? 'set' : 'sets'}</p> : <label className="field">Wanneer trainde je?<input type="datetime-local" value={when} max={local(Date.now())} onChange={e => setWhen(e.target.value)} /></label>}
    {!ex ? <><Search data={data} label={saved.length ? 'Nog een oefening' : 'Oefening'} skip={[]} first={data.sets.map(s => s.exerciseId).reverse()} onPick={pick} />{target && !w && <button className="primary" onClick={onClose}>Klaar</button>}</>
      : <><div className="line chosen"><Tile ex={ex} /><strong>{ex.name}</strong><button className="quiet" onClick={() => setEx(null)}>Wijzigen</button></div>
        <div className="pair">{ex.unit && <NumField label={`Gewicht (${ex.unit})`} value={weight} onChange={setWeight} step={ex.step || 1} />}<NumField label={ex.load === 'duration' ? 'Seconden' : 'Reps'} value={reps} onChange={setReps} step={ex.load === 'duration' ? 5 : 1} whole /></div>
        <NumField label="Aantal gelijke sets" value={count} onChange={setCount} step={1} whole />
        {ex.load !== 'duration' && <Rir value={rir} onChange={setRir} />}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy} onClick={save}>Toevoegen</button></>}
  </Sheet>
}

export function Uitleg({ ex }: { ex: Exercise }) {
  const text = uitleg.find(u => u.ids.includes(ex.id))?.text
  return text ? <details className="card"><summary>Zo doe je het</summary><p>{text}</p></details> : null
}

function WorkoutCard({ data, w, sets, active }: { data: Data; w: Workout; sets: WSet[]; active?: Workout }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(false), [more, setMore] = useState(false), [keep, setKeep] = useState<Routine | null>(null), [edit, setEdit] = useState<WSet | null>(null)
  const groups = [...Map.groupBy(sets, s => s.exerciseId)].flatMap(([id, list]) => { const ex = data.byId.get(id); return ex ? [{ ex, list }] : [] })
  const remove = async () => {
    if (!confirm('Deze training met al haar sets verwijderen?')) return
    await deleteWorkout(w.id)
    toast('Training verwijderd', () => db.transaction('rw', db.workouts, db.sets, async () => { await db.workouts.put(w); await db.sets.bulkPut(sets) }))
  }
  const n = sets.filter(s => !s.warmup).length
  return <article className="card"><header><Tile ex={groups[0]?.ex ?? data.exercises[0]} /><div className="two"><strong>{day(w.startedAt)}</strong>
      <span>{n} {n === 1 ? 'set' : 'sets'} · {Math.max(1, Math.round((sets[sets.length - 1].at - w.startedAt) / 60_000))} min{w === active && ' · bezig'}</span></div></header>
    {w.note && <p className="memo">{w.note}</p>}
    {!open && <ul className="lines">{groups.slice(0, 5).map(({ ex, list }) => { const b = bestSet(ex, list)
      return <li key={ex.id}><span>{ex.name}</span><b>{b ? setText({ ...b, rir: null }, ex.load) : 'opwarmen'}</b></li> })}
      {groups.length > 5 && <li><span>en {groups.length - 5} meer</span></li>}</ul>}
    {open && <div className="detail">{groups.map(({ ex, list }) => <div key={ex.id}><a href={`#/oefening/${ex.id}`}>{ex.name}</a>
      <div className="chips">{list.map(s => <button key={s.id} onClick={() => setEdit(s)}>{setText(s, ex.load)}{s.warmup && ' (opwarmen)'}{s.pain && ' (pijn)'}</button>)}</div></div>)}
      <button onClick={() => setMore(true)}>Sets toevoegen</button>
      <button onClick={() => setNote(true)}>{w.note ? 'Notitie aanpassen' : 'Notitie toevoegen'}</button>
      <button onClick={() => setKeep({ id: crypto.randomUUID(), name: '', plan: groups.map(g => g.ex.id), at: Date.now() })}>Bewaren als schema</button>
      <button className="danger" onClick={remove}>Training verwijderen</button></div>}
    <footer><button className="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Minder tonen' : 'Alle sets'}</button>
      {!active && <button className="quiet" onClick={async () => { await startWorkout(groups.map(g => g.ex.id), w.routineId); go(''); scrollTo(0, 0) }}><Icon name="repeat" />Herhaal training</button>}</footer>
    {edit && <SetEditor set={edit} ex={data.byId.get(edit.exerciseId)!} onClose={() => setEdit(null)} />}
    {more && <PastSheet data={data} w={w} onClose={() => setMore(false)} />}{note && <NoteSheet w={w} onClose={() => setNote(false)} />}{keep && <RoutineSheet data={data} routine={keep} onClose={() => setKeep(null)} />}</article>
}

/** Punten en uitleg voor de grafiek van één oefening op één toestel. */
export function chartOf(data: Data, ex: Exercise, machineId: string) {
  // Bij optrekken en dips tilt je je eigen gewicht mee.
  const body = usesBody(ex) && data.weights.length > 0
  const strength = ex.load === 'external' || body
  const value = (x: Session) => body ? bodyIndex(ex, x.sets, bodyKg(data.weights, x.at))
    : strength ? bestIndex(ex, x.sets)
    : Math.max(0, ...x.sets.filter(s => !s.warmup).map(s => s.reps)) || null
  const points = sessionsOf(data.sets, machineId).flatMap(x => { const v = value(x); return v === null ? [] : [{ at: x.at, v }] })
  const text = body ? 'Geschat maximum voor één keer, met je lichaamsgewicht meegeteld, in kg.'
    : strength ? 'Geschat gewicht dat je één keer kunt heffen, in kg.'
    : ex.load === 'duration' ? 'Langste set, in seconden.' : 'Meeste reps in één set.'
  return { points, text, needsWeight: usesBody(ex) && !body }
}

/** Alle trainingen van één oefening, per toestel. */
export function ExerciseHistory({ data, ex }: { data: Data; ex: Exercise }) {
  const ids = [...new Set(data.sets.filter(s => s.exerciseId === ex.id).map(s => s.machineId))]
  const { text, needsWeight } = chartOf(data, ex, ex.id)
  return <>
    <Head title={ex.name} back />
    <p className="muted">{text}{needsWeight && <> Vul bij <a href="#/lichaam">Lichaam</a> je gewicht in om je kracht te zien.</>}</p>
    <Uitleg ex={ex} />
    {!ids.length && <p>Nog geen sets van deze oefening.</p>}
    {ids.map(id => <section key={id}>
      {ids.length > 1 && <h2>{machineOf(data, ex, id).name || 'Standaard'}</h2>}
      <Chart points={chartOf(data, ex, id).points} />
      <ul className="list">{sessionsOf(data.sets, id).reverse().map((x, i) => <li key={i}><div className="line"><div className="two">
        <strong>{day(x.at)}</strong>
        <span>{x.sets.map(s => setText(s, ex.load) + (s.warmup ? ' (opwarmen)' : '')).join(' / ')}</span></div></div></li>)}</ul>
    </section>)}
    <a className="button primary" href={`#/log/${ex.id}`}>Set loggen</a>
  </>
}

export function Chart({ points, what = 'trainingen', digits = 0 }: { points: { at: number; v: number }[]; what?: string; digits?: number }) {
  if (points.length < 2) return <p className="muted">Na twee {what} zie je hier een grafiek.</p>
  const num = (n: number) => fmt(Number(n.toFixed(digits)))
  const v = points.map(p => p.v), lo = Math.min(...v), hi = Math.max(...v), t0 = points[0].at, t1 = points[points.length - 1].at
  const x = (t: number) => 46 + (260 * (t - t0)) / (t1 - t0 || 1), y = (n: number) => hi === lo ? 60 : 105 - (85 * (n - lo)) / (hi - lo)
  const d = (t: number) => new Date(t).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })
  const line = points.map(p => `${x(p.at)},${y(p.v)}`).join(' ')
  return <div className="card chartcard"><p><b>{num(v[v.length - 1])}</b> {hi !== lo && <span>{v[v.length - 1] >= v[0] ? '+' : '−'}{num(Math.abs(v[v.length - 1] - v[0]))} sinds {d(t0)}</span>}</p>
    <svg className="chart" viewBox="0 0 320 135" role="img" aria-label={`Van ${num(v[0])} naar ${num(v[v.length - 1])} in ${points.length} ${what}`}>
    <path className="grid" d="M46 20H306M46 105H306" /><text x="40" y="24" textAnchor="end">{num(hi)}</text>{hi !== lo && <text x="40" y="109" textAnchor="end">{num(lo)}</text>}
    <polygon points={`46,105 ${line} ${x(t1)},105`} /><polyline points={line} />{points.map((p, i) => <circle key={i} cx={x(p.at)} cy={y(p.v)} r="3.5" />)}
    <text x="46" y="127">{d(t0)}</text><text x="306" y="127" textAnchor="end">{d(t1)}</text></svg></div>
}
