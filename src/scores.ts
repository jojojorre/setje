export type Load = 'external' | 'assisted' | 'bodyweight' | 'duration'
export interface Rules { load: Load; min: number; max: number; step: number }
/** reps bevat seconden bij oefeningen op tijd; rir 4 betekent "4 of meer". */
export interface SetData { weight: number; reps: number; rir: number | null; warmup: boolean; pain: boolean }
export interface Session { at: number; sets: SetData[] }
export interface Advice {
  kind: 'start' | 'pain' | 'break' | 'up' | 'variant' | 'down' | 'reps'
  weight: number | null
  reps: number[]
  reason: string
}

// Startwaarden, geen wetenschappelijke constanten: stel ze bij na eigen gebruik.
export const CONFIG = { staleDays: 42, breakDays: 21, breakFactor: 0.9, extraReps: 3, maxSets: 20 }
export const DAY = 86_400_000

const round = (n: number) => Math.round(n * 100) / 100
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const e1rm = (s: SetData) => s.weight * (1 + (s.reps + (s.rir ?? 0)) / 30)

/** Telt deze set mee voor de trainingsscore? */
export const isHardSet = (load: Load, s: SetData) =>
  !s.warmup && s.reps > 0 && (load === 'duration' || (s.rir !== null && s.rir <= 3))

/** Vergelijkbaar getal per oefening en toestel, of null als de set niet meetelt. */
export function strengthIndex(rules: Rules, s: SetData): number | null {
  if (rules.load !== 'external' || !isHardSet(rules.load, s) || s.weight <= 0) return null
  return s.reps + s.rir! > rules.max + 2 * CONFIG.extraReps ? null : e1rm(s)
}

export function bestIndex(rules: Rules, sets: SetData[]): number | null {
  const v = sets.map(s => strengthIndex(rules, s)).filter(x => x !== null)
  return v.length ? Math.max(...v) : null
}

/** 100 = startniveau. Mediaan van de eerste drie tegenover de laatste drie trainingen. */
export function strengthScore(rules: Rules, sessions: Session[], now: number): number | null {
  const v = sessions.flatMap(s => { const b = bestIndex(rules, s.sets); return b === null ? [] : [{ at: s.at, b }] })
  if (v.length < 3 || now - v[v.length - 1].at > CONFIG.staleDays * DAY) return null
  return (100 * median(v.slice(-3).map(x => x.b))) / median(v.slice(0, 3).map(x => x.b))
}

export function weightedMean(items: { score: number; factor: number }[]): number | null {
  const w = items.reduce((t, i) => t + i.factor, 0)
  return w ? items.reduce((t, i) => t + i.score * i.factor, 0) / w : null
}

export const trainingScore = (sets: number, target: number) => Math.min(100, (100 * sets) / target)

export const attention = (training: number, days: number | null) =>
  70 * (1 - training / 100) + 30 * Math.min(1, (days ?? 7) / 7)

/** Kalenderdagen, dus gisterenavond is 1 dag geleden. */
export function daysBetween(from: number, to: number) {
  const d = (t: number) => { const x = new Date(t); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) }
  return Math.round((d(to) - d(from)) / DAY)
}

export function plates(total: number, bar = 20): { side: number[]; rest: number } {
  let left = round((total - bar) / 2)
  const side: number[] = []
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (left >= p) { side.push(p); left = round(left - p) }
  return { side, rest: round(left * 2) }
}

