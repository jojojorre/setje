import type { Data, Exercise, Routine, Weight, Workout } from './db'
import { sessionsOf } from './db'
import { bestIndex, isHardSet, type SetData } from './scores'

/** Het schema na het laatst gestarte; na het laatste begint de rij opnieuw. */
export function nextRoutine(routines: Routine[], workouts: Pick<Workout, 'startedAt' | 'routineId'>[]): Routine | undefined {
  const last = workouts.filter(w => routines.some(r => r.id === w.routineId)).sort((a, b) => b.startedAt - a.startedAt)[0]
  return routines[last ? (routines.findIndex(r => r.id === last.routineId) + 1) % routines.length : 0]
}

/** De eerste oefening zonder sets, te beginnen na de huidige. */
export function nextExercise(plan: string[], done: Set<string>, current: string): string | undefined {
  const i = plan.indexOf(current)
  return [...plan.slice(i + 1), ...plan.slice(0, Math.max(0, i))].find(id => id !== current && !done.has(id))
}

/** Oefeningen met dezelfde hoofdspier, de meest gelijkende eerst. */
export function alternatives(ex: Exercise, all: Exercise[], used: Set<string>, count = 6): Exercise[] {
  const score = (e: Exercise) => {
    const keys = new Set([...Object.keys(ex.muscles), ...Object.keys(e.muscles)])
    let diff = 0
    for (const k of keys) diff += Math.abs((ex.muscles[k] ?? 0) - (e.muscles[k] ?? 0))
    return -diff + (used.has(e.id) ? .6 : 0) + (e.start ? .5 : 0) + (e.load === ex.load ? .3 : 0)
  }
  return all.filter(e => e.id !== ex.id && Object.keys(ex.muscles).some(m => ex.muscles[m] === 1 && e.muscles[m] === 1))
    .map(e => ({ e, s: score(e) })).sort((a, b) => b.s - a.s).slice(0, count).map(x => x.e)
}

/** Maandag 0 uur; offset -1 is vorige week. */
export function weekStart(now: number, offset = 0): number {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7 + 7 * offset).getTime()
}

export function weekSummary(d: Pick<Data, 'sets' | 'byId' | 'prefs'>, from: number, to: number) {
  const sets = d.sets.filter(s => s.at >= from && s.at < to)
  const load: Record<string, number> = {}
  let hard = 0
  for (const s of sets) {
    const ex = d.byId.get(s.exerciseId)
    if (!ex || !isHardSet(ex.load, s)) continue
    hard++
    for (const [m, f] of Object.entries(ex.muscles)) load[m] = (load[m] ?? 0) + f
  }
  const records = new Set<Exercise>()
  for (const id of new Set(sets.map(s => s.machineId))) {
    const ex = d.byId.get(sets.find(s => s.machineId === id)!.exerciseId)
    if (!ex) continue
    let best: number | null = null
    for (const { at, sets: list } of sessionsOf(d.sets, id)) {
      const b = bestIndex(ex, list)
      if (b === null) continue
      if (best !== null && b > best && at >= from && at < to) records.add(ex)
      best = Math.max(best ?? 0, b)
    }
  }
  const behind = Object.entries(d.prefs.muscles).filter(([m, p]) => p.on && (load[m] ?? 0) < p.target)
    .map(([id, p]) => ({ id, load: load[id] ?? 0, target: p.target })).sort((a, b) => a.load / a.target - b.load / b.target)
  return { workouts: new Set(sets.map(s => s.workoutId)).size, hard, records: [...records], behind }
}

/** Oefeningen waarbij je je volle lichaamsgewicht heft. */
const FULL = ['pull-up-optrekken', 'chin-up', 'dip', 'assisted-pull-up', 'assisted-dip']
export const usesBody = (ex: Exercise) => FULL.includes(ex.id)
export const bodyKg = (weights: Weight[], at: number) => (weights.findLast(w => w.at <= at) ?? weights[0])?.kg
/** Geschat maximum met je lichaamsgewicht meegeteld, of null zonder meting. */
export function bodyIndex(ex: Exercise, sets: SetData[], kg: number | undefined): number | null {
  if (kg === undefined) return null
  return bestIndex({ ...ex, load: 'external' }, sets.map(s => ({ ...s, weight: ex.load === 'assisted' ? kg - s.weight : kg + s.weight })))
}
