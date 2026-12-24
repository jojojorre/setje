import Dexie, { type EntityTable } from 'dexie'
import builtin from './data/exercises.json'
import { bodyKg } from './plan'
import type { Rules, Session, SetData } from './scores'

export interface Exercise extends Rules { id: string; name: string; tool: string; unit: string; muscles: Record<string, number>; start: boolean }
export interface Workout { id: string; startedAt: number; endedAt: number | null; plan: string[]; routineId?: string; note?: string; pairs?: [string, string][] }
/** Een vast trainingsschema; at bepaalt de volgorde. */
export interface Routine { id: string; name: string; plan: string[]; at: number }
/** Eigen instellingen bij een oefening; rest null betekent de algemene rusttijd. */
export interface Option { id: string; rest: number | null; note: string }
/** Eén meting per dag, met de datum als id. */
export interface Weight { id: string; at: number; kg: number }
export interface WSet extends SetData { id: string; workoutId: string; exerciseId: string; machineId: string; at: number }
/** Het standaardtoestel heeft als id de oefening-id en een lege naam. */
export interface Machine { id: string; exerciseId: string; name: string; step: number; note: string }
export interface Cardio { id: string; at: number; type: string; minutes: number; km: number | null }
export interface Prefs { id: 'prefs'; onboarded: boolean; /** 0 betekent automatisch per oefening. */ rest: number; lastBackup: number; photo?: boolean; goal?: number; light?: { from: number; to: number }; muscles: Record<string, { on: boolean; target: number }> }

export const db = new Dexie('setje', { cache: 'disabled' }) as Dexie & {
  workouts: EntityTable<Workout, 'id'>
  sets: EntityTable<WSet, 'id'>
  machines: EntityTable<Machine, 'id'>
  exercises: EntityTable<Exercise, 'id'>
  cardio: EntityTable<Cardio, 'id'>
  prefs: EntityTable<Prefs, 'id'>
  routines: EntityTable<Routine, 'id'>
  options: EntityTable<Option, 'id'>
  weights: EntityTable<Weight, 'id'>
}
db.version(1).stores({ workouts: 'id', sets: 'id, workoutId', machines: 'id', exercises: 'id', cardio: 'id', prefs: 'id' })
db.version(2).stores({ routines: 'id', options: 'id', weights: 'id' })
// Twee minuten was de standaard; wie daarop stond, gaat naar automatisch.
db.version(3).stores({}).upgrade(t => t.table('prefs').toCollection().modify((p: Prefs) => { if (p.rest === 120) p.rest = 0 }))

export const MUSCLES: Record<string, string> = {
  borst: 'Borst', lats: 'Lats', bovenrug: 'Bovenrug', 'schouder-voor': 'Schouder voor', 'schouder-zij': 'Schouder zij', 'schouder-achter': 'Schouder achter',
  biceps: 'Biceps', triceps: 'Triceps', quadriceps: 'Quadriceps', hamstrings: 'Hamstrings', bilspieren: 'Bilspieren', kuiten: 'Kuiten', buikspieren: 'Buikspieren',
  trapezius: 'Trapezius', onderrug: 'Onderrug', onderarmen: 'Onderarmen', adductoren: 'Adductoren', abductoren: 'Abductoren', scheenbeen: 'Scheenbeen', nek: 'Nek',
}
const OFF = ['trapezius', 'onderrug', 'onderarmen', 'adductoren', 'abductoren', 'scheenbeen', 'nek']
export const defaultPrefs = (target = 6): Prefs => ({
  id: 'prefs', onboarded: false, rest: 0, lastBackup: 0, goal: 3,
  muscles: Object.fromEntries(Object.keys(MUSCLES).map(m => [m, { on: !OFF.includes(m), target }])),
})

export async function loadAll() {
  const [workouts, sets, machines, own, cardio, prefs, routines, options, weights] = await Promise.all([
    db.workouts.toArray(), db.sets.toArray(), db.machines.toArray(), db.exercises.toArray(), db.cardio.toArray(), db.prefs.get('prefs'),
    db.routines.toArray(), db.options.toArray(), db.weights.toArray(),
  ])
  sets.sort((a, b) => a.at - b.at)
  workouts.sort((a, b) => b.startedAt - a.startedAt)
  routines.sort((a, b) => a.at - b.at)
  weights.sort((a, b) => a.at - b.at)
  const exercises = [...own, ...(builtin as unknown as Exercise[])]
  return { workouts, sets, machines, own, cardio, routines, options, weights, prefs: prefs ?? defaultPrefs(), exercises, byId: new Map(exercises.map(e => [e.id, e])) }
}
export type Data = Awaited<ReturnType<typeof loadAll>>
/** Aantal dagen per week dat je wilt trainen. */
export const goalOf = (d: Data) => d.prefs.goal ?? 3
export const isLight = (d: Data, now = Date.now()) => !!d.prefs.light && now >= d.prefs.light.from && now < d.prefs.light.to

