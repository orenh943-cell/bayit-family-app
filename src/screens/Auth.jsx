import { useState } from 'react'
import { supabase } from '../store.js'
import { Field } from '../ui.jsx'

export default function Auth() {
  const [mode, setMode] = useState('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    const fn = mode === 'in' ? supabase.auth.signInWithPassword : supabase.auth.signUp
    const { data, error } = await fn.call(supabase.auth, { email: email.trim(), password })
    setBusy(false)
    if (error) setMsg(error.message === 'Invalid login credentials' ? 'אימייל או סיסמה שגויים' : error.message)
    else if (mode === 'up' && !data.session) setMsg('נשלח אליך מייל לאישור. אחרי האישור אפשר להתחבר.')
  }

  return (
    <div className="auth">
      <img src="./family.jpg" alt="המשפחה" className="auth-photo" />
      <h1>החלפונים</h1>
      <p className="muted">תקציב, מטלות וקופות לכל המשפחה</p>
      <form className="card" onSubmit={submit}>
        <Field label="אימייל"><input type="email" dir="ltr" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field>
        <Field label="סיסמה"><input type="password" dir="ltr" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>
        {msg && <p className="note">{msg}</p>}
        <button className="btn primary wide" disabled={busy}>{mode === 'in' ? 'כניסה' : 'הרשמה'}</button>
        <button type="button" className="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'אין לך חשבון? להרשמה' : 'יש לך חשבון? לכניסה'}
        </button>
      </form>
    </div>
  )
}

export function Onboard({ onDone }) {
  const [code, setCode] = useState('')
  const [family, setFamily] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState(null)

  async function join(e) {
    e.preventDefault(); setMsg(null)
    const { error } = await supabase.rpc('join_family', { code })
    if (error) setMsg(error.message); else onDone()
  }
  async function create(e) {
    e.preventDefault(); setMsg(null)
    const { error } = await supabase.rpc('create_family', { fname: family, my_name: name })
    if (error) setMsg(error.message); else onDone()
  }

  return (
    <div className="auth">
      <h1>ברוכים הבאים</h1>
      {msg && <p className="note">{msg}</p>}
      <form className="card" onSubmit={join}>
        <h2>הצטרפות למשפחה</h2>
        <p className="muted">קיבלת קוד הזמנה מההורים? הכנס אותו כאן.</p>
        <Field label="קוד הזמנה"><input dir="ltr" required value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={8} /></Field>
        <button className="btn primary wide">הצטרפות</button>
      </form>
      <form className="card" onSubmit={create}>
        <h2>פתיחת משפחה חדשה</h2>
        <p className="muted">אתה תהיה המנהל ותבחר מה כל אחד רואה.</p>
        <Field label="שם המשפחה"><input required value={family} onChange={e => setFamily(e.target.value)} placeholder="משפחת ..." /></Field>
        <Field label="השם שלך"><input required value={name} onChange={e => setName(e.target.value)} placeholder="אבא" /></Field>
        <button className="btn wide">יצירת משפחה</button>
      </form>
      <button className="link" onClick={() => supabase.auth.signOut()}>יציאה</button>
    </div>
  )
}
