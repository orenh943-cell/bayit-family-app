import { useState } from 'react'
import { supabase } from '../store.js'
import { Field } from '../ui.jsx'

// Kids sign in with a username instead of an email. Behind the scenes the username
// becomes an address on a domain nobody receives mail for (email confirmation must be off).
const USER_DOMAIN = 'users.halfonim.family'
export function toLoginEmail(input) {
  const v = input.trim().toLowerCase()
  if (v.includes('@')) return v
  if (/^[a-z0-9._-]+$/.test(v)) return `${v}@${USER_DOMAIN}`
  const hex = [...new TextEncoder().encode(v)].map(b => b.toString(16).padStart(2, '0')).join('')
  return `u${hex}@${USER_DOMAIN}`
}

function niceError(msg) {
  if (/Invalid login credentials/i.test(msg)) return 'שם משתמש/מייל או סיסמה שגויים'
  if (/already registered/i.test(msg)) return 'השם הזה כבר תפוס. נסה שם אחר, או היכנס איתו.'
  if (/Password should be/i.test(msg)) return 'הסיסמה צריכה להיות לפחות 6 תווים'
  if (/confirm/i.test(msg)) return 'צריך לכבות את אישור המייל ב-Supabase כדי שאפשר יהיה להירשם בלי מייל'
  return msg
}

const urlCode = (() => { try { return (new URLSearchParams(location.search).get('code') || '').toUpperCase() } catch { return '' } })()

export default function Auth() {
  const [mode, setMode] = useState(urlCode ? 'kid' : 'in') // in | kid | up
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState(urlCode)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(login), password })
        if (error) throw error
      } else if (mode === 'kid') {
        const { data, error } = await supabase.auth.signUp({ email: toLoginEmail(login), password })
        if (error) throw error
        if (!data.session) throw new Error('confirm')
        const { error: jErr } = await supabase.rpc('join_family', { code })
        if (jErr) { setMsg(jErr.message + '. אפשר לנסות שוב את הקוד אחרי הכניסה.') }
      } else {
        const { data, error } = await supabase.auth.signUp({ email: login.trim(), password })
        if (error) throw error
        if (!data.session) setMsg('נשלח אליך מייל לאישור. אחרי האישור אפשר להתחבר.')
      }
    } catch (err) { setMsg(niceError(err.message)) }
    setBusy(false)
  }

  return (
    <div className="auth">
      <img src="./family.jpg" alt="המשפחה" className="auth-photo" />
      <h1>החלפונים</h1>
      <p className="muted">תקציב, מטלות וקופות לכל המשפחה</p>
      <div className="chips">
        <button type="button" className={'chip' + (mode === 'in' ? ' on' : '')} onClick={() => setMode('in')}>כניסה</button>
        <button type="button" className={'chip' + (mode === 'kid' ? ' on' : '')} onClick={() => setMode('kid')}>הרשמה עם קוד</button>
        <button type="button" className={'chip' + (mode === 'up' ? ' on' : '')} onClick={() => setMode('up')}>הרשמה עם מייל</button>
      </div>
      <form className="card" onSubmit={submit}>
        {mode === 'kid' && <>
          <p className="muted small">בלי מייל: מכניסים את קוד ההזמנה מההורים, בוחרים שם משתמש וסיסמה.</p>
          <Field label="קוד הזמנה"><input dir="ltr" required value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={8} /></Field>
        </>}
        {mode === 'up' && <p className="muted small">להורים: הרשמה עם מייל ואז פתיחת משפחה חדשה.</p>}
        <Field label={mode === 'in' ? 'שם משתמש או מייל' : mode === 'kid' ? 'שם משתמש (אפשר בעברית)' : 'אימייל'}>
          <input type={mode === 'up' ? 'email' : 'text'} required value={login} onChange={e => setLogin(e.target.value)}
            autoComplete="username" autoCapitalize="none" autoCorrect="off" />
        </Field>
        <Field label="סיסמה"><input type="password" dir="ltr" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>
        {msg && <p className="note">{msg}</p>}
        <button className="btn primary wide" disabled={busy}>{mode === 'in' ? 'כניסה' : 'הרשמה'}</button>
        <p className="muted small center">נכנסים פעם אחת, והטלפון זוכר אותך.</p>
      </form>
    </div>
  )
}

export function Onboard({ onDone }) {
  const [code, setCode] = useState(urlCode)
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
