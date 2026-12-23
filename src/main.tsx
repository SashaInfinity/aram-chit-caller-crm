import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { start } from './store.ts'
import './styles/app.css'

// Apply the saved theme before the first paint, so dark mode never flashes light.
const root = document.documentElement
root.dataset.theme = localStorage.getItem('aram-theme') ?? 'kanchi'
root.dataset.mode = localStorage.getItem('aram-mode') ?? 'light'

void start()
createRoot(document.getElementById('root')!).render(<App />)