/** Voorstel voor de volgende training. sessions: vorige trainingen, oudste eerst. */
export function advise(rules: Rules, sessions: Session[], now: number): Advice {
  const { load, min, max, step } = rules
  const last = sessions[sessions.length - 1]
  if (last?.sets.some(s => s.pain))
    return { kind: 'pain', weight: null, reps: [], reason: 'Je duidde vorige keer pijn aan. Sla deze oefening over of kies een andere. Blijft de pijn, vraag dan raad aan een arts of kinesist.' }

  const working = sessions.flatMap(({ at, sets }) => {
    const work = sets.filter(s => !s.warmup && s.reps > 0)
    if (!work.length) return []
    const w = (load === 'assisted' ? Math.min : Math.max)(...work.map(s => s.weight))
    return [{ at, w, sets: work.filter(s => s.weight === w) }]
  })
  const cur = working[working.length - 1]
  if (!cur) return {
    kind: 'start', weight: null, reps: [],
    reason: load === 'duration' ? `Eerste keer: mik op ${min} tot ${max} seconden.`
      : `Eerste keer: kies een gewicht waarmee je ${min} tot ${max} reps haalt en er nog 2 overhoudt.`,
  }

  const w = cur.w
  const lighter = (n: number) => load === 'assisted' ? round(w + n * step)
    : load === 'bodyweight' ? Math.max(0, round(w - n * step))
    : w - n * step > 0 ? round(w - n * step) : w
  const fill = (r: number) => cur.sets.map(() => r)
  const out = (kind: Advice['kind'], weight: number, reps: number[], reason: string): Advice => ({ kind, weight, reps, reason })

  const away = daysBetween(cur.at, now)
  if (away > CONFIG.breakDays) {
    const n = load === 'external' && step ? Math.ceil((w * (1 - CONFIG.breakFactor)) / step) : 1
    return out('break', lighter(n), fill(min), `${away} dagen geleden: begin iets lichter en bouw weer op.`)
  }

  const low = Math.min(...cur.sets.map(s => s.reps))
  if (load === 'duration') {
    if (low >= max) return out('variant', w, fill(max), `Alle sets haalden ${max} seconden. Kies een zwaardere variant.`)
    return out('reps', w, cur.sets.map(s => Math.max(s.reps, Math.min(max, s.reps + 5))), 'Zelfde oefening, 5 seconden langer.')
  }

  // De laatste set mag tot het uiterste gaan, als de set ervoor nog iets overhield.
  const spare = (s: SetData, i: number) => s.rir !== null && (s.rir >= 1 || (i > 0 && i === cur.sets.length - 1 && (cur.sets[i - 1].rir ?? 0) >= 1))
  let tooBig = false
  if (low >= max && cur.sets.every(spare)) {
    if (load === 'bodyweight' && w === 0)
      return out('variant', 0, fill(max), `Alle sets haalden ${max} reps. Voeg gewicht toe of kies een zwaardere variant.`)
    if (load === 'assisted') return w === 0
      ? out('variant', 0, fill(min), 'Je hebt geen hulp meer nodig. Kies de gewone versie van deze oefening.')
      : out('up', Math.max(0, round(w - step)), fill(min), `Alle sets haalden ${max} reps: minder hulp.`)
    const next = round(w + step)
    // Reps die je op het nieuwe gewicht kunt verwachten met nog 1 rep over.
    const expected = load === 'external'
      ? Math.floor(30 * (Math.min(...cur.sets.map(e1rm)) / next - 1) + 1e-9) - 1 : min
    if (expected >= min) return out('up', next, fill(min), `Alle sets haalden ${max} reps: zwaarder.`)
    if (low >= max + CONFIG.extraReps)
      return out('up', next, fill(Math.max(1, expected)), 'De gewichtsstap is groot: begin met minder reps dan normaal.')
    tooBig = true
  }

  const prev = working[working.length - 2]
  if (prev && prev.w === w && cur.sets[0].reps < min && prev.sets[0].reps < min
      && cur.sets[0].reps <= prev.sets[0].reps && lighter(1) !== w)
    return out('down', lighter(1), fill(min), `Twee keer onder ${min} reps zonder vooruitgang: iets lichter.`)

  const cap = tooBig ? max + CONFIG.extraReps : max
  const reps = cur.sets.map((s, i) => spare(s, i) ? Math.max(s.reps, Math.min(cap, s.reps + 1)) : s.reps)
  let reason = tooBig ? 'De volgende gewichtsstap is nog te groot: doe eerst een rep meer.'
    : reps.some((r, i) => r > cur.sets[i].reps) ? 'Zelfde gewicht, één rep meer.'
    : 'Herhaal dit tot je zeker nog 1 rep overhoudt.'
  const four = working.slice(-4)
  if (load === 'external' && four.length === 4 && four.every(s => s.w === w)) {
    const [a, ...rest] = four.map(s => bestIndex(rules, s.sets))
    if (a !== null && rest.every(b => b === null || b <= a))
      reason += ' Je staat al drie trainingen stil: let op slaap, rust en techniek.'
  }
  return out('reps', w, reps, reason)
}
