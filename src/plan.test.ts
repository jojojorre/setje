import { expect, test } from 'vitest'
import builtin from './data/exercises.json'
import { defaultPrefs, type Exercise, type WSet } from './db'
import { alternatives, bodyIndex, bodyKg, nextExercise, nextRoutine, weekStart, weekSummary } from './plan'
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
  for (const e of EXAMPLES) for (const id of e.plan) expect(byId.has(id), id).toBe(true)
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