const IDLE = 4 * 3_600_000
/** Een training die je vergat af te ronden, stopt na vier uur zonder set. */
export function activeWorkout(workouts: Workout[], sets: WSet[], now = Date.now()) {
  return workouts.find(w => w.endedAt === null && now - Math.max(w.startedAt, ...sets.filter(s => s.workoutId === w.id).map(s => s.at)) < IDLE)
}

async function currentWorkout(plan: string[] = [], routineId?: string) {
  const open = (await db.workouts.toArray()).filter(w => w.endedAt === null)
  const sets = await db.sets.where('workoutId').anyOf(open.map(w => w.id)).toArray()
  const active = activeWorkout(open, sets)
  for (const w of open) if (w !== active) await closeWorkout(w)
  if (active) return active
  const w: Workout = { id: crypto.randomUUID(), startedAt: Date.now(), endedAt: null, plan, ...(routineId && { routineId }) }
  await db.workouts.add(w)
  return w
}
async function closeWorkout(w: Workout) {
  const sets = await db.sets.where('workoutId').equals(w.id).toArray()
  if (sets.length) await db.workouts.update(w.id, { endedAt: Math.max(...sets.map(s => s.at)) })
  else await db.workouts.delete(w.id)
}
const tx = <T>(fn: () => Promise<T>) => db.transaction('rw', db.workouts, db.sets, fn)
export const startWorkout = (plan: string[], routineId?: string) => tx(() => currentWorkout(plan, routineId))
/** Vervangt een oefening in de lopende training, of zet ze erbij als je al sets deed. */
export const swapExercise = (w: Workout, from: string, to: string) => tx(async () => {
  const done = await db.sets.where('workoutId').equals(w.id).filter(s => s.exerciseId === from).count()
  const plan = w.plan.filter(id => id !== to), i = plan.indexOf(from)
  await db.workouts.update(w.id, { pairs: (w.pairs ?? []).filter(p => !p.includes(to)).map(([a, b]) => [a === from ? to : a, b === from ? to : b]), plan: i < 0 ? [...plan, to] : plan.toSpliced(i + (done ? 1 : 0), done ? 0 : 1, to) })
})
export const finishWorkout = (w: Workout) => tx(() => closeWorkout(w))
export const logSet = (s: Omit<WSet, 'id' | 'workoutId' | 'at'>) => tx(async () => {
  const w = await currentWorkout()
  await db.sets.add({ ...s, id: crypto.randomUUID(), workoutId: w.id, at: Date.now() })
})
/** Voegt sets toe aan een vroegere training, telkens drie minuten na de vorige, en maakt die training aan als ze nog niet bestaat. */
export const addSets = (w: Workout, list: Omit<WSet, 'id' | 'workoutId' | 'at'>[]) => tx(async () => {
  let at = Math.max(w.startedAt, ...(await db.sets.where('workoutId').equals(w.id).toArray()).map(s => s.at))
  const rows = list.map(s => ({ ...s, id: crypto.randomUUID(), workoutId: w.id, at: at = Math.min(Date.now(), at + 180_000) }))
  if (!await db.workouts.get(w.id)) await db.workouts.add(w)
  await db.sets.bulkAdd(rows)
  if (w.endedAt !== null) await db.workouts.update(w.id, { endedAt: at })
})
/** Koppelt twee oefeningen als superset in de lopende training, of maakt ze los met null. */
export const setPair = (a: string, b: string | null) => tx(async () => {
  const w = await currentWorkout([a]), pairs = (w.pairs ?? []).filter(p => !p.includes(a) && !(b && p.includes(b)))
  await db.workouts.update(w.id, { pairs: b ? [...pairs, [a, b]] : pairs, plan: [...new Set([...w.plan, a, ...(b ? [b] : [])])] })
})
export const deleteWorkout = (id: string) => tx(async () => {
  await db.sets.where('workoutId').equals(id).delete()
  await db.workouts.delete(id)
})

/** Trainingen op één toestel, oudste eerst. */
export function sessionsOf(sets: WSet[], machineId: string, skip?: string): Session[] {
  const m = new Map<string, Session>()
  for (const s of sets) if (s.machineId === machineId && s.workoutId !== skip) {
    const x = m.get(s.workoutId) ?? { at: s.at, sets: [] }
    x.at = s.at
    x.sets.push(s)
    m.set(s.workoutId, x)
  }
  return [...m.values()]
}
export const machineOf = (d: Data, ex: Exercise, id: string): Machine =>
  d.machines.find(m => m.id === id) ?? { id: ex.id, exerciseId: ex.id, name: '', step: ex.step, note: '' }

