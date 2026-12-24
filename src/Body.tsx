import { useState, type ReactNode } from 'react'
import type { Data } from './db'
import { ago, fmt, muscleStats, setText, why, type Muscle } from './stats'

// Linkerhelft van elke figuur; de rechterhelft is gespiegeld rond x = 100. [vorm, x en y van het getal]
const FRONT: Record<string, [ReactNode, number, number]> = {
  nek: [<path d="M91 47H100V62L87 60Z" />, 94, 57],
  'schouder-zij': [<ellipse cx="53" cy="84" rx="8" ry="15" />, 53, 87],
  'schouder-voor': [<ellipse cx="68" cy="79" rx="8" ry="12" />, 68, 82],
  borst: [<path d="M99 70H82Q76 76 77 92Q80 106 99 102Z" />, 88, 90],
  biceps: [<ellipse cx="51" cy="120" rx="8.5" ry="19" />, 51, 123],
  onderarmen: [<ellipse cx="44" cy="164" rx="8" ry="23" />, 44, 167],
  buikspieren: [<path d="M99 107L81 109L84 160Q90 172 99 174Z" />, 91, 140],
  abductoren: [<ellipse cx="72" cy="188" rx="7" ry="15" />, 72, 191],
  adductoren: [<path d="M99 184L90 192L93 244L99 240Z" />, 95, 215],
  quadriceps: [<path d="M71 206Q80 190 87 198L90 262Q80 274 73 262Q66 232 71 206Z" />, 80, 240],
  scheenbeen: [<ellipse cx="82" cy="318" rx="8" ry="34" />, 82, 321],
}
const BACK: Record<string, [ReactNode, number, number]> = {
  trapezius: [<path d="M99 48L90 56L72 65L88 78L99 100Z" />, 91, 72],
  'schouder-achter': [<ellipse cx="59" cy="82" rx="10" ry="14" />, 59, 85],
  bovenrug: [<path d="M73 74L86 84L97 104L96 114L76 104Z" />, 84, 98],
  lats: [<path d="M75 109L96 119L97 128L88 146L80 138Z" />, 86, 128],
  onderrug: [<path d="M99 126L90 148L84 146V170L99 174Z" />, 92, 162],
  triceps: [<ellipse cx="50" cy="120" rx="8.5" ry="20" />, 50, 123],
  onderarmen: [<ellipse cx="43" cy="165" rx="8" ry="23" />, 43, 168],
  bilspieren: [<ellipse cx="85" cy="193" rx="14" ry="17" />, 85, 196],
  hamstrings: [<ellipse cx="82" cy="244" rx="12" ry="32" />, 82, 247],
  kuiten: [<ellipse cx="81" cy="314" rx="10" ry="32" />, 81, 317],
}
type Mode = 'training' | 'kracht'
const valueOf = (m: Muscle, mode: Mode) => !m.on ? null : mode === 'training' ? m.training : m.strength
/** Oranje = achter, blauw = goed: ook te onderscheiden als je rood en groen verwart. */
function colour(v: number | null, mode: Mode) {
  if (v === null) return 'var(--none)'
  const t = mode === 'training' ? v / 100 : Math.min(1, Math.max(0, (v - 90) / 30))
  return t < .34 ? 'var(--low)' : t < .67 ? 'var(--mid)' : t < 1 ? 'var(--good)' : 'var(--full)'
}

export function Body({ data }: { data: Data }) {
  const [mode, setMode] = useState<Mode>('training'), [pick, setPick] = useState<string | null>(null)
  const stats = muscleStats(data), byId = new Map(stats.map(m => [m.id, m]))
  const chosen = pick ? byId.get(pick) : undefined
  const figure = (parts: typeof FRONT, label: string) => <figure><svg viewBox="28 6 144 362" aria-hidden="true">
    <g className="skin"><circle cx="100" cy="28" r="17" /><path d="M88 44H112L116 60L140 66Q156 70 157 90L161 130L164 180L158 206H150L146 160L136 118L130 160L136 200L132 280L128 356H110L103 262L100 200L97 262L90 356H72L68 280L64 200L70 160L64 118L54 160L50 206H42L36 180L39 130L43 90Q44 70 60 66L84 60Z" /></g>
    {Object.entries(parts).map(([id, [shape, x, y]]) => { const v = valueOf(byId.get(id)!, mode)
      return <g key={id} className={pick === id ? 'muscle on' : 'muscle'} fill={colour(v, mode)} onClick={() => setPick(id)}>{shape}<g transform="matrix(-1 0 0 1 200 0)">{shape}</g>
        {v !== null && <text x={x} y={y}>{Math.round(v)}</text>}</g> })}
  </svg><figcaption>{label}</figcaption></figure>
  return <>
    <h1>Lichaam</h1>
    <div className="segment" role="group" aria-label="Soort score">{(['training', 'kracht'] as const).map(x => <button key={x} aria-pressed={mode === x} onClick={() => setMode(x)}>{x === 'training' ? 'Training' : 'Kracht'}</button>)}</div>
    <p className="muted">{mode === 'training' ? 'Hoeveel procent van je weekdoel je de laatste 7 dagen haalde.' : '100 is je startniveau, 110 betekent 10% sterker. Dit vergelijkt je met jezelf, niet je spieren met elkaar.'}</p>
    <div className="figures">{figure(FRONT, 'Voorkant')}{figure(BACK, 'Achterkant')}</div>
    <ul className="list">{stats.filter(m => m.on || m.id === pick).map(m => { const v = valueOf(m, mode)
      return <li key={m.id}><button aria-expanded={pick === m.id} onClick={() => setPick(pick === m.id ? null : m.id)}><i style={{ background: colour(v, mode) }} /><strong>{m.name}</strong>
        <span>{!m.on ? 'staat uit' : mode === 'kracht' ? v === null ? 'nog te weinig gegevens' : fmt(Math.round(v)) : `${fmt(m.load)} van ${m.target} sets`}</span></button>
        {chosen?.id === m.id && <Detail m={m} data={data} mode={mode} />}</li> })}</ul>
  </>
}

function Detail({ m, data, mode }: { m: Muscle; data: Data; mode: Mode }) {
  const groups = Map.groupBy(m.week, h => h.set.exerciseId)
  return <div className="detail">
    {!m.on ? <p>Deze spier telt niet mee. Je zet ze aan bij Instellingen.</p> : <p>{why(m)}.{m.load > 20 && ' Dat is meer dan 20 sets: neem voldoende rust.'}</p>}
    {mode === 'kracht' && m.strength === null && <p>Er zijn minstens drie trainingen met dezelfde gewichtsoefening nodig, waarvan één in de laatste zes weken.</p>}
    {[...groups].map(([id, hits]) => { const ex = data.byId.get(id)!
      return <p key={id}><strong>{ex.name}</strong>{hits[0].factor < 1 && ' (telt half)'}<br />{hits.map(h => setText(h.set, ex.load)).join(' / ')}</p> })}
    {!groups.size && m.days !== null && <p>Laatst getraind: {ago(m.days)}.</p>}
    <a href={`#/kies/${m.id}`}>Oefeningen voor {m.name.toLowerCase()}</a></div>
}
