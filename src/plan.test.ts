import { expect, test } from 'vitest'
import builtin from './data/exercises.json'
import { defaultPrefs, type Exercise, type WSet } from './db'
import { recordsOf } from './stats'
import uitleg from './data/uitleg.json'
import { alternatives, autoRest, effort, STRONG, bodyIndex, bodyKg, dayKey, hardWeeks, monthCells, monthKey, nextExercise, nextRoutine, nextStone, trainingDays, warmups, weekDays, weekStart, weekStreak, weekSummary } from './plan'
import { EXAMPLES } from './examples'

const all = builtin as unknown as Exercise[], byId = new Map(all.map(e => [e.id, e]))
const r = (id: string) => ({ id, name: id, plan: [], at: 0 })

test('volgend schema wisselt af en overleeft een gewist schema', () => {
  const list = [r('push'), r('pull'), r('benen')]
  expect(nextRoutine([], [])).toBeUndefined()
  expect(nextRoutine(list, [])!.id).toBe('push')
  expect(nextRoutine(list, [{ startedAt: 1, routineId: 'push' }, { startedAt: 2, routineId: 'pull' }, { startedAt: 3 }])!.id).toBe('benen')
  expect(nextRoutine(list, [{ startedAt: 3, routineId: 'benen' }])!.id).toBe('push')
  expect(nextRoutine(list, [{ startedAt: 1, routineId: 'push' }, { startedAt: 9, routineId: 'gewist' }])!.id).toBe('pull')
})
test('volgende oefening slaat gedane over en keert terug naar overgeslagen', () => {
  expect(nextExercise(['a', 'b', 'c'], new Set(['a', 'b']), 'a')).toBe('c')
  expect(nextExercise(['a', 'b', 'c'], new Set(['c']), 'c')).toBe('a')
  expect(nextExercise(['a', 'b'], new Set(['a', 'b']), 'b')).toBeUndefined()
  expect(nextExercise(['a', 'b'], new Set(), 'x')).toBe('a')
})
test('elk alternatief traint een zelfde hoofdspier', () => {
  for (const e of all) for (const a of alternatives(e, all, new Set())) {
    expect(a.id).not.toBe(e.id)
    expect(Object.keys(e.muscles).some(m => e.muscles[m] === 1 && a.muscles[m] === 1)).toBe(true)
  }
  expect(alternatives(byId.get('chest-press')!, all, new Set()).length).toBe(6)
})
test('voorbeeldschema’s bevatten enkel bestaande oefeningen', () => {
  const plans = EXAMPLES.flatMap(e => e.plans)
  for (const p of plans) for (const id of p.plan) expect(byId.has(id), id).toBe(true)
  expect(new Set(plans.map(p => p.id)).size).toBe(plans.length)
})
test('elke grote spier komt in een week twee keer aan bod', () => {
  for (const [name, week] of [['Full body', 1], ['Boven en onder', 1], ['Push, Pull en Benen', 2]] as const) for (const m of ['borst', 'lats', 'bovenrug', 'quadriceps', 'hamstrings', 'bilspieren', 'schouder-zij', 'biceps', 'triceps']) {
    const days = EXAMPLES.find(e => e.name === name)!.plans.filter(p => p.plan.some(id => m in byId.get(id)!.muscles)).length * week
    expect(days, `${name}: ${m}`).toBeGreaterThanOrEqual(2)
  }
})
test('doel per set volgt ervaring en veiligheid', () => {
  const ex = (id: string) => byId.get(id)!
  expect(effort(ex('chest-press'), 6, true)).toBe('mik op 1 tot 3')
  expect(effort(ex('chest-press'), 12, false)).toBe('mik op 1 of 2')
  expect(effort(ex('chest-press'), 12, true)).toBe('laatste set: 0 mag')
  for (const id of ['squat', 'bench-press-bankdrukken', 'leg-press', 'hack-squat', 'deadlift']) expect(effort(ex(id), 12, true), id).toBe('mik op 1 of 2')
  for (const id of STRONG) expect(byId.has(id), id).toBe(true)
})
test('week begint op maandag, ook rond zomeruur', () => {
  expect(new Date(weekStart(new Date(2026, 11, 27, 23).getTime()))).toEqual(new Date(2026, 11, 21))
  expect(new Date(weekStart(new Date(2026, 11, 21).getTime(), -1))).toEqual(new Date(2026, 11, 14))
  expect(new Date(weekStart(new Date(2026, 2, 30, 8).getTime(), -1))).toEqual(new Date(2026, 2, 23))
})
test('weekoverzicht telt records en spieren die achterblijven', () => {
  const s = (day: number, weight: number, o: Partial<WSet> = {}): WSet => ({ id: `${day}-${weight}`, workoutId: `w${day}`, exerciseId: 'squat', machineId: 'squat', at: new Date(2026, 11, day, 18).getTime(), weight, reps: 8, rir: 2, warmup: false, pain: false, ...o })
  const d = { sets: [s(15, 80), s(22, 85), s(22, 40, { warmup: true }), s(23, 85)], byId, prefs: defaultPrefs(2) }
  const w = weekSummary(d, new Date(2026, 11, 21).getTime(), new Date(2026, 11, 28).getTime())
  expect(w).toMatchObject({ workouts: 2, hard: 2 })
  expect(w.records.map(e => e.id)).toEqual(['squat'])
  expect(w.behind.some(b => b.id === 'quadriceps')).toBe(false)
  expect(w.behind[0].load).toBe(0)
  const before = weekSummary(d, new Date(2026, 11, 14).getTime(), new Date(2026, 11, 21).getTime())
  expect(before.records).toEqual([])
})
test('lichaamsgewicht telt mee bij optrekken en hulp gaat eraf', () => {
  const w = [{ id: '1', at: 10, kg: 80 }, { id: '2', at: 20, kg: 78 }], set = { weight: 10, reps: 5, rir: 1, warmup: false, pain: false }
  expect([bodyKg([], 5), bodyKg(w, 5), bodyKg(w, 15), bodyKg(w, 99)]).toEqual([undefined, 80, 80, 78])
  expect(bodyIndex(byId.get('pull-up-optrekken')!, [set], 80)).toBeCloseTo(108)
  expect(bodyIndex(byId.get('assisted-pull-up')!, [set], 80)).toBeCloseTo(84)
  expect(bodyIndex(byId.get('dip')!, [set], undefined)).toBeNull()
})

