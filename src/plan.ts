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

/** Seconden rust die bij de oefening passen: hoe zwaarder en hoe meer spieren, hoe langer. */
export function autoRest(ex: Exercise): number {
  if (ex.load === 'duration') return 60
  const many = Object.keys(ex.muscles).length > 2
  if (many && ex.load === 'external' && (ex.min <= 6 || ex.unit === 'kg met stang')) return 180
  return many || (ex.min <= 8 && (ex.muscles.quadriceps === 1 || ex.muscles.bilspieren === 1)) ? 120 : 90
}

/** Toestellen waar je veilig tot het uiterste kunt gaan; zware beenoefeningen horen daar niet bij. */
const safeToFail = (ex: Exercise) => ['Machine', 'Kabel', 'Gewichtenstapel'].includes(ex.tool) && !(ex.muscles.quadriceps === 1 && 'bilspieren' in ex.muscles)
/** Hoeveel reps je het best overhoudt. target is het weekdoel van de hoofdspier. */
export function effort(ex: Exercise, target: number, lastSet: boolean): string {
  // shortcut: ervaring volgt uit het weekdoel (6 of 12 bij de start); bewaar ze apart als dat niet meer klopt.
  if (target <= 6) return 'mik op 1 tot 3'
  return lastSet && safeToFail(ex) ? 'laatste set: 0 mag' : 'mik op 1 of 2'
}

/** Oefeningen met veel rek op de spier, een stabiele houding en makkelijk op te bouwen gewicht. */
export const STRONG = new Set(['chest-press', 'cable-chest-fly', 'chest-supported-row', 'seated-cable-row', 'wide-grip-cable-row', 'lat-pulldown', 'close-grip-lat-pulldown', 'lat-pulldown-met-een-arm',
  'cable-lateral-raise', 'reverse-fly-machine-rear-deltoid', 'overhead-cable-extension', 'lying-tricep-extension', 'preacher-curl', 'bayesian-curl',
  'squat', 'hack-squat', 'pendulum-squat', 'smith-squat', 'bulgarian-split-squat', 'walking-lunge', 'hip-abduction', 'seated-leg-curl'])

/** Oefeningen met dezelfde hoofdspier, de meest gelijkende eerst. */
export function alternatives(ex: Exercise, all: Exercise[], used: Set<string>, count = 6): Exercise[] {
  const score = (e: Exercise) => {
    const keys = new Set([...Object.keys(ex.muscles), ...Object.keys(e.muscles)])
    let diff = 0
    for (const k of keys) diff += Math.abs((ex.muscles[k] ?? 0) - (e.muscles[k] ?? 0))
    return -diff + (used.has(e.id) ? .6 : 0) + (e.start ? .5 : 0) + (STRONG.has(e.id) ? .4 : 0) + (e.load === ex.load ? .3 : 0)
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
  const records = new Set<Exercise>(), perMachine = Map.groupBy(d.sets, s => s.machineId)
  for (const id of new Set(sets.map(s => s.machineId))) {
    const ex = d.byId.get(sets.find(s => s.machineId === id)!.exerciseId)
    if (!ex) continue
    let best: number | null = null
    for (const { at, sets: list } of sessionsOf(perMachine.get(id)!, id)) {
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

/** Zelfde als toLocaleDateString('sv'), maar veel sneller bij duizenden sets. */
export const dayKey = (t: number) => { const d = new Date(t), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
/** Elke dag met minstens één set of cardio telt één keer. */
export const trainingDays = (d: Pick<Data, 'sets' | 'cardio'>) => new Set([...d.sets, ...d.cardio].map(x => dayKey(x.at)))

/** De zeven dagen van een week, maandag eerst. */
export function weekDays(now: number, offset = 0): string[] {
  const d = new Date(weekStart(now, offset))
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 12).getTime()))
}
export const weekCount = (days: Set<string>, now: number, offset = 0) => weekDays(now, offset).filter(k => days.has(k)).length

/** Weken op rij waarin je je doel haalde. De lopende week telt mee zodra het doel gehaald is, en breekt de reeks nooit. */
export function weekStreak(days: Set<string>, goal: number, now: number): number {
  let n = weekCount(days, now) >= goal ? 1 : 0
  for (let o = -1; weekCount(days, now, o) >= goal; o--) n++
  return n
}
/** Volle weken na elkaar met minstens twee trainingsdagen, sinds de vorige lichtere week. */
export function hardWeeks(days: Set<string>, now: number, since = 0): number {
  let n = 0
  for (let o = -1; weekStart(now, o) >= since && weekCount(days, now, o) >= 2; o--) n++
  return n
}

/** Dagen van een maand met lege vakjes vooraan, zodat maandag links staat. */
export function monthCells(year: number, month: number): (string | null)[] {
  const pad = (new Date(year, month, 1).getDay() + 6) % 7
  return [...Array<null>(pad).fill(null), ...Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => dayKey(new Date(year, month, i + 1, 12).getTime()))]
}
export const monthKey = (year: number, month: number) => dayKey(new Date(year, month, 1, 12).getTime()).slice(0, 7)

const STONES = [1, 5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000]
export const nextStone = (n: number) => STONES.find(s => s > n) ?? (Math.floor(n / 500) + 1) * 500

/** Lichte sets die opbouwen naar het werkgewicht. */
export function warmups(target: number, unit: string, step: number): { weight: number; reps: number }[] {
  const bar = unit === 'kg met stang', s = step > 0 ? step : 2.5
  if (bar ? target < 40 : target < 4 * s) return []
  const at = (f: number) => Math.round(Math.floor((target * f) / s + 1e-9) * s * 100) / 100
  const list = bar ? [{ weight: 20, reps: 10 }, { weight: at(.5), reps: 5 }, { weight: at(.75), reps: 3 }] : [{ weight: at(.5), reps: 8 }, { weight: at(.75), reps: 4 }]
  return list.filter((x, i) => x.weight > (i ? list[i - 1].weight : 0) && x.weight < target)
}
