import { useState } from 'react'
import { db, startWorkout, type Data, type Routine } from './db'
import { EXAMPLES } from './examples'
import { clean } from './Picker'
import { nextRoutine } from './plan'
import { go, Icon, Sheet, Tile, toast } from './ui'

/** Startknoppen op Vandaag: het schema dat aan de beurt is, een vrije training en alle schema's. */
export function Start({ data }: { data: Data }) {
  const [edit, setEdit] = useState<Routine | null>(null), { routines } = data
  const next = nextRoutine(routines, data.workouts)
  const start = async (r: Routine) => { const plan = r.plan.filter(id => data.byId.has(id)); await startWorkout(plan, r.id); if (plan[0]) go(`log/${plan[0]}`) }
  const fresh = () => setEdit({ id: crypto.randomUUID(), name: '', plan: [], at: Date.now() })
  return <>
    {next && <button className="primary big" onClick={() => start(next)}>Start {next.name}</button>}
    <button className={next ? '' : 'primary big'} onClick={() => go('kies')}>{next ? 'Vrije training' : 'Training starten'}</button>
    <section className="card"><div className="title inside"><h2>Schema’s</h2><button className="quiet" onClick={fresh}>Nieuw schema</button></div>
      {routines.length ? <ul className="rows">{routines.map(r => <li key={r.id} className="split"><button onClick={() => start(r)} aria-label={`${r.name} starten`}><div className="two"><strong>{r.name}</strong>
          <span>{r === next && 'Aan de beurt · '}{r.plan.length} {r.plan.length === 1 ? 'oefening' : 'oefeningen'}</span></div></button>
          <button className="quiet" aria-label={`${r.name} aanpassen`} onClick={() => setEdit(r)}>Aanpassen</button></li>)}</ul>
        : <><p className="muted">Bewaar een vaste training en start ze met één tik. De app houdt bij welk schema aan de beurt is.</p>
          <button onClick={() => db.routines.bulkAdd(EXAMPLES.map((e, i) => ({ ...e, id: crypto.randomUUID(), at: Date.now() + i })))}>Begin met Push, Pull en Benen</button></>}
    </section>
    {edit && <RoutineSheet data={data} routine={edit} onClose={() => setEdit(null)} />}
  </>
}

export function RoutineSheet({ data, routine, onClose }: { data: Data; routine: Routine; onClose: () => void }) {
  const [name, setName] = useState(routine.name), [plan, setPlan] = useState(routine.plan.filter(id => data.byId.has(id))), [q, setQ] = useState(''), [error, setError] = useState('')
  const known = data.routines.some(r => r.id === routine.id), words = clean(q).split(' ').filter(Boolean)
  const hits = words.length ? data.exercises.filter(e => !plan.includes(e.id) && words.every(w => clean(`${e.name} ${e.tool}`).includes(w))).slice(0, 6) : []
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
    <label className="field">Oefening toevoegen<input type="search" value={q} placeholder="Zoek een oefening" onChange={e => setQ(e.target.value)} /></label>
    {hits.length > 0 && <ul className="rows">{hits.map(e => <li key={e.id}><button onClick={() => { setPlan([...plan, e.id]); setQ(''); setError('') }}><Tile ex={e} /><div className="two"><strong>{e.name}</strong><span>{e.tool}</span></div><Icon name="plus" /></button></li>)}</ul>}
    {words.length > 0 && !hits.length && <p className="muted">Niets gevonden. Probeer een ander woord.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={save}>Schema opslaan</button>
    {known && <button className="danger" onClick={remove}>Schema verwijderen</button>}
  </Sheet>
}
