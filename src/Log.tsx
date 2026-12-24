import { useEffect, useState } from 'react'
import { startRest } from './App'
import models from './data/models.json'
import { activeWorkout, db, logSet, machineOf, MUSCLES, sessionsOf, type Data, type Exercise, type Machine, type WSet } from './db'
import { advise, bestIndex, daysBetween, plates, strengthIndex, type Advice, type Rules, type Session } from './scores'
import { ago, fmt, setText } from './stats'
import { checkSet, go, NumField, parse, Rir, SetEditor, Sheet, show, toast, Toggle } from './ui'

export function Log({ data, ex, wanted }: { data: Data; ex: Exercise; wanted?: string }) {
  const [id, setId] = useState(() => wanted ?? data.sets.findLast(s => s.exerciseId === ex.id)?.machineId ?? ex.id)
  const [settings, setSettings] = useState(false), [edit, setEdit] = useState<WSet | null>(null)
  const machine = machineOf(data, ex, id)
  const rules: Rules = { ...ex, step: machine.step }
  const active = activeWorkout(data.workouts, data.sets)
  const today = active ? data.sets.filter(s => s.workoutId === active.id && s.machineId === machine.id) : []
  const past = sessionsOf(data.sets, machine.id, active?.id)
  const advice = advise(rules, past, Date.now())
  const last = past[past.length - 1]
  const others = data.machines.filter(m => m.exerciseId === ex.id && m.id !== ex.id)
  return <>
    <h1>{ex.name}</h1>
    <p className="muted">{Object.entries(ex.muscles).filter(([, f]) => f === 1).map(([m]) => MUSCLES[m]).join(', ')}, {ex.min} tot {ex.max} {ex.load === 'duration' ? 'seconden' : 'reps'}. <a href={`#/oefening/${ex.id}`}>Verloop</a></p>
    <div className="row machine">
      {others.length > 0 && <label className="field">Toestel<select value={machine.id} onChange={e => setId(e.target.value)}>
        <option value={ex.id}>Standaard</option>{others.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
      <button className="quiet" onClick={() => setSettings(true)}>{machine.note ? `Instelling: ${machine.note}` : 'Toestel instellen'}</button>
    </div>
    <div className={`advice ${advice.kind}`}>
      {advice.weight !== null && <strong>{ex.load === 'external' || advice.weight > 0 ? `${fmt(advice.weight)} kg × ` : ''}{advice.reps[Math.min(today.filter(s => !s.warmup).length, advice.reps.length - 1)]}{ex.load === 'duration' ? ' s' : ex.load === 'external' || advice.weight > 0 ? '' : ' reps'}</strong>}
      <span>{advice.reason}</span>
      {last && <small>{ago(daysBetween(last.at, Date.now()))}: {last.sets.filter(s => !s.warmup).map(s => setText(s, ex.load)).join(' / ')}</small>}
    </div>
    <Form key={`${machine.id}-${today.length}`} ex={ex} rules={rules} machine={machine} advice={advice} today={today} past={past} rest={data.prefs.rest} />
    {today.length > 0 && <section><h2>Vandaag</h2><ul className="list">{today.map((s, i) => <li key={s.id}><button onClick={() => setEdit(s)}>
      <strong>{setText(s, ex.load)}</strong><span>{s.warmup ? 'Opwarmset' : `Set ${today.slice(0, i + 1).filter(x => !x.warmup).length}`}{s.pain && ', pijn'} · aanpassen</span></button></li>)}</ul></section>}
    <button onClick={() => go('')}>Klaar met deze oefening</button>
    {edit && <SetEditor set={edit} ex={ex} onClose={() => setEdit(null)} />}
    {settings && <MachineSheet ex={ex} machine={machine} onDone={setId} onClose={() => setSettings(false)} />}
  </>
}

function Form({ ex, rules, machine, advice, today, past, rest }: { ex: Exercise; rules: Rules; machine: Machine; advice: Advice; today: WSet[]; past: Session[]; rest: number }) {
  const work = today.filter(s => !s.warmup), prev = work[work.length - 1], n = work.length
  const planned = advice.reps[Math.min(n, advice.reps.length - 1)]
  const [weight, setWeight] = useState(show(prev?.weight ?? advice.weight ?? (ex.load === 'external' ? null : 0)))
  const [reps, setReps] = useState(show(prev && prev.weight !== advice.weight ? prev.reps : planned ?? prev?.reps ?? null))
  const [rir, setRir] = useState<number | null>(null), [warmup, setWarmup] = useState(false), [pain, setPain] = useState(false)
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const [from, setFrom] = useState<number | null>(null), [, tick] = useState(0)
  useEffect(() => { if (from === null) return; const t = setInterval(() => tick(x => x + 1), 250); return () => clearInterval(t) }, [from])
  const elapsed = from === null ? 0 : Math.floor((Date.now() - from) / 1000)
  const before = past[past.length - 1]?.sets.filter(s => !s.warmup).length
  const w = parse(weight), disc = ex.unit === 'kg met stang' && w >= 20 ? plates(w) : null

  const save = async () => {
    const weightNum = ex.unit ? w : 0, r = parse(reps), err = checkSet(ex, weightNum, r, rir, warmup)
    if (err) return setError(err)
    setBusy(true)
    const set = { exerciseId: ex.id, machineId: machine.id, weight: weightNum, reps: r, rir: ex.load === 'duration' ? null : rir, warmup, pain }
    try { await logSet(set) } catch { setBusy(false); return setError('Bewaren lukte niet. Controleer of je telefoon nog opslagruimte heeft.') }
    void navigator.storage?.persist?.()
    if (!warmup) startRest(rest)
    const now = strengthIndex(rules, set), best = bestIndex(rules, [...past.flatMap(s => s.sets), ...today])
    toast(now !== null && past.length > 0 && best !== null && now > best ? `Nieuw record op ${ex.name}!` : 'Set bewaard')
  }
  return <section className="form">
    <div className="head"><h2>{warmup ? 'Opwarmset' : `Set ${n + 1}`}{!warmup && before ? <small> van {Math.max(before, n + 1)}</small> : null}</h2><Toggle on={warmup} set={setWarmup}>Opwarmset</Toggle><Toggle on={pain} set={setPain}>Pijn</Toggle></div>
    <div className="pair">
    {ex.unit && <NumField label={`Gewicht (${ex.unit})`} value={weight} onChange={setWeight} step={machine.step || 1} />}
    <NumField label={ex.load === 'duration' ? 'Seconden' : 'Reps'} value={reps} onChange={setReps} step={ex.load === 'duration' ? 5 : 1} whole />
    </div>
    {disc && <p className="muted center">{disc.side.length ? `Per kant: ${disc.side.map(fmt).join(' + ')}` : 'Alleen de stang van 20 kg'}{disc.rest > 0 && ` (${fmt(disc.rest)} kg past niet met gewone schijven)`}</p>}
    {ex.load === 'duration' ? <button onClick={() => { if (from === null) setFrom(Date.now()); else { setReps(String(Math.max(1, elapsed))); setFrom(null) } }}>{from === null ? 'Stopwatch starten' : `Stop bij ${elapsed} s`}</button>
      : <Rir value={rir} onChange={v => { setRir(v); setError(null) }} />}
    {ex.unit === 'kg per kant' && <p className="muted">Links en rechts samen log je als één set.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary big" disabled={busy} onClick={save}>Set klaar</button>
  </section>
}

function MachineSheet({ ex, machine, onDone, onClose }: { ex: Exercise; machine: Machine; onDone: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(machine.name), [step, setStep] = useState(show(machine.step)), [note, setNote] = useState(machine.note), [error, setError] = useState('')
  const standard = machine.id === ex.id
  const save = async (fresh: boolean) => {
    const s = ex.unit ? parse(step) : 0
    if (ex.unit && !(s > 0 && s <= 100)) return setError('Vul een gewichtsstap in, bijvoorbeeld 2,5.')
    if ((fresh || !standard) && !name.trim()) return setError('Geef het toestel een naam.')
    const id = fresh ? crypto.randomUUID() : machine.id
    await db.machines.put({ id, exerciseId: ex.id, name: fresh || !standard ? name.trim() : '', step: s, note: note.trim() })
    onDone(id)
    onClose()
  }
  return <Sheet title="Toestel" onClose={onClose}>
    {ex.unit && <NumField label="Kleinste gewichtsstap (kg)" value={step} onChange={setStep} step={0.5} />}
    <label className="field">Notitie, zoals zithoogte<input value={note} maxLength={60} onChange={e => setNote(e.target.value)} /></label>
    {!standard && <label className="field">Naam<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={() => save(false)}>Opslaan</button>
    {standard && <><h2>Ander toestel voor deze oefening?</h2>
      <p className="muted">40 kg voelt niet op elk toestel even zwaar. Met een eigen naam houdt de app de gewichten apart.</p>
      <label className="field">Naam op het toestel<input list="models" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
      <datalist id="models">{models.filter(m => m.ids.includes(ex.id)).map(m => <option key={m.brand + m.name} value={`${m.brand.split(' / ')[0]} ${m.name}`} />)}</datalist>
      <button onClick={() => save(true)}>Apart toestel toevoegen</button></>}
  </Sheet>
}
