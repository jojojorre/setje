import { useEffect, useRef, useState } from 'react'
import { db, exportCsv, exportJson, importJson, MUSCLES, wipe, type Data, type Prefs } from './db'
import { minutes } from './stats'
import { Head, toast } from './ui'

/** Geeft false als je het deelvenster annuleert. */
async function deliver(name: string, type: string, text: string) {
  const file = new File([text], name, { type })
  if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return true
}

declare const __VERSION__: string
/** Opent een bericht dat je zelf naar iemand stuurt; er staan geen trainingen in. */
async function report() {
  const text = `Probleem met Setje\n\nWat deed je, en wat ging er mis?\n\n\nVersie: ${__VERSION__}\nToestel: ${navigator.userAgent}\nScherm: ${innerWidth} x ${innerHeight}${matchMedia('(display-mode: standalone)').matches ? ', via beginscherm' : ', in de browser'}`
  try {
    if (navigator.share) await navigator.share({ text })
    else { await navigator.clipboard.writeText(text); toast('Gekopieerd. Plak het in een bericht.') }
  } catch (e) { if ((e as Error).name !== 'AbortError') toast('Delen lukte niet. Stuur een screenshot.') }
}

export function Settings({ data }: { data: Data }) {
  const { prefs } = data
  const file = useRef<HTMLInputElement>(null)
  const [kept, setKept] = useState<boolean | null>(null)
  useEffect(() => { void navigator.storage?.persisted?.().then(setKept) }, [])
  // Wijzigt alleen wat je aantikt, zodat twee snelle tikken elkaar niet overschrijven.
  const save = (p: Partial<Prefs>) => db.prefs.update('prefs', p)
  const stamp = () => new Date().toLocaleDateString('sv')
  const backup = async () => { if (await deliver(`setje-${stamp()}.json`, 'application/json', await exportJson())) { await save({ lastBackup: Date.now() }); toast('Back-up gemaakt') } }
  const restore = async (f?: File) => {
    if (!f) return
    try { toast(`Back-up teruggezet: ${await importJson(await f.text())} sets`) } catch (e) { toast((e as Error).message) }
    if (file.current) file.current.value = ''
  }
  const clear = async () => { if (confirm('Alle trainingen op dit toestel wissen? Dit kan niet ongedaan worden gemaakt. Maak eerst een back-up.')) { await wipe(); localStorage.removeItem('rest'); location.hash = '#/' } }
  return <><Head title="Instellingen" back />
    <section className="card"><h2>Back-up</h2>
      <p>{prefs.lastBackup ? `Laatste back-up: ${new Date(prefs.lastBackup).toLocaleDateString('nl-BE')}.` : 'Je hebt nog geen back-up.'} Bewaar het bestand buiten je telefoon, bijvoorbeeld in iCloud of Google Drive.</p>
      <button className="primary" onClick={backup}>Back-up maken</button>
      <button onClick={() => file.current!.click()}>Back-up terugzetten</button>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => restore(e.target.files?.[0])} />
      <button onClick={async () => deliver(`setje-${stamp()}.csv`, 'text/csv', await exportCsv())}>Exporteren naar Excel (CSV)</button>
      {kept === false && <p className="muted">Je browser belooft nog geen blijvende opslag. Zet de app op je beginscherm en maak af en toe een back-up.</p>}
    </section>
    <section className="card"><h2>Rusttijd na een set</h2><div className="segment" role="group" aria-label="Rusttijd">{[0, 60, 90, 120, 180].map(r => <button key={r} aria-pressed={prefs.rest === r} onClick={() => save({ rest: r })}>{r ? minutes(r) : 'Auto'}</button>)}</div>
      <p>{prefs.rest ? 'Deze tijd geldt voor elke oefening.' : 'Zware oefeningen zoals squat krijgen 3 minuten, andere oefeningen met veel spieren 2 minuten, kleine zoals een biceps curl 1,5 minuut en oefeningen op tijd 1 minuut.'} Bij Instellen in een oefening kies je een eigen tijd.</p>
      <p className="muted">Het signaal klinkt alleen als de app open staat en je iPhone niet op stil staat. De app houdt je scherm aan tijdens de rust.</p></section>
    <section><h2>Weekdoel per spiergroep</h2><p className="muted">Zet een spier uit als je ze niet wilt trainen, bijvoorbeeld bij een blessure.</p>
      <ul className="list goals">{Object.entries(MUSCLES).map(([id, name]) => { const m = prefs.muscles[id], set = (x: Partial<typeof m>) => db.prefs.update('prefs', p => { Object.assign(p.muscles[id], x) })
        return <li key={id}><label className="toggle switch"><input type="checkbox" checked={m.on} onChange={e => set({ on: e.target.checked })} />{name}</label>
          <select aria-label={`Sets per week voor ${name}`} disabled={!m.on} value={m.target} onChange={e => set({ target: Number(e.target.value) })}>{[2, 4, 6, 8, 10, 12, 14, 16, 18, 20].map(n => <option key={n} value={n}>{n} sets</option>)}</select></li> })}</ul></section>
    <section className="card"><h2>Probleem melden</h2><p>Dit opent een bericht met je versie en type telefoon. Je kiest zelf naar wie je het stuurt. Je trainingen zitten er niet in.</p>
      <button onClick={report}>Probleem melden</button><p className="muted">Versie {__VERSION__}</p></section>
    <section className="card"><label className="toggle switch"><input type="checkbox" checked={!!prefs.photo} onChange={e => save({ photo: e.target.checked })} />Toestel herkennen met een foto</label>
      <p className="muted">Werkt alleen met het Claude-account van de maker van Setje.</p></section>
    <section className="card"><h2>Gegevens</h2><p>Je trainingen staan alleen op dit toestel en worden nergens naartoe gestuurd. De voorstellen zijn geen medisch advies.</p>
      <button className="danger" onClick={clear}>Alles wissen</button></section></>
}
