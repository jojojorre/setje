import { useState } from 'react'
import { activeWorkout, db, startWorkout, type Data, type Routine } from './db'
import { EXAMPLES } from './examples'
import { Search } from './Picker'
import { nextRoutine } from './plan'
import { go, Head, Icon, Sheet, Tile, toast } from './ui'

const start = async (data: Data, r: Routine) => { const plan = r.plan.filter(id => data.byId.has(id)); await startWorkout(plan, r.id); go(plan[0] ? `log/${plan[0]}` : 'kies') }

/** Startknoppen op Vandaag: het schema dat aan de beurt is, of een vrije training. */
export function Start({ data }: { data: Data }) {
  const next = nextRoutine(data.routines, data.workouts)
  return next ? <><button className="primary big" onClick={() => start(data, next)}>Start {next.name}</button>
      <div className="duo"><button onClick={() => go('kies')}>Vrije training</button><button onClick={() => go('schemas')}>Schema’s</button></div></>
    : <><button className="primary big" onClick={() => go('kies')}>Training starten</button><button onClick={() => go('schemas')}>Schema maken</button></>
}

export function Schemas({ data }: { data: Data }) {
  const [edit, setEdit] = useState<Routine | null>(null), { routines } = data, next = nextRoutine(routines, data.workouts), busy = !!activeWorkout(data.workouts, data.sets)
  return <><Head title="Schema’s" back />
    {busy && <p className="note">Er loopt al een training. Rond die eerst af om een schema te starten.</p>}
    {routines.length ? <ul className="list">{routines.map(r => <li key={r.id} className="split"><button disabled={busy} onClick={() => start(data, r)} aria-label={`${r.name} starten`}><div className="two"><strong>{r.name}</strong>
        <span>{r === next && 'Aan de beurt · '}{r.plan.length} {r.plan.length === 1 ? 'oefening' : 'oefeningen'}</span></div></button>
        <button className="quiet" aria-label={`${r.name} aanpassen`} onClick={() => setEdit(r)}>Aanpassen</button></li>)}</ul>
      : <div className="card empty"><img className="art" src="schema.webp" alt="" /><h2>Train met een vast schema</h2><p>Je start het met één tik en de app houdt bij welk schema aan de beurt is.</p>
        <button className="primary" onClick={() => db.routines.bulkAdd(EXAMPLES.map((e, i) => ({ ...e, id: crypto.randomUUID(), at: Date.now() + i })))}>Begin met Push, Pull en Benen</button></div>}
    <button onClick={() => setEdit({ id: crypto.randomUUID(), name: '', plan: [], at: Date.now() })}>Nieuw schema</button>
    {edit && <RoutineSheet data={data} routine={edit} onClose={() => setEdit(null)} />}</>
}

export function RoutineSheet({ data, routine, onClose }: { data: Data; routine: Routine; onClose: () => void }) {
  const [name, setName] = useState(routine.name), [plan, setPlan] = useState(routine.plan.filter(id => data.byId.has(id))), [error, setError] = useState('')
  const known = data.routines.some(r => r.id === routine.id)
  const save = async () => {
    if (!name.trim()) return setError('Geef je schema een naam.')
    if (!plan.length) return setError('Voeg minstens één oefening toe.')
    await db.routines.put({ ...routine, name: name.trim(), plan })
    toast('Schema bewaard')
    onClose()
  }
  const remove = async () => { await db.routines.delete(routine.id); toast('Schema verwijderd', () => db.routines.add(routine)); onClose() }
  return <Sheet title={known ? 'Schema aanpassen' : 'Nieuw schema'} onClose={onClose}>
    <label className="field">Naam<input value={name} maxLength={40} placeholder="Bijvoorbeeld Push" onChange={e => setName(e.target.value)} /></label>
    {plan.length > 0 && <ol className="rows">{plan.map((id, i) => { const ex = data.byId.get(id)!
      return <li key={id} className="split"><span className="line"><Tile ex={ex} /><strong>{ex.name}</strong></span>
        {i > 0 && <button className="mini" aria-label={`${ex.name} omhoog`} onClick={() => setPlan(plan.with(i, plan[i - 1]).with(i - 1, id))}><Icon name="up" /></button>}
        <button className="mini" aria-label={`${ex.name} weghalen`} onClick={() => setPlan(plan.filter(x => x !== id))}><Icon name="close" /></button></li> })}</ol>}
    <Search data={data} label="Oefening toevoegen" skip={plan} onPick={e => { setPlan([...plan, e.id]); setError('') }} />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={save}>Schema opslaan</button>
    {known && <button className="danger" onClick={remove}>Schema verwijderen</button>}
  </Sheet>
}