export const optionOf = (d: Data, id: string): Option => d.options.find(o => o.id === id) ?? { id, rest: null, note: '' }

const TABLES = ['workouts', 'sets', 'machines', 'exercises', 'cardio', 'prefs', 'routines', 'options', 'weights'] as const
/** Deze ontbreken in back-ups van voor versie 2 van de databank. */
const NEW = ['routines', 'options', 'weights']
export async function exportJson() {
  const out: Record<string, unknown> = { app: 'setje', version: 1, at: new Date().toISOString() }
  for (const t of TABLES) out[t] = await db.table(t).toArray()
  return JSON.stringify(out)
}

type Check = (v: any) => boolean
const str: Check = v => typeof v === 'string' && v.length < 500
const num: Check = v => Number.isFinite(v) && v >= 0
const bool: Check = v => typeof v === 'boolean'
const orNull = (c: Check): Check => v => v === null || c(v)
const maybe = (c: Check): Check => v => v === undefined || c(v)
const ids: Check = v => Array.isArray(v) && v.every(str)
const rec = (c: Check): Check => v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(c)
const SHAPE: Record<(typeof TABLES)[number], Record<string, Check>> = {
  workouts: { id: str, startedAt: num, endedAt: orNull(num), plan: ids, routineId: maybe(str), note: maybe(str), pairs: maybe(v => Array.isArray(v) && v.every(p => ids(p) && p.length === 2)) },
  sets: { id: str, workoutId: str, exerciseId: str, machineId: str, at: num, weight: num, reps: num, rir: orNull(num), warmup: bool, pain: bool },
  machines: { id: str, exerciseId: str, name: str, step: num, note: str },
  exercises: { id: str, name: str, tool: str, unit: str, start: bool, load: v => ['external', 'assisted', 'bodyweight', 'duration'].includes(v), min: num, max: num, step: num, muscles: rec(num) },
  cardio: { id: str, at: num, type: str, minutes: num, km: orNull(num) },
  routines: { id: str, name: str, plan: ids, at: num },
  options: { id: str, rest: orNull(num), note: str },
  weights: { id: str, at: num, kg: num },
  prefs: { id: v => v === 'prefs', onboarded: bool, rest: num, lastBackup: num, photo: maybe(bool), goal: maybe(v => Number.isInteger(v) && v >= 1 && v <= 7), light: maybe(v => num(v?.from) && num(v?.to)), muscles: v => rec(x => bool(x?.on) && x?.target > 0)(v) && Object.keys(MUSCLES).every(m => m in v) },
}
/** Voegt een back-up samen met wat er al staat. Bij één fout wordt niets gewijzigd. */
export async function importJson(text: string) {
  const bad = () => new Error('Dit is geen geldig back-upbestand van Setje. Er is niets gewijzigd.')
  let j: any
  try { j = JSON.parse(text) } catch { throw bad() }
  if (j?.app !== 'setje' || j.version !== 1) throw bad()
  for (const t of NEW) j[t] ??= []
  for (const t of TABLES)
    if (!Array.isArray(j[t]) || !j[t].every((r: any) => r && typeof r === 'object' && Object.entries(SHAPE[t]).every(([k, ok]) => ok(r[k])))) throw bad()
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => { for (const t of TABLES) await db.table(t).bulkPut(j[t]) })
  return j.sets.length as number
}
export async function exportCsv() {
  const d = await loadAll()
  // Een aanhalingsteken vooraan voorkomt dat Excel een naam als formule uitvoert.
  const q = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"` }
  const n = (v: number) => String(v).replace('.', ',')
  const notes = new Map(d.workouts.map(w => [w.id, w.note]))
  const rows = d.sets.map(s => {
    const ex = d.byId.get(s.exerciseId), time = ex?.load === 'duration'
    return [q(new Date(s.at).toLocaleString('nl-BE')), q(ex?.name ?? s.exerciseId), q(d.machines.find(m => m.id === s.machineId)?.name), n(s.weight), time ? '' : s.reps, time ? s.reps : '', s.rir === 4 ? '4+' : s.rir ?? '', s.warmup ? 'ja' : 'nee', s.pain ? 'ja' : 'nee', bodyKg(d.weights, s.at) === undefined ? '' : n(bodyKg(d.weights, s.at)!), q(notes.get(s.workoutId)), q(d.options.find(o => o.id === s.exerciseId)?.note)].join(';')
  })
  return '\ufeff' + ['datum;oefening;toestel;gewicht;reps;seconden;RIR;opwarmset;pijn;lichaamsgewicht;notitie training;notitie oefening', ...rows].join('\r\n')
}
export const wipe = () => db.transaction('rw', TABLES.map(t => db.table(t)), async () => { for (const t of TABLES) await db.table(t).clear() })
