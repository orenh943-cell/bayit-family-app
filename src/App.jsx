import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MODE, api, supabase, setFamily, demoPrefs, resetDemo } from './store.js'
import { filterForViewer, isAdmin, isParent, curMonth, START_MONTH } from './logic.js'

// Anything entered before the start month (e.g. set up in November) counts as the start month,
// so nothing the family entered disappears. Nothing is changed in the database.
// A fixed expense with the same name as a shared budget (e.g. "קניות") is that budget:
// it is reserved once, through the shared budget, and never posted as a separate charge.
const norm = s => (s || '').trim().replace(/\s+/g, ' ').toLowerCase()
function linkEnvelopes(d) {
  const envs = (d.envelopes || []).filter(v => v.active !== false)
  if (!envs.length) return d
  // same or overlapping name ("קניות" / "קניות בסופר"), or same category and same amount
  const match = (f, v) => {
    const a = norm(f.title), b = norm(v.name)
    if (a && b && (a === b || (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))))) return true
    return !!f.category_id && f.category_id === v.category_id && Number(f.amount) === Number(v.amount)
  }
  const linkOf = new Map()
  for (const f of d.fixed_expenses) { if (f.active === false) continue; const v = envs.find(x => match(f, x)); if (v) linkOf.set(f.id, v.name) }
  if (!linkOf.size) return d
  const linked = linkOf
  return {
    ...d,
    fixed_expenses: d.fixed_expenses.map(f => (linked.has(f.id) ? { ...f, active: false, linked_envelope: linked.get(f.id) } : f)),
    expenses: d.expenses.filter(e => !linked.has(e.fixed_id)),
  }
}

function normalizeMonths(d) {
  if (!START_MONTH) return d
  const fix = rows => (rows || []).map(r => (r.month && r.month < START_MONTH ? { ...r, month: START_MONTH } : r))
  const out = { ...d }
  for (const t of ['incomes', 'expenses', 'completions', 'fund_tx']) out[t] = fix(d[t])
  // budgets: keep one row per member for the start month, preferring a row saved for it
  const seen = new Set()
  out.budgets = fix([...(d.budgets || [])].sort((a, b) => (b.month || '').localeCompare(a.month || '')))
    .filter(b => { const k = b.member_id + b.month; if (seen.has(k)) return false; seen.add(k); return true })
  out.month_closes = (d.month_closes || []).filter(c => !c.month || c.month >= START_MONTH)
  return out
}
import { applyFixedExpenses } from './actions.js'
import { Ctx, Avatar, useToast } from './ui.jsx'
import Auth, { Onboard } from './screens/Auth.jsx'
import Home from './screens/Home.jsx'
import Expenses, { ExpenseForm } from './screens/Expenses.jsx'
import Chores from './screens/Chores.jsx'
import Funds from './screens/Funds.jsx'
import Manage from './screens/Manage.jsx'
import Stats from './screens/Stats.jsx'

const TABS = [
  { id: 'home', label: 'בית', icon: '🏠' },
  { id: 'expenses', label: 'הוצאות', icon: '💳' },
  { id: 'chores', label: 'מטלות', icon: '✅' },
  { id: 'funds', label: 'קופות', icon: '🐷' },
  { id: 'stats', label: 'נתונים', icon: '📊' },
  { id: 'manage', label: 'ניהול', icon: '⚙️', admin: true },
]

