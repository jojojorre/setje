import { expect, test } from 'vitest'
import { advise, attention, bestIndex, DAY, daysBetween, isHardSet, plates, strengthIndex, strengthScore, trainingScore, weightedMean, type Rules, type Session, type SetData } from './scores'
import exercises from './data/exercises.json'

const ex: Rules = { load: 'external', min: 8, max: 12, step: 2.5 }
const set = (weight: number, reps: number, rir: number | null = 2, o: Partial<SetData> = {}): SetData => ({ weight, reps, rir, warmup: false, pain: false, ...o })
const now = new Date(2026, 11, 24, 18).getTime()
/** Trainingen om de 3 dagen, de laatste 3 dagen geleden. */
const log = (...s: SetData[][]): Session[] => s.map((sets, i) => ({ at: now - (s.length - i) * 3 * DAY, sets }))

test('voorbeelden uit het plan', () => {
  expect(strengthIndex(ex, set(60, 10, 2))).toBeCloseTo(84)
  expect(trainingScore(9, 12)).toBe(75)
  expect(Math.round(attention(75, 3))).toBe(30)
  expect(attention(0, 9)).toBe(100)
  expect(trainingScore(30, 12)).toBe(100)
  expect(trainingScore(0, 12)).toBe(0)
})
test('wat telt als werkset', () => {
  expect(isHardSet('external', set(60, 10, 3))).toBe(true)
  expect(isHardSet('external', set(60, 10, 4))).toBe(false)
  expect(isHardSet('external', set(60, 10, 2, { warmup: true }))).toBe(false)
  expect(isHardSet('external', set(60, 0, 0))).toBe(false)
  expect(isHardSet('duration', set(0, 40, null))).toBe(true)
  expect(bestIndex(ex, [])).toBeNull()
})
test('de set die een verhoging verdient telt altijd mee voor kracht', () => {
  for (const e of exercises.filter(e => e.load === 'external'))
    for (const extra of [0, 3]) expect(strengthIndex(e as Rules, set(20, e.max + extra, 3)), e.id).not.toBeNull()
})
test('krachtscore', () => {
  const a = [set(60, 8)], b = [set(60, 9)], c = [set(60, 10)]
  expect(strengthScore(ex, log(a, b), now)).toBeNull()
  expect(strengthScore(ex, log(a, b, c), now)).toBe(100)
  expect(strengthScore(ex, log(a, a, a, c, c), now)).toBeCloseTo(105)
  expect(strengthScore(ex, log(a, b, c), now + 60 * DAY)).toBeNull()
  expect(strengthScore({ ...ex, load: 'assisted' }, log(a, b, c), now)).toBeNull()
  expect(weightedMean([{ score: 110, factor: 1 }, { score: 98, factor: .5 }])).toBeCloseTo(106)
  expect(weightedMean([])).toBeNull()
})
test('gewoon één rep meer, per set', () => {
  expect(advise(ex, log([set(60, 10), set(60, 9, 1)]), now)).toMatchObject({ kind: 'reps', weight: 60, reps: [11, 10] })
})
test('nooit boven het bereik en geen extra rep bij RIR 0', () => {
  expect(advise(ex, log([set(60, 12, 0)]), now)).toMatchObject({ kind: 'reps', reps: [12] })
  expect(advise(ex, log([set(60, 10, 0)]), now)).toMatchObject({ reps: [10] })
})
test('zwaarder na alle sets op 12 met RIR 1', () => {
  expect(advise(ex, log([set(60, 12, 1), set(60, 12, 1)]), now)).toMatchObject({ kind: 'up', weight: 62.5, reps: [8, 8] })
  expect(advise(ex, log([set(60, 12, 1), set(60, 11, 1)]), now).kind).toBe('reps')
})
test('een laatste set tot het uiterste blokkeert de vooruitgang niet', () => {
  expect(advise(ex, log([set(60, 12, 1), set(60, 12, 0)]), now)).toMatchObject({ kind: 'up', weight: 62.5 })
  expect(advise(ex, log([set(60, 10, 2), set(60, 9, 0)]), now)).toMatchObject({ kind: 'reps', reps: [11, 10] })
  expect(advise(ex, log([set(60, 12, 0), set(60, 12, 0)]), now)).toMatchObject({ kind: 'reps', reps: [12, 12] })
})
test('te grote stap: eerst meer reps, daarna toch omhoog', () => {
  const r: Rules = { load: 'external', min: 10, max: 15, step: 2 }
  expect(advise(r, log([set(8, 15, 1)]), now)).toMatchObject({ kind: 'reps', weight: 8, reps: [16] })
  const up = advise(r, log([set(8, 18, 1)]), now)
  expect(up).toMatchObject({ kind: 'up', weight: 10 })
  expect(up.reps[0]).toBeLessThan(10)
  expect(advise(r, log([set(10, 7, 1)], [set(10, 8, 1)]), now).kind).toBe('reps')
})
test('lichter na twee keer onder het minimum zonder vooruitgang', () => {
  expect(advise(ex, log([set(60, 7, 0)], [set(60, 7, 0)]), now)).toMatchObject({ kind: 'down', weight: 57.5 })
  expect(advise(ex, log([set(2.5, 7, 0)], [set(2.5, 7, 0)]), now)).toMatchObject({ kind: 'reps', weight: 2.5 })
})
test('ondersteuning werkt omgekeerd', () => {
  const r: Rules = { load: 'assisted', min: 6, max: 12, step: 5 }
  expect(advise(r, log([set(20, 12, 1)]), now)).toMatchObject({ kind: 'up', weight: 15 })
  expect(advise(r, log([set(20, 5, 0)], [set(20, 5, 0)]), now)).toMatchObject({ kind: 'down', weight: 25 })
  expect(advise(r, log([set(0, 12, 1)]), now).kind).toBe('variant')
})
test('lichaamsgewicht en tijd', () => {
  const b: Rules = { load: 'bodyweight', min: 6, max: 12, step: 2.5 }
  expect(advise(b, log([set(0, 12, 2)]), now).kind).toBe('variant')
  expect(advise(b, log([set(5, 12, 2)]), now)).toMatchObject({ kind: 'up', weight: 7.5 })
  const t: Rules = { load: 'duration', min: 30, max: 60, step: 0 }
  expect(advise(t, log([set(0, 58, null)]), now)).toMatchObject({ kind: 'reps', reps: [60] })
  expect(advise(t, log([set(0, 60, null)]), now).kind).toBe('variant')
})
test('pijn, ook in een opwarmset, stopt het voorstel', () => {
  expect(advise(ex, log([set(60, 10)], [set(20, 5, null, { warmup: true, pain: true })]), now)).toMatchObject({ kind: 'pain', weight: null })
})
test('lange pauze, eerste keer en stilstand', () => {
  expect(advise(ex, log([set(60, 12, 1)]), now + 30 * DAY)).toMatchObject({ kind: 'break', weight: 52.5 })
  expect(advise(ex, [], now)).toMatchObject({ kind: 'start', weight: null })
  expect(advise(ex, log([set(20, 5, null, { warmup: true })]), now).kind).toBe('start')
  const s = [set(60, 10, 1)]
  expect(advise(ex, log(s, s, s, s), now).reason).toContain('stil')
  expect(advise(ex, log(s, s, s), now).reason).not.toContain('stil')
})
test('een advies is nooit onzinnig', () => {
  for (const e of exercises) for (const w of [0, 2, 40]) for (let reps = 1; reps < 40; reps++) for (const rir of [0, 1, 4]) {
    const a = advise(e as Rules, log([set(w, reps, rir)], [set(w, reps, rir)]), now)
    expect(a.weight! >= 0 && a.reps.every(r => r >= 1 && Number.isInteger(r)), `${e.id} ${w}x${reps} rir ${rir}`).toBe(true)
  }
})
test('dagen over middernacht en zomeruur, en schijven', () => {
  expect(daysBetween(new Date(2026, 11, 23, 23).getTime(), new Date(2026, 11, 24, 7).getTime())).toBe(1)
  expect(daysBetween(new Date(2026, 2, 28, 12).getTime(), new Date(2026, 2, 30, 12).getTime())).toBe(2)
  expect(plates(102.5)).toEqual({ side: [25, 15, 1.25], rest: 0 })
  expect(plates(61)).toEqual({ side: [20], rest: 1 })
  expect(plates(15).side).toEqual([])
})
