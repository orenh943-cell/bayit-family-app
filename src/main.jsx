import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'

createRoot(document.getElementById('root')).render(<App />)

// Installed home-screen apps rarely reload on their own: check for a new version
// whenever the app comes back to the foreground (and every few minutes) and reload into it.
const current = [...document.scripts].map(s => s.src).find(s => /assets\/index-/.test(s))
async function checkForUpdate() {
  if (!current || location.protocol !== 'https:') return
  try {
    const html = await fetch('./?v=' + Date.now(), { cache: 'no-store' }).then(r => r.text())
    const m = html.match(/assets\/index-[\w-]+\.js/)
    if (m && !current.endsWith(m[0])) location.reload()
  } catch { /* offline */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate() })
setInterval(checkForUpdate, 5 * 60 * 1000)

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
