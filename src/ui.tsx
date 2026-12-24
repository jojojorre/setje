import { useEffect, useRef, useState, type ReactNode } from 'react'
import { db, type Exercise, type WSet } from './db'

export const go = (path: string) => { location.hash = '#/' + path }

export function toast(text: string, undo?: () => unknown) {
  dispatchEvent(new CustomEvent('toast', { detail: { text, undo } }))
}
export function Toast() {
  const [t, setT] = useState<{ text: string; undo?: () => unknown } | null>(null)
  useEffect(() => {
    let timer = 0
    const on = (e: Event) => { clearTimeout(timer); setT((e as CustomEvent).detail); timer = window.setTimeout(() => setT(null), 6000) }
    addEventListener('toast', on)
    return () => { removeEventListener('toast', on); clearTimeout(timer) }
  }, [])
  return <div className="toast-area" role="status">{t && <div className="toast"><span>{t.text}</span>
    {t.undo && <button onClick={() => { t.undo!(); setT(null) }}>Ongedaan maken</button>}</div>}</div>
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}>
    <header><h2>{title}</h2><button className="quiet" onClick={onClose}>Sluiten</button></header>{children}</dialog>
}

export const parse = (s: string) => { const t = s.trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN }
export const show = (n: number | null) => n === null ? '' : String(Math.round(n * 100) / 100).replace('.', ',')

export function NumField({ label, value, onChange, step, whole }: { label: string; value: string; onChange: (v: string) => void; step: number; whole?: boolean }) {
  const move = (d: number) => onChange(show(Math.max(0, (parse(value) || 0) + d)))
  return <div className="numfield"><span className="label">{label}</span><div>
    <button onClick={() => move(-step)} aria-label={`${label} lager`}>−</button>
    <input value={value} onChange={e => onChange(e.target.value)} onFocus={e => e.target.select()} inputMode={whole ? 'numeric' : 'decimal'} aria-label={label} placeholder="–" />
    <button onClick={() => move(step)} aria-label={`${label} hoger`}>+</button></div></div>
}

export function Rir({ value, onChange }: { value: number | null; onChange: (n: number) => void }) {
  return <div className="rir" role="group" aria-label="Reps over (RIR)"><span className="label">Hoeveel reps had je er nog gekund?</span><div>
    {[0, 1, 2, 3, 4].map(n => <button key={n} aria-pressed={value === n} onClick={() => onChange(n)}>{n === 4 ? '4+' : n}</button>)}</div></div>
}

export const Toggle = ({ on, set, children }: { on: boolean; set: (b: boolean) => void; children: ReactNode }) =>
  <label className="toggle"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{children}</label>

/** Geeft een foutmelding, of null als de invoer klopt. */
export function checkSet(ex: Exercise, weight: number, reps: number, rir: number | null, warmup: boolean): string | null {
  if (ex.load === 'external' && !(weight > 0)) return 'Vul eerst het gewicht in.'
  if (!(weight >= 0 && weight <= 1000)) return 'Vul een gewicht in tussen 0 en 1000 kg.'
  if (!(Number.isInteger(reps) && reps >= 1 && reps <= 3600)) return ex.load === 'duration' ? 'Vul het aantal seconden in.' : 'Vul een heel aantal reps in.'
  if (ex.load !== 'duration' && !warmup && rir === null) return 'Tik aan hoeveel reps je er nog had gekund.'
  return null
}

export function SetEditor({ set, ex, onClose }: { set: WSet; ex: Exercise; onClose: () => void }) {
  const [weight, setWeight] = useState(show(set.weight)), [reps, setReps] = useState(show(set.reps))
  const [rir, setRir] = useState(set.rir), [warmup, setWarmup] = useState(set.warmup), [pain, setPain] = useState(set.pain)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    const w = ex.unit ? parse(weight) : 0, r = parse(reps), err = checkSet(ex, w, r, rir, warmup)
    if (err) return setError(err)
    await db.sets.update(set.id, { weight: w, reps: r, rir, warmup, pain })
    onClose()
  }
  const remove = async () => { await db.sets.delete(set.id); toast('Set verwijderd', () => db.sets.add(set)); onClose() }
  return <Sheet title="Set aanpassen" onClose={onClose}>
    {ex.unit && <NumField label={`Gewicht (${ex.unit})`} value={weight} onChange={setWeight} step={ex.step} />}
    <NumField label={ex.load === 'duration' ? 'Seconden' : 'Reps'} value={reps} onChange={setReps} step={ex.load === 'duration' ? 5 : 1} whole />
    {ex.load !== 'duration' && <Rir value={rir} onChange={setRir} />}
    <div className="row"><Toggle on={warmup} set={setWarmup}>Opwarmset</Toggle><Toggle on={pain} set={setPain}>Pijn</Toggle></div>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={save}>Opslaan</button>
    <button className="danger" onClick={remove}>Set verwijderen</button>
  </Sheet>
}
