import { useEffect, useRef, useState } from 'react'
import { primeAudio, startRest } from './App'
import models from './data/models.json'
import { Uitleg } from './History'
import { Search } from './Picker'
import { activeWorkout, db, isLight, logSet, machineOf, MUSCLES, optionOf, sessionsOf, setPair, swapExercise, type Data, type Exercise, type Machine, type WSet } from './db'
import { alternatives, autoRest, effort, nextExercise, STRONG, warmups } from './plan'
import { advise, bestIndex, daysBetween, plates, strengthIndex, type Advice, type Rules, type Session, type SetData } from './scores'
import { ago, fmt, minutes, setText } from './stats'
import { checkSet, go, jump, Head, Icon, NumField, parse, Rir, SetEditor, Sheet, show, Tile, toast, Toggle } from './ui'

/** Bijvoorbeeld "60 kg, 8 reps", "12 reps" of "40 seconden". */
function lastTime(s: SetData, ex: Exercise) {
  const weight = ex.load === 'external' || s.weight > 0 ? `${fmt(s.weight)} kg, ` : ''
  return `${weight}${s.reps} ${ex.load === 'duration' ? 'seconden' : s.reps === 1 ? 'rep' : 'reps'}`
}

export function Log({ data, ex, wanted }: { data: Data; ex: Exercise; wanted?: string }) {
  const [id, setId] = useState(() => wanted ?? data.sets.findLast(s => s.exerciseId === ex.id)?.machineId ?? ex.id)
  const [settings, setSettings] = useState(false), [swap, setSwap] = useState(false), [pair, setPairing] = useState(false), [edit, setEdit] = useState<WSet | null>(null)
  const machine = machineOf(data, ex, id)
  const rules: Rules = { ...ex, step: machine.step }
  const active = activeWorkout(data.workouts, data.sets)
  const today = active ? data.sets.filter(s => s.workoutId === active.id && s.machineId === machine.id) : []
  const past = sessionsOf(data.sets, machine.id, active?.id)
  const light = isLight(data), raw = advise(rules, past, Date.now())
  const advice: Advice = light && raw.weight !== null ? { ...raw, reps: raw.reps.slice(0, Math.ceil(raw.reps.length / 2)), reason: `Lichtere week: doe de helft van je sets. ${raw.reason}` } : raw
  const partner = data.byId.get(active?.pairs?.find(p => p.includes(ex.id))?.find(x => x !== ex.id) ?? '')
  const count = (id: string) => active ? data.sets.filter(s => s.workoutId === active.id && s.exerciseId === id && !s.warmup).length : 0
  // Wat je de vorige keer deed bij dezelfde set.
  const last = past.findLast(p => p.sets.some(s => !s.warmup)), lastWork = last?.sets.filter(s => !s.warmup) ?? []
  const previous = lastWork[Math.min(today.filter(s => !s.warmup).length, lastWork.length - 1)]
  const option = optionOf(data, ex.id)
  const next = active && data.byId.get(nextExercise(active.plan.filter(x => data.byId.has(x)), new Set(data.sets.filter(s => s.workoutId === active.id).map(s => s.exerciseId)), ex.id) ?? '')
  const others = data.machines.filter(m => m.exerciseId === ex.id && m.id !== ex.id)
  return <>
    <Head title={ex.name} back><a className="round" href={`#/oefening/${ex.id}`} aria-label="Verloop"><Icon name="chart" /></a></Head>
    <div className="sub"><p className="muted">{Object.entries(ex.muscles).filter(([, f]) => f === 1).map(([m]) => MUSCLES[m]).join(', ')}, {ex.min} tot {ex.max} {ex.load === 'duration' ? 'seconden' : 'reps'}</p><button className="quiet" onClick={() => setSettings(true)}>{machine.note ? `Instelling: ${machine.note}` : 'Instellen'}</button></div>
    {option.note && <p className="memo">{option.note}</p>}
    {others.length > 0 && <label className="field">Toestel<select value={machine.id} onChange={e => setId(e.target.value)}>
        <option value={ex.id}>Standaard</option>{others.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
    {last && previous && <p className="previous">Vorige keer: <b>{lastTime(previous, ex)}</b> <small>{ago(daysBetween(last.at, Date.now()))}</small></p>}
    <div className={`advice ${advice.kind}`}><b>{advice.kind === 'pain' ? 'Let op' : 'Voorstel'}</b>
      {advice.weight !== null && <strong>{ex.load === 'external' || advice.weight > 0 ? `${fmt(advice.weight)} kg × ` : ''}{advice.reps[Math.min(today.filter(s => !s.warmup).length, advice.reps.length - 1)]}{ex.load === 'duration' ? ' s' : ex.load === 'external' || advice.weight > 0 ? '' : ' reps'}</strong>}
      <span>{advice.reason}</span>
    </div>
    {partner && <div className="tip card"><div className="two"><strong>Superset met {partner.name}</strong><span>Je wisselt na elke set en rust na de tweede.</span></div><button className="quiet" onClick={() => setPair(ex.id, null)}>Stoppen</button></div>}
    <Form key={`${machine.id}-${today.length}-${today.at(-1)?.id}`} ex={ex} rules={rules} machine={machine} advice={advice} today={today} past={past} target={Math.max(...Object.entries(ex.muscles).filter(([, f]) => f === 1).map(([m]) => data.prefs.muscles[m].target))} rest={option.rest ?? (data.prefs.rest || autoRest(ex))} light={light}
      partner={partner && { id: partner.id, first: count(ex.id) + 1 > count(partner.id) }} />
    {!past.length && !today.length && <Uitleg ex={ex} />}
    {today.length > 0 && <section><h2>Gelogd</h2><ul className="list">{today.map((s, i) => <li key={s.id}><button onClick={() => setEdit(s)}><span className="tile done"><Icon name="check" /></span>
      <div className="two"><strong>{setText(s, ex.load)}</strong><span>{s.warmup ? 'Opwarmset' : `Set ${today.slice(0, i + 1).filter(x => !x.warmup).length}`}{s.pain && ', pijn'} · aanpassen</span></div></button></li>)}</ul></section>}
    {next && <button className="onward" onClick={() => jump(`log/${next.id}`)}>Volgende: {next.name}<Icon name="next" /></button>}
    <div className="duo">{!today.length && <button onClick={() => setSwap(true)}>Toestel bezet?</button>}{!partner && <button onClick={() => setPairing(true)}>Superset</button>}</div>
    <button onClick={() => go('')}>Klaar met deze oefening</button>
    {edit && <SetEditor set={edit} ex={ex} onClose={() => setEdit(null)} />}
    {settings && <MachineSheet data={data} ex={ex} machine={machine} onDone={setId} onClose={() => setSettings(false)} />}
    {pair && <Sheet title="Superset" onClose={() => setPairing(false)}><p className="muted">Kies de oefening die je hiermee afwisselt. De rusttimer start pas na de tweede.</p>
      <Search data={data} label="Tweede oefening" skip={[ex.id]} first={[...(active?.plan ?? []), ...data.sets.map(s => s.exerciseId).reverse()]} onPick={async e => { await setPair(ex.id, e.id); setPairing(false) }} /></Sheet>}
    {swap && <Sheet title="Iets anders voor dezelfde spier" onClose={() => setSwap(false)}>
      <ul className="rows">{alternatives(ex, data.exercises, new Set(data.sets.map(s => s.exerciseId))).map(e => <li key={e.id}><button onClick={async () => { if (active) await swapExercise(active, ex.id, e.id); jump(`log/${e.id}`) }}>
        <Tile ex={e} /><div className="two"><strong>{e.name}</strong><span>{e.tool}{STRONG.has(e.id) && ' · Sterke keuze'}</span></div><Icon name="next" /></button></li>)}</ul></Sheet>}
  </>
}

function Form({ ex, rules, machine, advice, today, past, target, rest, light, partner }: { light: boolean; target: number; partner?: { id: string; first: boolean }; ex: Exercise; rules: Rules; machine: Machine; advice: Advice; today: WSet[]; past: Session[]; rest: number }) {
  const work = today.filter(s => !s.warmup), prev = work[work.length - 1], n = work.length
  const planned = advice.reps[Math.min(n, advice.reps.length - 1)]
  const workWeight = show(prev?.weight ?? advice.weight ?? (ex.load === 'external' ? null : 0)), workReps = show(prev && prev.weight !== advice.weight ? prev.reps : planned ?? prev?.reps ?? null)
  const steps = (goal: number) => ex.load === 'external' && goal > 0 ? warmups(goal, ex.unit, machine.step) : [], warmed = today.length - n
  const ramp = steps(parse(workWeight)), start = !n && warmed ? ramp[warmed] : undefined
  const [weight, setWeight] = useState(start ? show(start.weight) : workWeight), [reps, setReps] = useState(start ? show(start.reps) : workReps)
  const [rir, setRir] = useState<number | null>(null), [warmup, setWarmup] = useState(!!start), [pain, setPain] = useState(false)
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const [from, setFrom] = useState<number | null>(null), [, tick] = useState(0)
  useEffect(() => { if (from === null) return; const t = setInterval(() => tick(x => x + 1), 250); return () => clearInterval(t) }, [from])
  // Na een set staat de timer in beeld: schuif net genoeg zodat "Set klaar" erboven blijft.
  const box = useRef<HTMLElement>(null)
  useEffect(() => { if (today.length || partner) box.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const elapsed = from === null ? 0 : Math.floor((Date.now() - from) / 1000)
  const usual = Math.max(0, ...past.slice(-2).map(s => s.sets.filter(x => !x.warmup).length)), before = light ? Math.ceil(usual / 2) : usual
  // Bij een eerste keer rekent de opwarming met het gewicht dat je al invulde.
  const [list, setList] = useState(ramp)
  const toggleWarmup = (on: boolean) => {
    const plan = on && !ramp.length ? steps(parse(weight)) : ramp, s = plan[warmed]
    setWarmup(on); setList(plan); setError(null)
    if (on && s) { setWeight(show(s.weight)); setReps(show(s.reps)) } else if (!on && workWeight) { setWeight(workWeight); setReps(workReps) }
  }
  const w = parse(weight), disc = ex.unit === 'kg met stang' && w >= 20 ? plates(w) : null

  const save = async () => {
    const weightNum = ex.unit ? w : 0, r = from === null ? parse(reps) : Math.max(1, Math.floor((Date.now() - from) / 1000)), err = checkSet(ex, weightNum, r, rir, warmup)
    if (err) return setError(err)
    setBusy(true)
    primeAudio()
    const set = { exerciseId: ex.id, machineId: machine.id, weight: weightNum, reps: r, rir: ex.load === 'duration' ? null : rir, warmup, pain }
    try { await logSet(set) } catch { setBusy(false); return setError('Bewaren lukte niet. Controleer of je telefoon nog opslagruimte heeft.') }
    void navigator.storage?.persist?.()
    if (!warmup && !partner?.first) startRest(rest)
    const now = strengthIndex(rules, set), best = bestIndex(rules, [...past.flatMap(s => s.sets), ...today])
    toast(`${warmup ? 'Opwarmset' : `Set ${n + 1}`} opgeslagen${now !== null && past.length > 0 && best !== null && now > best ? '. Nieuw record!' : ''}`)
    if (!warmup && partner) jump(`log/${partner.id}`)
  }
  return <section className="form card" ref={box}>
    <div className="head"><h2>{warmup ? 'Opwarmset' : `Set ${n + 1}`}{!warmup && before ? <small> van {Math.max(before, n + 1)}</small> : null}</h2><Toggle on={warmup} set={toggleWarmup}>Opwarmset</Toggle><Toggle on={pain} set={setPain}>Pijn</Toggle></div>
    {warmup && list.length > 0 && <p className="muted">Opbouw: {list.map(s => `${fmt(s.weight)} kg × ${s.reps}`).join(', ')}</p>}
    <div className="pair">
    {ex.unit && <NumField label={`Gewicht (${ex.unit})`} value={weight} onChange={setWeight} step={machine.step || 1} />}
    <NumField label={ex.load === 'duration' ? 'Seconden' : 'Reps'} value={reps} onChange={setReps} step={ex.load === 'duration' ? 5 : 1} whole />
    </div>
    {disc && <p className="muted center">{disc.side.length ? `Per kant: ${disc.side.map(fmt).join(' + ')}` : 'Alleen de stang van 20 kg'}{disc.rest > 0 && ` (${fmt(disc.rest)} kg past niet met gewone schijven)`}</p>}
    {ex.load === 'duration' ? <button onClick={() => { if (from === null) setFrom(Date.now()); else { setReps(String(Math.max(1, elapsed))); setFrom(null) } }}>{from === null ? 'Stopwatch starten' : `Stop bij ${elapsed} s`}</button>
      : <Rir value={rir} onChange={v => { setRir(v); setError(null) }} hint={warmup ? undefined : effort(ex, target, !light && before > 1 && n + 1 >= before)} />}
    {ex.unit === 'kg per kant' && <p className="muted">Links en rechts samen log je als één set.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary big" disabled={busy} onClick={save}>Set klaar</button>
  </section>
}

function MachineSheet({ data, ex, machine, onDone, onClose }: { data: Data; ex: Exercise; machine: Machine; onDone: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(machine.name), [step, setStep] = useState(show(machine.step)), [note, setNote] = useState(machine.note), [error, setError] = useState('')
  const [newId] = useState(() => crypto.randomUUID()), unused = !data.sets.some(s => s.exerciseId === ex.id && (machine.id === ex.id || s.machineId === machine.id))
  const own = data.own.find(e => e.id === ex.id), [title, setTitle] = useState(ex.name)
  const standard = machine.id === ex.id, option = optionOf(data, ex.id)
  const [rest, setRest] = useState(option.rest), [memo, setMemo] = useState(option.note)
  const save = async (fresh: boolean) => {
    const s = ex.unit ? parse(step) : 0
    if (ex.unit && !(s > 0 && s <= 100)) return setError('Vul een gewichtsstap in, bijvoorbeeld 2,5.')
    if ((fresh || !standard) && !name.trim()) return setError('Geef het toestel een naam.')
    if (own && !title.trim()) return setError('Geef de oefening een naam.')
    const id = fresh ? newId : machine.id
    if (own && title.trim() !== own.name) await db.exercises.update(own.id, { name: title.trim() })
    await db.machines.put({ id, exerciseId: ex.id, name: fresh || !standard ? name.trim() : '', step: s, note: note.trim() })
    if (rest !== option.rest || memo.trim() !== option.note) await db.options.put({ id: ex.id, rest, note: memo.trim() })
    onDone(id)
    onClose()
  }
  const remove = async () => {
    if (standard) { jump('kies'); await db.exercises.delete(ex.id); toast('Oefening verwijderd', () => db.exercises.put(own!)) }
    else { onDone(ex.id); onClose(); await db.machines.delete(machine.id); toast('Toestel verwijderd', () => db.machines.put(machine)) }
  }
  return <Sheet title="Instellen" onClose={onClose}>
    {own && <label className="field">Naam van de oefening<input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} /></label>}
    <label className="field">Rusttijd voor deze oefening<select value={rest ?? ''} onChange={e => setRest(e.target.value ? Number(e.target.value) : null)}><option value="">{data.prefs.rest ? 'Zoals altijd' : 'Automatisch'} ({minutes(data.prefs.rest || autoRest(ex))})</option>
      {[30, 45, 60, 90, 120, 150, 180, 240, 300].map(r => <option key={r} value={r}>{minutes(r)}</option>)}</select></label>
    <label className="field">Notitie bij de oefening<input value={memo} maxLength={200} placeholder="Bijvoorbeeld smalle greep" onChange={e => setMemo(e.target.value)} /></label>
    {ex.unit && <NumField label="Kleinste gewichtsstap (kg)" value={step} onChange={setStep} step={0.5} />}
    <label className="field">Stand van het toestel, zoals zithoogte<input value={note} maxLength={60} onChange={e => setNote(e.target.value)} /></label>
    {!standard && <label className="field">Naam<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={() => save(false)}>Opslaan</button>
    {unused && (own || !standard) && <button className="danger" onClick={remove}>{standard ? 'Oefening verwijderen' : 'Toestel verwijderen'}</button>}
    {standard && <><h2>Ander toestel voor deze oefening?</h2>
      <p className="muted">40 kg voelt niet op elk toestel even zwaar. Met een eigen naam houdt de app de gewichten apart.</p>
      <label className="field">Naam op het toestel<input list="models" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
      <datalist id="models">{models.filter(m => m.ids.includes(ex.id)).map(m => <option key={m.brand + m.name} value={`${m.brand.split(' / ')[0]} ${m.name}`} />)}</datalist>
      <button onClick={() => save(true)}>Apart toestel toevoegen</button></>}
  </Sheet>
}
