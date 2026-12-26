import { useEffect, useRef, useState, type ReactNode } from 'react'
import { db, type Exercise, type WSet } from './db'

const PATHS = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  body: 'M12 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM5 10c4 1.2 10 1.2 14 0M9.5 11v5L8 22M14.5 11v5L16 22M9.5 16h5',
  history: 'M4 5v5h5M4.6 10A8 8 0 1 1 4 13.5M12 8v4.5l3 2',
  plus: 'M12 5v14M5 12h14', month: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4', up: 'M12 19V6M6 11l6-6 6 6', close: 'M6 6l12 12M18 6L6 18', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7',
  check: 'M5 12.5l4.5 4.5L19 7.5', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5', repeat: 'M5 11V9a3 3 0 0 1 3-3h10l-3-3M19 13v2a3 3 0 0 1-3 3H6l3 3',
  chart: 'M4 19h16M6 15l4-5 4 3 5-7', phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2', heart: 'M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200C20 15 12 20 12 20z',
  barbell: 'M2 12h20M6 6v12M18 6v12M3.500 9v6M20.500 9v6', dumbbell: 'M8 12h8M8 7v10M16 7v10M5 9v6M19 9v6',
  machine: 'M5 21V4h14v17M9 4v9h6V4M9 8h6M12 13v5M8 18h8', cable: 'M6 21V3h12M18 3v8M16 11h4l-2 4zM4 21h6', run: 'M14 5.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM7 11l4-3 3 2 1 3h3M11 8l-1 6 4 2v5M10 14l-1 3-4 1',
}
export type IconName = keyof typeof PATHS
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
const toolIcon = (ex: Exercise): IconName => /dumbbell|kettlebell/i.test(ex.tool) ? 'dumbbell' : /kabel/i.test(ex.tool) ? 'cable' : /barbell|bar$/i.test(ex.tool) ? 'barbell'
  : ex.load === 'bodyweight' || ex.load === 'duration' ? 'body' : /machine|loaded|gewichtenstapel/i.test(ex.tool) ? 'machine' : 'dumbbell'
export const Tile = ({ ex }: { ex: Exercise }) => <span className="tile"><Icon name={toolIcon(ex)} /></span>

let moved = false
addEventListener('hashchange', () => { moved = true })
export function Head({ title, over, back, children }: { title: string; over?: string; back?: boolean; children?: ReactNode }) {
  return <header className="top">{(back || children) && <div className="bar">{back && <button className="round" aria-label="Terug" onClick={() => moved ? history.back() : go('')}><Icon name="back" /></button>}<span />{children}</div>}
    {over && <p className="over">{over}</p>}<h1>{title}</h1></header>
}

/** Vaste functies als ref: ze scrollen alleen als het element verschijnt, niet bij elke wijziging. */
export const toMiddle = (el: Element | null) => { el?.scrollIntoView({ block: 'center' }) }
export const toCenter = (el: Element | null) => { el?.scrollIntoView({ inline: 'center', block: 'nearest' }) }

export const go = (path: string) => { location.hash = '#/' + path }
/** Gaat verder zonder extra stap terug, bijvoorbeeld naar de volgende oefening. */
export const jump = (path: string) => location.replace('#/' + path)

export function toast(text: string, undo?: () => unknown) {
  dispatchEvent(new CustomEvent('toast', { detail: { text, undo } }))
}
export function Toast() {
  const [t, setT] = useState<{ text: string; undo?: () => unknown } | null>(null)
  useEffect(() => {
    let timer = 0
    const on = (e: Event) => { clearTimeout(timer); const d = (e as CustomEvent).detail; setT(d); timer = window.setTimeout(() => setT(null), d.undo ? 6000 : 2500) }
    addEventListener('toast', on)
    return () => { removeEventListener('toast', on); clearTimeout(timer) }
  }, [])
  return <div className="toast-area" role="status">{t && <div className="toast"><Icon name="check" /><span>{t.text}</span>
    {t.undo && <button onClick={() => { t.undo!(); setT(null) }}>Ongedaan maken</button>}</div>}</div>
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }}>
    <div className="sheet"><header><h2>{title}</h2><button className="quiet" onClick={onClose}>Sluiten</button></header>{children}</div></dialog>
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

export function Rir({ value, onChange, hint }: { value: number | null; onChange: (n: number) => void; hint?: string }) {
  return <div className="rir" role="group" aria-label="Reps over (RIR)"><span className="label">Hoeveel reps had je er nog gekund?</span><div>
    {[0, 1, 2, 3, 4].map(n => <button key={n} aria-pressed={value === n} onClick={() => onChange(n)}>{n === 4 ? '4+' : n}</button>)}</div><p className="ends"><span>niets meer</span>{hint && <b>{hint}</b>}<span>makkelijk</span></p></div>
}

export const Toggle = ({ on, set, children }: { on: boolean; set: (b: boolean) => void; children: ReactNode }) =>
  <label className="toggle pill"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><span>{children}</span></label>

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
