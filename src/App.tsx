import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Body } from './Body'
import { loadAll } from './db'
import { ExerciseHistory, History } from './History'
import { Log } from './Log'
import { Picker } from './Picker'
import { Progress } from './Progress'
import { Schemas } from './Routines'
import { Settings } from './Settings'
import { Summary } from './Summary'
import { Today, Welcome } from './Today'
import { Icon, Toast } from './ui'

const TABS = [['', 'Vandaag', 'home'], ['lichaam', 'Lichaam', 'body'], ['voortgang', 'Voortgang', 'month'], ['geschiedenis', 'Logboek', 'history']] as const
/** Een kapotte link opent gewoon Vandaag. */
const read = () => { try { return location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent) } catch { return [''] } }

export function App() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => { setRoute(read()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  // Open je de app een dag later opnieuw, dan kloppen datum, weekdoel en lopende training meteen.
  const [, wake] = useState(0)
  useEffect(() => {
    const on = () => { if (!document.hidden) wake(n => n + 1) }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  const data = useLiveQuery(loadAll)
  const { needRefresh: [fresh], updateServiceWorker } = useRegisterSW()
  if (!data) return <main className="screen"><p className="muted">Laden…</p></main>
  if (!data.prefs.onboarded) return <Welcome prefs={data.prefs} />

  const [page, a, b] = route
  const ex = a ? data.byId.get(a) : undefined, done = page === 'klaar' && data.workouts.find(w => w.id === a)
  return <>
    {fresh && <div className="banner"><span>Er is een nieuwe versie.</span><button onClick={() => updateServiceWorker(true)}>Bijwerken</button></div>}
    <main className="screen" key={page}>
      {page === 'kies' ? <Picker data={data} muscle={a ?? ''} />
        : page === 'log' && ex ? <Log key={ex.id} data={data} ex={ex} wanted={b} />
        : page === 'oefening' && ex ? <ExerciseHistory data={data} ex={ex} />
        : page === 'lichaam' ? <Body data={data} first={a} />
        : page === 'geschiedenis' ? <History data={data} />
        : page === 'voortgang' ? <Progress data={data} />
        : page === 'schemas' ? <Schemas data={data} />
        : done ? <Summary data={data} w={done} />
        : page === 'instellingen' ? <Settings data={data} />
        : <Today data={data} />}
    </main>
    <Toast />
    <footer>
      <RestTimer />
      {(page !== 'log' || !ex) && <div className="dock"><nav className="glass" aria-label="Schermen">{TABS.map(([p, name, icon]) => <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined}><Icon name={icon} />{name}</a>)}</nav>
        <a className="glass add" href="#/kies" aria-label="Oefening zoeken" aria-current={page === 'kies' ? 'page' : undefined}><Icon name="search" /></a></div>}
    </footer>
  </>
}

let audio: AudioContext | undefined
/** iOS laat geluid alleen toe tijdens een tik en pauzeert het in de achtergrond: roep dit dus meteen in de klik aan. */
export function primeAudio() { try { audio ??= new AudioContext(); audio.resume().catch(() => {}) } catch { /* zonder geluid verder */ } }
export function startRest(seconds: number) {
  localStorage.setItem('rest', String(Date.now() + seconds * 1000))
  dispatchEvent(new Event('rest'))
}
function beep() {
  navigator.vibrate?.([200, 100, 200])
  if (audio?.state !== 'running') return
  for (const t of [0, .25, .5]) {
    const o = audio.createOscillator(), g = audio.createGain()
    o.frequency.value = 880; g.gain.value = .25
    o.connect(g).connect(audio.destination)
    o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .15)
  }
}
function RestTimer() {
  const [end, setEnd] = useState(() => Number(localStorage.getItem('rest')))
  const [now, setNow] = useState(Date.now), [total, setTotal] = useState(() => Math.ceil((end - Date.now()) / 1000))
  const rang = useRef(0)
  useEffect(() => {
    const on = () => { const e = Number(localStorage.getItem('rest')); setEnd(e); setNow(Date.now()); setTotal(Math.ceil((e - Date.now()) / 1000)) }
    addEventListener('rest', on)
    return () => removeEventListener('rest', on)
  }, [])
  const visible = end > 0 && now < end + 60_000
  useEffect(() => {
    if (!visible) return
    // Bewaart het eindtijdstip, dus de tijd klopt ook nadat iOS de app pauzeerde.
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= end && rang.current !== end) { rang.current = end; if (t < end + 3000) beep() }
    }, 250)
    let lock: WakeLockSentinel | undefined, gone = false
    navigator.wakeLock?.request('screen').then(l => { if (gone) void l.release(); else lock = l }).catch(() => {})
    return () => { clearInterval(id); gone = true; void lock?.release() }
  }, [visible, end])
  if (!visible) return null
  const set = (v: number) => { localStorage.setItem('rest', String(v)); setEnd(v) }
  const change = (s: number) => { set(Math.max(Date.now(), end + s * 1000)); setTotal(Math.max(1, total + s)) }
  const left = Math.max(0, Math.ceil((end - now) / 1000))
  return <div className={left ? 'glass rest' : 'glass rest done'}><i style={{ transform: `scaleX(${Math.min(1, left / Math.max(1, total))})` }} />
    <strong role="timer">{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Klaar voor je volgende set'}</strong>
    {left > 0 && <><button onClick={() => change(-30)}>−30 s</button><button onClick={() => change(30)}>+30 s</button></>}
    <button onClick={() => set(0)}>{left ? 'Stop' : 'Sluiten'}</button>
  </div>
}
