import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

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
