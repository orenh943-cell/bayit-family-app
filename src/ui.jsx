import { createContext, useContext, useEffect, useState } from 'react'
import { ils, num } from './logic.js'

export const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="סגירה">✕</button></div>
        {children}
      </div>
    </div>
  )
}

export function Progress({ pct, warn = 80 }) {
  const p = Math.max(0, Math.min(100, pct || 0))
  const cls = pct >= 100 ? 'bad' : pct >= warn ? 'warn' : 'ok'
  return <div className="bar"><div className={'bar-fill ' + cls} style={{ width: p + '%' }} /></div>
}

export function Avatar({ m, size = 32 }) {
  return <span className="avatar" style={{ background: m?.color || '#888', width: size, height: size, fontSize: size * 0.45 }}>{(m?.name || '?').slice(0, 1)}</span>
}

export function Field({ label, children, hint }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="hint">{hint}</span>}</label>
}

export function MoneyInput({ value, onChange, ...rest }) {
  return <input type="number" inputMode="decimal" min="0" step="0.01" value={value} onChange={e => onChange(e.target.value)} placeholder="0" {...rest} />
}

export const Money = ({ v, className = '' }) => <span className={'money ' + className}>{ils(v)}</span>

export function Empty({ children }) { return <div className="empty">{children}</div> }

export function useToast() {
  const [msg, setMsg] = useState(null)
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t) }, [msg])
  return [msg ? <div className="toast" role="status">{msg}</div> : null, setMsg]
}

export function Chips({ options, value, onChange }) {
  return (
    <div className="chips">
      {options.map(o => (
        <button type="button" key={o.value} className={'chip' + (value === o.value ? ' on' : '')} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

// Planned vs. what actually came out, e.g. electricity planned 2,500, came out 1,800: "700 less than planned".
export function PlanDiff({ planned, actual }) {
  const diff = num(planned) - num(actual)
  if (!diff) return null
  return <div className={'small ' + (diff > 0 ? 'pos' : 'neg')}>{diff > 0 ? `▼ ${ils(diff)} פחות מהמתוכנן` : `▲ ${ils(-diff)} יותר מהמתוכנן`}</div>
}
