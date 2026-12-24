import { useState } from 'react'
import type { Data } from './db'
import { ago, fmt, muscleStats, setText, why, type Muscle } from './stats'
import { db } from './db'
import { Chart } from './History'
import { Head, Icon, NumField, parse, Sheet, show, toast, toMiddle } from './ui'

// Linkerhelft van elke figuur; de rechterhelft is gespiegeld rond x = 100. [vorm, x en y van het getal]
const ARM = 'M48 130C52 134 54 136 54 141C52 154 46 168 41 178L36 177C37 164 40 144 48 130Z'
const SKIN = 'M100 40L93 42C93 50 92 54 86 57C76 61 62 62 56 72C51 81 51 92 48 104C45 118 41 128 38 146C36 158 33 170 32 180C29 188 28 198 33 200C39 201 41 192 42 184C46 170 52 156 55 142C58 130 61 120 65 106C67 118 71 130 71 142C71 154 66 166 65 182C63 204 67 226 71 248C72 262 69 276 71 294C73 314 78 334 79 350C78 358 72 364 72 368C78 372 90 371 92 366C92 356 91 346 92 334C94 312 96 292 95 274C95 254 98 226 99 204L100.500 200V40Z'
type Shape = [string, number, number]
const FRONT: Record<string, Shape> = {
  nek: ['M94 44H99V60L90 57C93 53 94 49 94 44Z', 95, 55],
  'schouder-voor': ['M78 63C70 63 63 67 62 76C62 84 64 90 66 93C70 88 74 78 80 70Z', 69, 80],
  'schouder-zij': ['M66 64C57 67 54 76 53 88C53 94 54 97 56 99C60 95 61 90 60 82C59 74 61 68 66 64Z', 57, 90],
  borst: ['M99 68C92 65 84 66 81 71C76 78 71 88 69 95C74 104 88 106 99 100Z', 86, 90],
  biceps: ['M56 101C61 98 64 94 65 97C66 106 62 120 57 130C53 132 50 130 50 126C51 116 53 108 56 101Z', 58, 117],
  onderarmen: [ARM, 46, 158],
  buikspieren: ['M99 104C92 107 86 107 83 106C81 120 82 140 84 156C88 168 94 176 99 179Z', 91, 138],
  abductoren: ['M73 156C69 164 66 176 66 188C70 190 74 186 76 180C76 170 75 162 73 156Z', 71, 178],
  adductoren: ['M99 190L88 180C90 196 94 216 97 230C98 218 99 204 99 190Z', 95, 203],
  quadriceps: ['M78 180C76 188 70 192 68 196C67 214 71 236 75 250C80 254 88 253 92 248C95 240 94 226 91 210C89 196 85 184 78 180Z', 81, 224],
  scheenbeen: ['M76 276C74 292 78 316 82 338H88C89 316 91 294 90 278C86 272 80 272 76 276Z', 83, 304],
}
const BACK: Record<string, Shape> = {
  trapezius: ['M99 44L94 46C93 54 88 58 78 62C84 68 90 78 94 90L99 110Z', 92, 70],
  'schouder-achter': ['M76 63C64 64 57 70 55 84C58 90 63 88 68 82C73 76 77 70 76 63Z', 65, 78],
  bovenrug: ['M79 68C75 76 70 82 67 88C72 96 84 102 95 106C92 90 86 76 79 68Z', 81, 93],
  lats: ['M67 93C66 106 71 124 75 140C82 138 92 130 97 122L96 111C84 107 73 101 67 93Z', 81, 121],
  onderrug: ['M99 122C94 134 85 141 76 144C74 150 73 154 73 158C82 160 92 164 99 170Z', 88, 155],
  triceps: ['M54 90C50 100 48 114 47 126C52 132 57 130 60 122C63 112 65 102 64 94C60 96 56 95 54 90Z', 56, 115],
  onderarmen: [ARM, 46, 158],
  bilspieren: ['M99 175C90 167 78 162 71 163C66 172 65 184 67 194C76 204 92 202 99 194Z', 82, 187],
  hamstrings: ['M68 201C76 208 90 208 98 202C97 220 95 240 93 252C87 258 78 257 73 252C69 236 67 218 68 201Z', 82, 232],
  kuiten: ['M73 262C79 259 88 259 94 263C96 282 94 302 90 318C84 322 80 320 77 316C72 300 70 280 73 262Z', 83, 292],
}
type Mode = 'training' | 'kracht'
const valueOf = (m: Muscle, mode: Mode) => !m.on ? null : mode === 'training' ? m.training : m.strength
/** Oranje = achter, blauw = goed: ook te onderscheiden als je rood en groen verwart. */
function colour(v: number | null, mode: Mode) {
  if (v === null) return 'var(--none)'
  const t = mode === 'training' ? v / 100 : Math.min(1, Math.max(0, (v - 90) / 30))
  return t < .34 ? 'var(--low)' : t < .67 ? 'var(--mid)' : t < 1 ? 'var(--good)' : 'var(--full)'
}