export default function App() {
  const [session, setSession] = useState(MODE === 'demo' ? { demo: true } : undefined)
  const [raw, setRaw] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('home')
  const [adding, setAdding] = useState(false)
  const [demoMe, setDemoMe] = useState(() => demoPrefs.get('me'))
  const [toast, showToast] = useToast()
  const fixedRan = useRef(false)

  useEffect(() => {
    if (MODE !== 'cloud') return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async () => {
    try { setRaw(linkEnvelopes(normalizeMonths(await api.loadAll()))); setError(null) } catch (e) { setError(e.message) }
  }, [])

  useEffect(() => { if (session) reload() }, [session, reload])
  useEffect(() => (session ? api.subscribe(reload) : undefined), [session, reload])

  const me = useMemo(() => {
    if (!raw) return null
    if (MODE === 'cloud') return raw.members.find(m => m.user_id === session?.user?.id) || null
    return raw.members.find(m => m.id === demoMe) || raw.members.find(m => m.role === 'admin') || null
  }, [raw, session, demoMe])

  useEffect(() => { if (me) setFamily(me.family_id) }, [me])

  // Admin's device adds this month's fixed expenses when their day arrives.
  // Runs on every data change, so a fixed expense added today is posted right away.
  useEffect(() => {
    if (!raw || !isAdmin(me) || fixedRan.current) return
    fixedRan.current = true
    applyFixedExpenses(raw, me)
      .then(n => { if (n) { showToast(`נרשמו ${n} הוצאות קבועות לחודש`); return reload() } })
      .finally(() => { fixedRan.current = false })
  }, [raw, me, reload, showToast])

  const d = useMemo(() => (raw && me ? filterForViewer(raw, me) : null), [raw, me])

  const act = useCallback(async (fn, okMsg) => {
    try { const r = await fn(); await reload(); if (okMsg) showToast(okMsg); return r }
    catch (e) { showToast('שגיאה: ' + e.message); throw e }
  }, [reload, showToast])

  if (MODE === 'cloud' && session === undefined) return <div className="splash">טוען…</div>
  if (MODE === 'cloud' && !session) return <Auth />
  if (error) return <div className="splash">{/schema cache|does not exist|relation/i.test(error) ? 'בסיס הנתונים עוד לא הוגדר. צריך להריץ את קובץ ההגדרה ב-Supabase (SQL Editor).' : 'שגיאה בטעינת הנתונים'}<br /><small>{error}</small><button className="btn" onClick={reload}>נסה שוב</button></div>
  if (!raw) return <div className="splash">טוען…</div>
  if (!me) return <Onboard onDone={reload} />

  const ctx = { d, raw, me, act, reload, toast: showToast, month: curMonth(), go: setTab }
  const tabs = TABS.filter(t => !t.admin || isAdmin(me))
  const pending = isParent(me) ? d.completions.filter(c => c.status === 'pending').length : 0

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <header className="top">
          <div className="top-title">
            <img src="./family.jpg" alt="המשפחה" width="32" height="32" className="logo-photo" />
            <span>החלפונים</span>
          </div>
          {MODE === 'demo' ? (
            <label className="who">
              <span className="who-label">צפייה בתור</span>
              <select value={me.id} onChange={e => { setDemoMe(e.target.value); demoPrefs.set('me', e.target.value); setTab('home') }}>
                {raw.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          ) : (
            <button className="who-btn" onClick={() => { if (confirm('להתנתק מהאפליקציה בטלפון הזה?')) supabase.auth.signOut() }} title="יציאה"><Avatar m={me} size={30} /></button>
          )}
        </header>
        {MODE === 'demo' && (
          <div className="demo-bar">
            מצב הדגמה: הנתונים נשמרים רק במכשיר הזה.
            <button className="link" onClick={() => { resetDemo(); reload() }}>איפוס</button>
          </div>
        )}
        <main className="main">
          {tab === 'home' && <Home />}
          {tab === 'expenses' && <Expenses />}
          {tab === 'chores' && <Chores />}
          {tab === 'funds' && <Funds />}
          {tab === 'stats' && <Stats />}
          {tab === 'manage' && isAdmin(me) && <Manage />}
        </main>
        {(tab === 'home' || tab === 'expenses') && (
          <button className="fab" onClick={() => setAdding(true)} aria-label="הוספת הוצאה">＋ הוצאה</button>
        )}
        {adding && <ExpenseForm onClose={() => setAdding(false)} />}
        <nav className="tabs">
          {tabs.map(t => (
            <button key={t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
              <span className="tab-icon">{t.icon}{t.id === 'chores' && pending > 0 && <span className="badge">{pending}</span>}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        {toast}
      </div>
    </Ctx.Provider>
  )
}