const at = (m: number, d: number, h = 18) => new Date(2026, m - 1, d, h).getTime()
const daysOf = (...t: number[]) => new Set(t.map(dayKey))
test('snelle datum is gelijk aan die van de browser', () => {
  for (let t = at(1, 1, 0); t < at(12, 31); t += 7 * 3_600_000 + 1) expect(dayKey(t)).toBe(new Date(t).toLocaleDateString('sv'))
})
test('dagen tellen één keer, ook met cardio', () => {
  const d = trainingDays({ sets: [{ at: at(12, 1) }, { at: at(12, 1, 19) }] as WSet[], cardio: [{ at: at(12, 1, 8) }, { at: at(12, 3) }] as never })
  expect([...d]).toEqual(['2026-12-01', '2026-12-03'])
})
test('weekreeks: de lopende week breekt niets, een gemiste week wel', () => {
  const now = at(12, 24), days = daysOf(at(12, 14), at(12, 16), at(12, 7), at(12, 9), at(11, 24))
  expect(weekStreak(days, 2, now)).toBe(2)
  expect(weekStreak(new Set([...days, ...daysOf(at(12, 21), at(12, 22))]), 2, now)).toBe(3)
  expect(weekStreak(new Set(), 1, now)).toBe(0)
  expect(hardWeeks(days, now)).toBe(2)
  expect(hardWeeks(days, now, at(12, 10))).toBe(1)
})
test('maandkalender begint op maandag', () => {
  const dec = monthCells(2026, 11)
  expect(dec.slice(0, 2)).toEqual([null, '2026-12-01'])
  expect(dec.at(-1)).toBe('2026-12-31')
  expect(monthCells(2028, 1).filter(Boolean).length).toBe(29)
  expect(monthKey(2026, -1)).toBe('2025-12')
  expect(weekDays(at(3, 29))).toEqual(['2026-03-23', '2026-03-24', '2026-03-25', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29'])
})
test('mijlpalen en opwarmsets', () => {
  expect([0, 1, 24, 25, 1000, 1500].map(nextStone)).toEqual([1, 5, 25, 50, 1500, 2000])
  expect(warmups(80, 'kg met stang', 2.5)).toEqual([{ weight: 20, reps: 10 }, { weight: 40, reps: 5 }, { weight: 60, reps: 3 }])
  expect(warmups(40, 'kg met stang', 2.5)).toEqual([{ weight: 20, reps: 10 }, { weight: 30, reps: 3 }])
  expect(warmups(30, 'kg met stang', 2.5)).toEqual([])
  expect(warmups(50, 'kg', 5)).toEqual([{ weight: 25, reps: 8 }, { weight: 35, reps: 4 }])
  for (const e of all) for (let w = 0; w < 200; w += 1.25) for (const s of warmups(w, e.unit, e.step)) expect(s.weight > 0 && s.weight < w).toBe(true)
})
test('elke oefening heeft precies één uitleg', () => {
  const ids = uitleg.flatMap(u => u.ids)
  expect([...ids].sort()).toEqual(all.map(e => e.id).sort())
})

test('rusttijd past bij de soort oefening', () => {
  for (const [id, s] of [['squat', 180], ['deadlift', 180], ['bench-press-bankdrukken', 180], ['leg-press', 120], ['lat-pulldown', 120], ['pull-up-optrekken', 120], ['assisted-pull-up', 120], ['hip-thrust', 120], ['dumbbell-curl', 90], ['leg-extension', 90], ['plank', 60]] as const)
    expect(autoRest(byId.get(id)!), id).toBe(s)
})

test('records per toestel', () => {
  const set = (at: number, exerciseId: string, weight: number, reps: number, warmup = false) => ({ id: `${at}`, at, exerciseId, machineId: exerciseId, workoutId: 'w', weight, reps, rir: 1, warmup, pain: false }) as WSet
  const sets = [set(1, 'squat', 80, 8), set(2, 'squat', 82.5, 5), set(3, 'squat', 200, 5, true), set(4, 'assisted-pull-up', 30, 8), set(5, 'assisted-pull-up', 20, 8)]
  expect(recordsOf({ sets, byId }).map(r => [r.id, r.set.at])).toEqual([['assisted-pull-up', 5], ['squat', 1]])
})