export function Body({ data, first }: { data: Data; first?: string }) {
  const [mode, setMode] = useState<Mode>('training'), [pick, setPick] = useState<string | null>(first ?? null)
  const stats = muscleStats(data), byId = new Map(stats.map(m => [m.id, m]))
  const chosen = pick ? byId.get(pick) : undefined
  const figure = (parts: typeof FRONT, label: string) => <figure><svg viewBox="26 4 148 370" aria-hidden="true">
    <g className="skin"><ellipse cx="100" cy="25" rx="13" ry="17" /><path d={SKIN} /><path d={SKIN} transform="matrix(-1 0 0 1 200 0)" /></g>
    {Object.entries(parts).map(([id, [d, x, y]]) => { const v = valueOf(byId.get(id)!, mode)
      return <g key={id} className={pick === id ? 'muscle on' : 'muscle'} fill={colour(v, mode)} onClick={() => setPick(id)}><path d={d} /><path d={d} transform="matrix(-1 0 0 1 200 0)" />
        {v !== null && <text x={x} y={y}>{Math.round(v)}</text>}</g> })}
  </svg><figcaption>{label}</figcaption></figure>
  return <>
    <Head title="Lichaam" />
    <div className="segment" role="group" aria-label="Soort score">{(['training', 'kracht'] as const).map(x => <button key={x} aria-pressed={mode === x} onClick={() => setMode(x)}>{x === 'training' ? 'Training' : 'Kracht'}</button>)}</div>
    <p className="muted">{mode === 'training' ? 'Hoeveel procent van je weekdoel je de laatste 7 dagen haalde.' : '100 is je startniveau, 110 betekent 10% sterker. Dit vergelijkt je met jezelf, niet je spieren met elkaar.'}</p>
    <div className="figures card">{figure(FRONT, 'Voorkant')}{figure(BACK, 'Achterkant')}</div>
    <ul className="list">{stats.filter(m => m.on || m.id === pick).map(m => { const v = valueOf(m, mode)
      return <li key={m.id} ref={m.id === first ? toMiddle : undefined}><button aria-expanded={pick === m.id} onClick={() => setPick(pick === m.id ? null : m.id)}><i style={{ background: colour(v, mode) }} /><strong>{m.name}</strong>
        <span>{!m.on ? 'staat uit' : mode === 'kracht' ? v === null ? 'nog te weinig gegevens' : fmt(Math.round(v)) : `${fmt(m.load)} van ${m.target} sets`}</span><Icon name="next" /></button>
        {chosen?.id === m.id && <Detail m={m} data={data} mode={mode} />}</li> })}</ul>
    <BodyWeight data={data} />
  </>
}

function BodyWeight({ data }: { data: Data }) {
  const list = data.weights, last = list[list.length - 1], [open, setOpen] = useState(false)
  return <section><div className="title"><h2>Lichaamsgewicht</h2><button className="quiet" onClick={() => setOpen(true)}>Gewicht invullen</button></div>
    {!last ? <p className="muted">Weeg je af en toe. Bij optrekken en dips telt de app je gewicht dan mee in je kracht.</p>
      : list.length < 2 ? <p className="card">{fmt(last.kg)} kg, {new Date(last.at).toLocaleDateString('nl-BE')}. Na een tweede meting zie je een grafiek.</p>
      : <Chart points={list.map(w => ({ at: w.at, v: w.kg }))} what="metingen" digits={1} />}
    {last && <button className="danger" onClick={async () => { await db.weights.delete(last.id); toast('Meting gewist', () => db.weights.put(last)) }}>Laatste meting wissen</button>}
    {open && <WeightSheet kg={last?.kg ?? null} onClose={() => setOpen(false)} />}</section>
}
function WeightSheet({ kg, onClose }: { kg: number | null; onClose: () => void }) {
  const [value, setValue] = useState(show(kg)), [error, setError] = useState('')
  const save = async () => {
    const n = parse(value)
    if (!(n >= 25 && n <= 400)) return setError('Vul een gewicht in tussen 25 en 400 kg.')
    await db.weights.put({ id: new Date().toLocaleDateString('sv'), at: Date.now(), kg: n })
    toast('Gewicht bewaard')
    onClose()
  }
  return <Sheet title="Lichaamsgewicht" onClose={onClose}><NumField label="Gewicht vandaag (kg)" value={value} onChange={setValue} step={0.1} />
    {error && <p className="error" role="alert">{error}</p>}<button className="primary" onClick={save}>Opslaan</button></Sheet>
}

function Detail({ m, data, mode }: { m: Muscle; data: Data; mode: Mode }) {
  const groups = Map.groupBy(m.week, h => h.set.exerciseId)
  return <div className="detail">
    {!m.on ? <p>Deze spier telt niet mee. Je zet ze aan bij Instellingen.</p> : <p>{why(m)}.{m.load > 20 && ' Dat is meer dan 20 sets: neem voldoende rust.'}</p>}
    {m.on && mode === 'training' && <div className="calc"><p><b>{m.load >= m.target ? 'Weekdoel gehaald: de score stopt bij 100.' : `${fmt(m.load)} ÷ ${m.target} × 100 = ${Math.round(m.training)}`}</b></p>
      <p className="muted">Een set telt als 1 voor de hoofdspier en als een half voor een hulpspier. Opwarmsets tellen niet, en sets waarbij je nog 4 of meer reps kon ook niet.</p></div>}
    {mode === 'kracht' && m.strength === null && <p>Er zijn minstens drie trainingen met dezelfde gewichtsoefening nodig, waarvan één in de laatste zes weken.</p>}
    {[...groups].map(([id, hits]) => { const ex = data.byId.get(id)!
      return <p key={id}><strong>{ex.name}</strong>{hits[0].factor < 1 && ' (telt half)'}<br />{hits.map(h => setText(h.set, ex.load)).join(' / ')}</p> })}
    {!groups.size && m.days !== null && <p>Laatst getraind: {ago(m.days)}.</p>}
    <a href={`#/kies/${m.id}`}>Oefeningen voor {m.name.toLowerCase()}</a></div>
}
