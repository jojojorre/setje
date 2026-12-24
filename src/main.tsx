import Dexie from 'dexie'
import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'
import { toast } from './ui'

// iPhones met iOS 16.4 tot 17.3 kennen Map.groupBy nog niet.
Map.groupBy ??= (items, key) => { const m = new Map(); let i = 0; for (const x of items) { const k = key(x, i++); m.get(k)?.push(x) ?? m.set(k, [x]) } return m }
// Vangt elke mislukte schrijfactie op die een scherm zelf niet meldt.
addEventListener('unhandledrejection', e => { if (e.reason instanceof Dexie.DexieError || e.reason?.name === 'QuotaExceededError') toast('Bewaren lukte niet. Controleer of je telefoon nog opslagruimte heeft.') })

class Guard extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    return this.state.error ? <main className="screen"><h1>Er ging iets mis</h1>
      <p>Je trainingen staan nog op dit toestel. Herlaad de app. Gebruik je een privévenster? Open de app dan in een gewoon venster.</p>
      <p className="muted">{this.state.error.message}</p>
      <button className="primary" onClick={() => { location.hash = ''; location.reload() }}>Herladen</button></main> : this.props.children
  }
}
createRoot(document.getElementById('root')!).render(<StrictMode><Guard><App /></Guard></StrictMode>)
