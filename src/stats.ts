import { machineOf, MUSCLES, sessionsOf, type Data, type Exercise, type WSet } from './db'
import { attention, DAY, daysBetween, isHardSet, strengthIndex, strengthScore, trainingScore, weightedMean } from './scores'

export interface Muscle {
  id: string; name: string; on: boolean; target: number; load: number; days: number | null
  training: number; attention: number; strength: number | null; week: { set: WSet; factor: number }[]
}

export function muscleStats(d: Data, now = Date.now()): Muscle[] {
  const strength = new Map<string, { score: number; factor: number }[]>()
  for (const [id, list] of Map.groupBy(d.sets, s => s.machineId)) {
    const ex = d.byId.get(list[0].exerciseId)
    if (!ex) continue
    const score = strengthScore({ ...ex, step: machineOf(d, ex, id).step }, sessionsOf(list, id), now)
    if (score !== null) for (const [m, factor] of Object.entries(ex.muscles)) strength.set(m, [...(strength.get(m) ?? []), { score, factor }])
  }
  const hard = d.sets.flatMap(set => { const ex = d.byId.get(set.exerciseId); return ex && isHardSet(ex.load, set) ? [{ set, ex }] : [] })
  return Object.entries(MUSCLES).map(([id, name]) => {
    const { on, target } = d.prefs.muscles[id]
    const mine = hard.filter(h => id in h.ex.muscles).map(h => ({ set: h.set, factor: h.ex.muscles[id] }))
    const week = mine.filter(h => now - h.set.at < 7 * DAY)
    const load = week.reduce((t, h) => t + h.factor, 0)
    const days = mine.length ? daysBetween(mine[mine.length - 1].set.at, now) : null
    const training = trainingScore(load, target)
    return { id, name, on, target, load, days, training, attention: attention(training, days), strength: weightedMean(strength.get(id) ?? []), week }
  })
}
/** Spieren die je vandaag of gisteren trainde, laat je eerst herstellen. */
export const needsWork = (m: Muscle[]) =>
  m.filter(x => x.on && x.training < 100 && (x.days === null || x.days >= 2)).sort((a, b) => b.attention - a.attention)
/** De zwaarste set; bij gelijk gewicht die met de meeste reps. Bij hulpgewicht is minder beter. */
export function bestSet(ex: Exercise, list: WSet[]) {
  const work = list.filter(s => !s.warmup)
  return work.length ? work.reduce((a, b) => (ex.load === 'assisted' ? b.weight < a.weight : b.weight > a.weight) || (b.weight === a.weight && b.reps > a.reps) ? b : a) : null
}

/** Je sterkste set per toestel, met het nieuwste record eerst. */
export function recordsOf(d: Pick<Data, 'sets' | 'byId'>): { id: string; ex: Exercise; set: WSet }[] {
  return [...Map.groupBy(d.sets, s => s.machineId)].flatMap(([id, list]) => {
    const ex = d.byId.get(list[0].exerciseId)
    if (!ex) return []
    // Zelfde maat als de melding "Nieuw record"; zonder die maat telt de zwaarste set.
    const scored = list.flatMap(set => { const score = strengthIndex(ex, set); return score === null ? [] : [{ set, score }] })
    const set = scored.length ? scored.reduce((a, b) => b.score > a.score ? b : a).set : bestSet(ex, list)
    return set ? [{ id, ex, set }] : []
  }).sort((a, b) => b.set.at - a.set.at)
}
export const why = (m: Muscle) => `${fmt(m.load)} van ${m.target} sets deze week, ${ago(m.days)}`
export const ago = (d: number | null) => d === null ? 'nog niet getraind' : d === 0 ? 'vandaag getraind' : d === 1 ? 'gisteren getraind' : `${d} dagen geleden`
export const fmt = (n: number) => n.toLocaleString('nl-BE', { maximumFractionDigits: 2 })
export const minutes = (s: number) => s < 60 ? `${s} s` : `${fmt(s / 60)} min`
export const setText = (s: { weight: number; reps: number; rir: number | null }, load: string) =>
  load === 'duration' ? `${s.weight ? fmt(s.weight) + ' kg × ' : ''}${s.reps} s`
    : `${load === 'bodyweight' && !s.weight ? '' : fmt(s.weight) + ' kg × '}${s.reps}${load === 'bodyweight' && !s.weight ? ' reps' : ''}${s.rir === null ? '' : `, RIR ${s.rir === 4 ? '4+' : s.rir}`}`
