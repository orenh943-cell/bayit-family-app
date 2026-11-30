import { useState } from 'react'
import { useApp, Modal, Field, MoneyInput, Money, Empty, Chips, Avatar } from '../ui.jsx'
import { api, MODE } from '../store.js'
import { START_MONTH, ROLE_NAMES, vis, budgetFor, householdMonth, memberMonth, envelopeMonth, settingsOf, prevMonth, monthName, ils, num, sum, categoryOf } from '../logic.js'
import { closeMonth, ensurePersonalFund } from '../actions.js'

export function shareInvite(m) {
  const base = location.origin + location.pathname
  const link = `${base}?code=${m.invite_code}`
  const text = `היי ${m.name}! הוזמנת לאפליקציה המשפחתית "החלפונים" 🏠\nפותחים את הקישור, לוחצים "הרשמה עם קוד", בוחרים שם משתמש וסיסמה.\nקוד ההזמנה שלך: ${m.invite_code}\n${link}`
  if (navigator.share) return navigator.share({ title: 'הזמנה להחלפונים', text }).catch(() => {})
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank')
}

const COLORS = ['#2f6f5e', '#b55a7a', '#6a5acd', '#d9822b', '#2b7bb9', '#8a6d3b', '#c0392b', '#16a085']

export default function Manage() {
  const [sec, setSec] = useState('members')
  const SECTIONS = [
    ['members', '👨‍👩‍👧‍👦 בני משפחה והרשאות'], ['money', '💰 הכנסות ותקציבים'], ['envelopes', '🛒 תקציבים משותפים'], ['fixed', '📅 הוצאות קבועות'],
    ['rewards', '🎁 פרסים והתראות'], ['categories', '🏷️ קטגוריות'], ['close', '🔒 סגירת חודש'],
  ]
  return (
    <div className="stack">
      <h1>ניהול</h1>
      <div className="chips scroll">{SECTIONS.map(([id, label]) => <button key={id} className={'chip' + (sec === id ? ' on' : '')} onClick={() => setSec(id)}>{label}</button>)}</div>
      {sec === 'members' && <Members />}
      {sec === 'money' && <Money_ />}
      {sec === 'fixed' && <Fixed />}
      {sec === 'envelopes' && <Envelopes />}
      {sec === 'rewards' && <Rewards />}
      {sec === 'categories' && <Categories />}
      {sec === 'close' && <CloseSection />}
    </div>
  )
}

function Members() {
  const { d } = useApp()
  const [edit, setEdit] = useState(null)
  return (
    <section className="card">
      <div className="row between"><h2>בני המשפחה</h2><button className="btn small primary" onClick={() => setEdit({})}>＋ הוספה</button></div>
      <p className="muted small">כל אחד מקבל קוד הזמנה. ילדים בלי מייל: בטלפון שלהם בוחרים "הרשמה עם קוד", מכניסים את הקוד ובוחרים שם משתמש וסיסמה.</p>
      {d.members.map(m => (
        <button key={m.id} className="member-line btn-line" onClick={() => setEdit(m)}>
          <Avatar m={m} />
          <div className="grow">
            <b>{m.name}</b> <span className="pill">{ROLE_NAMES[m.role]}</span>
            <div className="muted small">תקציב חודשי {ils(m.default_budget)} · {m.invite_code ? `קוד הזמנה: ${m.invite_code}` : 'מחובר'}</div>
          </div>
          {m.invite_code ? <span className="btn small primary" role="button" onClick={e => { e.stopPropagation(); shareInvite(m) }}>📤 שליחת הזמנה</span> : <span className="muted">›</span>}
        </button>
      ))}
      {edit && <MemberForm member={edit} onClose={() => setEdit(null)} />}
    </section>
  )
}

function MemberForm({ member, onClose }) {
  const { d, me, act } = useApp()
  const v0 = vis(member)
  const [name, setName] = useState(member.name || '')
  const [role, setRole] = useState(member.role || 'child')
  const [color, setColor] = useState(member.color || COLORS[d.members.length % COLORS.length])
  const [budget, setBudget] = useState(member.default_budget != null ? String(member.default_budget) : '')
  const [v, setV] = useState(v0)
  const isMe = member.id === me.id
  const others = d.members.filter(m => m.id !== member.id)
  const toggle = (key, id) => setV({ ...v, [key]: v[key].includes(id) ? v[key].filter(x => x !== id) : [...v[key], id] })

  async function save(e) {
    e.preventDefault()
    const row = { name: name.trim(), role: isMe ? 'admin' : role, color, default_budget: num(budget), visibility: v }
    await act(async () => {
      if (member.id) return api.update('members', member.id, row)
      const created = await api.insert('members', row)
      await ensurePersonalFund(d, created)
      return created
    }, 'נשמר')
    onClose()
  }

  return (
    <Modal title={member.id ? `עריכת ${member.name}` : 'בן משפחה חדש'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="שם"><input required value={name} onChange={e => setName(e.target.value)} /></Field>
        {!isMe && <div className="field"><span className="field-label">תפקיד</span>
          <Chips options={[{ value: 'parent', label: 'הורה (מאשר מטלות)' }, { value: 'child', label: 'ילד/ה' }, { value: 'admin', label: 'מנהל' }]} value={role} onChange={setRole} /></div>}
        <div className="field"><span className="field-label">צבע</span>
          <div className="chips">{COLORS.map(c => <button type="button" key={c} className={'swatch' + (color === c ? ' on' : '')} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />)}</div></div>
        <Field label="תקציב חודשי קבוע (₪)" hint="אפשר לשנות לחודש מסוים בלשונית הכנסות ותקציבים"><MoneyInput value={budget} onChange={setBudget} /></Field>

        {!isMe && role !== 'admin' && (
          <div className="card perm">
            <h3>מה {name || 'הוא/היא'} רואה</h3>
            <p className="muted small">התקציב, ההוצאות, המטלות והקופות של עצמו תמיד גלויים לו.</p>
            {others.length > 0 && <div className="field"><span className="field-label">תקציב והוצאות של</span>
              <div className="chips">{others.map(m => <button type="button" key={m.id} className={'chip' + (v.members.includes(m.id) ? ' on' : '')} onClick={() => toggle('members', m.id)}>{m.name}</button>)}</div></div>}
            <label className="check"><input type="checkbox" checked={v.household} onChange={e => setV({ ...v, household: e.target.checked })} /> הוצאות הבית</label>
            <label className="check"><input type="checkbox" checked={!!(v.fixed ?? v.household)} onChange={e => setV({ ...v, fixed: e.target.checked })} /> הוצאות קבועות</label>
            <label className="check"><input type="checkbox" checked={v.incomes} onChange={e => setV({ ...v, incomes: e.target.checked })} /> הכנסות המשפחה</label>
            <label className="check"><input type="checkbox" checked={v.chores === 'all'} onChange={e => setV({ ...v, chores: e.target.checked ? 'all' : 'own' })} /> המטלות של כל המשפחה</label>
            {d.funds.length > 0 && <div className="field"><span className="field-label">קופות נוספות לצפייה</span>
              <div className="chips">{d.funds.filter(f => f.owner_id !== member.id && !(f.members || []).includes(member.id)).map(f => (
                <button type="button" key={f.id} className={'chip' + (v.funds.includes(f.id) ? ' on' : '')} onClick={() => toggle('funds', f.id)}>{f.emoji} {f.name}</button>))}</div>
              <span className="hint">משתתפי קופה משותפת רואים אותה אוטומטית.</span></div>}
          </div>
        )}
        {member.invite_code && <div className="note row between gap"><span>קוד הזמנה: <b dir="ltr">{member.invite_code}</b></span><button type="button" className="btn small primary" onClick={() => shareInvite(member)}>📤 שליחה</button></div>}
        <button className="btn primary wide">שמירה</button>
        {member.id && !isMe && <button type="button" className="btn danger wide" onClick={() => { if (confirm(`להסיר את ${member.name}? כל הנתונים שלו יימחקו.`)) act(() => api.remove('members', member.id), 'הוסר').then(onClose) }}>הסרה מהמשפחה</button>}
      </form>
    </Modal>
  )
}

function Money_() {
  const { d, act, month } = useApp()
  const [title, setTitle] = useState('משכורת')
  const [amount, setAmount] = useState('')
  const incomes = d.incomes.filter(i => i.month === month)
  const last = d.incomes.filter(i => i.month === prevMonth(month))
  const h = householdMonth(d, month)

  async function setBudget(m, value) {
    const row = d.budgets.find(b => b.member_id === m.id && b.month === month)
    const a = num(value)
    if (row) await act(() => api.update('budgets', row.id, { amount: a }))
    else await act(() => api.insert('budgets', { member_id: m.id, month, amount: a }))
  }

  return (<>
    <section className="card">
      <h2>הכנסות {monthName(month)}</h2>
      {incomes.length === 0 && <Empty>עוד לא הוזנו הכנסות לחודש הזה</Empty>}
      {incomes.map(i => (
        <div key={i.id} className="row between line">
          <span>{i.title}</span>
          <span className="row gap"><Money v={i.amount} /><button className="icon-btn" onClick={() => act(() => api.remove('incomes', i.id))} aria-label="מחיקה">🗑️</button></span>
        </div>
      ))}
      {incomes.length === 0 && last.length > 0 && (
        <button className="btn" onClick={() => act(() => Promise.all(last.map(i => api.insert('incomes', { month, title: i.title, amount: i.amount }))), 'הועתק מהחודש הקודם')}>העתקה מהחודש הקודם ({ils(sum(last, i => i.amount))})</button>
      )}
      <form className="row gap wrap" onSubmit={e => { e.preventDefault(); if (num(amount)) act(() => api.insert('incomes', { month, title, amount: num(amount) }), 'ההכנסה נוספה').then(() => setAmount('')) }}>
        <input className="grow" value={title} onChange={e => setTitle(e.target.value)} placeholder="מקור" />
        <MoneyInput value={amount} onChange={setAmount} style={{ width: 110 }} />
        <button className="btn primary">הוספה</button>
      </form>
    </section>

    <section className="card">
      <h2>חלוקת הכסף החודש</h2>
      <div className="split">
        <SplitRow label="הכנסות" v={h.income} />
        <SplitRow label={h.envBudget ? 'הוצאות קבועות (כולל תקציבים משותפים)' : 'הוצאות קבועות'} v={-(h.fixedPlanned + h.envBudget)} />
        <SplitRow label="תקציבים לבני המשפחה" v={-h.memberBudgets} />
        <SplitRow label="קופת פרסים" v={-h.rewardPool} />
        <SplitRow label="נשאר לא מחולק (לבית ולחיסכון)" v={h.plannedFree} total />
      </div>
    </section>

    <section className="card">
      <h2>תקציב לכל אחד ב{monthName(month)}</h2>
      <p className="muted small">ברירת המחדל מגיעה מהגדרות בן המשפחה. שינוי כאן חל רק על החודש הזה.</p>
      {d.members.map(m => {
        const mm = memberMonth(d, m.id, month)
        return (
          <div key={m.id} className="row gap line">
            <Avatar m={m} size={28} />
            <span className="grow">{m.name}<div className="muted small">הוציא {ils(mm.spent)}</div></span>
            <MoneyInput key={budgetFor(d, m.id, month)} defaultValue={budgetFor(d, m.id, month)} value={undefined} onChange={() => {}}
              onBlur={e => { if (num(e.target.value) !== budgetFor(d, m.id, month)) setBudget(m, e.target.value) }} style={{ width: 110 }} />
          </div>
        )
      })}
    </section>
  </>)
}

const SplitRow = ({ label, v, total }) => (
  <div className={'row between' + (total ? ' split-total' : '')}><span>{label}</span><span className={num(v) < 0 ? 'neg money' : 'money'}>{ils(v)}</span></div>
)

function Envelopes() {
  const { d, month } = useApp()
  const [edit, setEdit] = useState(null)
  const list = (d.envelopes || []).filter(v => v.active !== false)
  return (
    <section className="card">
      <div className="row between"><h2>תקציבים משותפים</h2><button className="btn small primary" onClick={() => setEdit({})}>＋ הוספה</button></div>
      <p className="muted small">סכום חודשי לקניות, הזמנת אוכל וכדומה. כל מי שמורשה רושם קנייה, היא יורדת מהתקציב המשותף ולא מהתקציב האישי שלו, וכולם רואים כמה נשאר.</p>
      {list.length === 0 && <Empty>עוד אין תקציבים משותפים</Empty>}
      {list.map(v => {
        const m = envelopeMonth(d, v.id, month)
        return (
          <button key={v.id} className="row between line btn-line" onClick={() => setEdit(v)}>
            <span>{v.icon} {v.name}<div className="muted small">{(v.members || []).map(id => d.members.find(x => x.id === id)?.name).filter(Boolean).join(', ') || 'רק המנהל'} · יצא {ils(m.spent)}</div></span>
            <Money v={v.amount} />
          </button>
        )
      })}
      {edit && <EnvelopeForm v={edit} onClose={() => setEdit(null)} />}
    </section>
  )
}

function EnvelopeForm({ v, onClose }) {
  const { d, act } = useApp()
  const [name, setName] = useState(v.name || '')
  const [icon, setIcon] = useState(v.icon || '🛒')
  const [amount, setAmount] = useState(v.amount ? String(v.amount) : '')
  const [cat, setCat] = useState(v.category_id || d.categories[0]?.id || '')
  const [members, setMembers] = useState(v.members || d.members.map(m => m.id))
  const toggle = id => setMembers(members.includes(id) ? members.filter(x => x !== id) : [...members, id])
  const ICONS = ['🛒', '🍕', '🛵', '⛽', '🧴', '🎉', '🐶', '🏠']
  async function save(e) {
    e.preventDefault()
    const row = { name: name.trim(), icon, amount: num(amount), category_id: cat || null, members, active: true }
    await act(() => (v.id ? api.update('envelopes', v.id, row) : api.insert('envelopes', row)), 'נשמר')
    onClose()
  }
  return (
    <Modal title={v.id ? 'עריכת תקציב משותף' : 'תקציב משותף חדש'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="שם"><input required value={name} onChange={e => setName(e.target.value)} placeholder="קניות, הזמנת אוכל…" /></Field>
        <div className="field"><span className="field-label">סמל</span>
          <div className="chips">{ICONS.map(x => <button type="button" key={x} className={'chip emoji-chip' + (icon === x ? ' on' : '')} onClick={() => setIcon(x)}>{x}</button>)}</div></div>
        <Field label="סכום לחודש (₪)"><MoneyInput value={amount} onChange={setAmount} required /></Field>
        <Field label="קטגוריה"><select value={cat} onChange={e => setCat(e.target.value)}>{d.categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select></Field>
        <div className="field"><span className="field-label">מי יכול לקנות מהתקציב ולראות אותו</span>
          <div className="chips">{d.members.map(m => <button type="button" key={m.id} className={'chip' + (members.includes(m.id) ? ' on' : '')} onClick={() => toggle(m.id)}>{m.name}</button>)}</div></div>
        <button className="btn primary wide">שמירה</button>
        {v.id && <button type="button" className="btn danger wide" onClick={() => act(() => api.update('envelopes', v.id, { active: false }), 'הוסר').then(onClose)}>הסרה</button>}
      </form>
    </Modal>
  )
}

function Fixed() {
  const { d, act, month } = useApp()
  const [edit, setEdit] = useState(null)
  const list = d.fixed_expenses.filter(f => f.active !== false)
  const envs = (d.envelopes || []).filter(v => v.active !== false)
  return (
    <section className="card">
      <div className="row between"><h2>הוצאות קבועות</h2><button className="btn small primary" onClick={() => setEdit({})}>＋ הוספה</button></div>
      <p className="muted small">נרשמות אוטומטית כל חודש ביום שנקבע.</p>
      {list.length === 0 && <Empty>אין הוצאות קבועות</Empty>}
      {list.map(f => (
        <button key={f.id} className="row between line btn-line" onClick={() => setEdit(f)}>
          <span>{categoryOf(d, f.category_id).icon} {f.title}<div className="muted small">כל {f.day} בחודש{f.member_id ? ` · ${d.members.find(m => m.id === f.member_id)?.name}` : ''}</div></span>
          <Money v={f.amount} />
        </button>
      ))}
      {envs.map(v => { const m = envelopeMonth(d, v.id, month); return (
        <div key={v.id} className="row between line">
          <span>{v.icon} {v.name}<div className="muted small">תקציב משותף · יצא {ils(m.spent)} · {m.left >= 0 ? `נשאר ${ils(m.left)}` : `חריגה ${ils(-m.left)}`}</div></span>
          <Money v={v.amount} />
        </div>) })}
      {d.fixed_expenses.filter(f => f.linked_envelope).map(f => (
        <div key={f.id} className="row between line muted">
          <span>🔗 {f.title}<div className="small">מקושר לתקציב המשותף "{f.linked_envelope}", ולכן לא נספר פעמיים</div></span>
          <span className="money">{ils(f.amount)}</span>
        </div>
      ))}
      {envs.length > 0 && <p className="muted small">תקציבים משותפים נערכים בלשונית "🛒 תקציבים משותפים".</p>}
      <div className="row between split-total"><span>סה"כ בחודש</span><Money v={sum(list, f => f.amount) + sum(envs, v => v.amount)} /></div>
      {edit && <FixedForm f={edit} onClose={() => setEdit(null)} />}
    </section>
  )
}

export function FixedForm({ f, onClose }) {
  const { d, act } = useApp()
  const [title, setTitle] = useState(f.title || '')
  const [amount, setAmount] = useState(f.amount ? String(f.amount) : '')
  const [day, setDay] = useState(f.day || 1)
  const [cat, setCat] = useState(f.category_id || d.categories.find(c => c.name.includes('בית'))?.id || '')
  const [member, setMember] = useState(f.member_id || '')
  async function save(e) {
    e.preventDefault()
    const row = { title: title.trim(), amount: num(amount), day: Math.min(28, Math.max(1, num(day))), category_id: cat || null, member_id: member || null, active: true }
    await act(() => (f.id ? api.update('fixed_expenses', f.id, row) : api.insert('fixed_expenses', row)), 'נשמר')
    onClose()
  }
  return (
    <Modal title={f.id ? 'עריכת הוצאה קבועה' : 'הוצאה קבועה חדשה'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="שם"><input required value={title} onChange={e => setTitle(e.target.value)} placeholder="שכירות, חשמל, חוג…" /></Field>
        <Field label="סכום חודשי (₪)"><MoneyInput value={amount} onChange={setAmount} required /></Field>
        <Field label="יום בחודש"><input type="number" min="1" max="28" value={day} onChange={e => setDay(e.target.value)} /></Field>
        <Field label="קטגוריה"><select value={cat} onChange={e => setCat(e.target.value)}>{d.categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select></Field>
        <div className="field"><span className="field-label">על חשבון</span>
          <Chips options={[{ value: '', label: 'הבית' }, ...d.members.map(m => ({ value: m.id, label: m.name }))]} value={member} onChange={setMember} /></div>
        <button className="btn primary wide">שמירה</button>
        {f.id && <button type="button" className="btn wide" onClick={() => act(async () => {
          await api.insert('envelopes', { name: f.title, icon: '🛒', amount: num(f.amount), category_id: f.category_id, members: d.members.map(m => m.id), active: true })
          return api.update('fixed_expenses', f.id, { active: false })
        }, 'הפך לתקציב משותף. אפשר לבחור מי משתמש בו בלשונית תקציבים משותפים').then(onClose)}>🛒 להפוך לתקציב משותף (יורד במהלך החודש)</button>}
        {f.id && <button type="button" className="btn danger wide" onClick={() => act(() => api.update('fixed_expenses', f.id, { active: false }), 'הוסר').then(onClose)}>הסרה</button>}
      </form>
    </Modal>
  )
}

function Rewards() {
  const { d, act, toast } = useApp()
  const s = settingsOf(d)
  const [pool, setPool] = useState(String(s.reward_pool ?? 0))
  const [pct, setPct] = useState(String(s.alert_pct ?? 80))
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [dest, setDest] = useState('savings')
  const saveSettings = () => act(() => (s.id ? api.update('settings', s.id, { reward_pool: num(pool), alert_pct: num(pct) || 80 }) : api.insert('settings', { reward_pool: num(pool), alert_pct: num(pct) || 80 })), 'נשמר')
  async function enableNotifications() {
    if (!('Notification' in window)) return toast('המכשיר לא תומך בהתראות. באייפון צריך קודם להוסיף את האפליקציה למסך הבית.')
    const r = await Notification.requestPermission()
    toast(r === 'granted' ? 'התראות הופעלו במכשיר הזה' : 'ההתראות לא אושרו')
  }
  return (<>
    <section className="card stack">
      <h2>הגדרות</h2>
      <Field label="תקציב פרסים חודשי (₪)" hint="ממנו משולמים הפרסים על מטלות"><MoneyInput value={pool} onChange={setPool} /></Field>
      <Field label="התראה כשנוצל (%) מהתקציב"><input type="number" min="50" max="100" value={pct} onChange={e => setPct(e.target.value)} /></Field>
      <button className="btn primary" onClick={saveSettings}>שמירה</button>
      <button className="btn" onClick={enableNotifications}>🔔 הפעלת התראות במכשיר הזה</button>
    </section>
    <section className="card">
      <h2>מאגר פרסים</h2>
      {d.rewards.map(r => (
        <div key={r.id} className="row between line">
          <span>🎁 {r.title} <span className="muted small">({ils(r.amount)} {r.destination === 'savings' ? 'לחיסכון' : 'לתקציב'})</span></span>
          <button className="icon-btn" onClick={() => act(() => api.remove('rewards', r.id))} aria-label="מחיקה">🗑️</button>
        </div>
      ))}
      <form className="stack" onSubmit={e => { e.preventDefault(); if (num(amount)) act(() => api.insert('rewards', { title: title.trim() || `${amount} ₪ ${dest === 'savings' ? 'לחיסכון' : 'לתקציב'}`, amount: num(amount), destination: dest }), 'הפרס נוסף').then(() => { setTitle(''); setAmount('') }) }}>
        <div className="row gap"><input className="grow" value={title} onChange={e => setTitle(e.target.value)} placeholder="שם הפרס (לא חובה)" /><MoneyInput value={amount} onChange={setAmount} style={{ width: 90 }} /></div>
        <Chips options={[{ value: 'savings', label: 'נכנס לחיסכון של הילד' }, { value: 'budget', label: 'מוסיף לתקציב החודשי' }]} value={dest} onChange={setDest} />
        <button className="btn primary">הוספת פרס</button>
      </form>
    </section>
  </>)
}

function Categories() {
  const { d, act } = useApp()
  const [edit, setEdit] = useState(null)
  return (
    <section className="card">
      <div className="row between"><h2>קטגוריות</h2><button className="btn small primary" onClick={() => setEdit({})}>＋ הוספה</button></div>
      <p className="muted small">מילות מפתח עוזרות לזהות קטגוריה מצילום קבלה (למשל שם החנות).</p>
      {d.categories.map(c => (
        <button key={c.id} className="row between line btn-line" onClick={() => setEdit(c)}>
          <span>{c.icon} {c.name}</span><span className="muted small ellipsis">{c.keywords}</span>
        </button>
      ))}
      {edit && <CatForm c={edit} onClose={() => setEdit(null)} />}
    </section>
  )
}
function CatForm({ c, onClose }) {
  const { act } = useApp()
  const [name, setName] = useState(c.name || '')
  const [icon, setIcon] = useState(c.icon || '🧾')
  const [kw, setKw] = useState(c.keywords || '')
  async function save(e) {
    e.preventDefault()
    const row = { name: name.trim(), icon, keywords: kw }
    await act(() => (c.id ? api.update('categories', c.id, row) : api.insert('categories', row)), 'נשמר'); onClose()
  }
  return (
    <Modal title={c.id ? 'עריכת קטגוריה' : 'קטגוריה חדשה'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <div className="row gap"><Field label="סמל"><input value={icon} onChange={e => setIcon(e.target.value)} style={{ width: 64, textAlign: 'center' }} /></Field>
          <Field label="שם"><input required value={name} onChange={e => setName(e.target.value)} /></Field></div>
        <Field label="מילות מפתח, מופרדות בפסיק"><textarea rows={3} value={kw} onChange={e => setKw(e.target.value)} /></Field>
        <button className="btn primary wide">שמירה</button>
        {c.id && <button type="button" className="btn danger wide" onClick={() => act(() => api.remove('categories', c.id), 'נמחק').then(onClose)}>מחיקה</button>}
      </form>
    </Modal>
  )
}

function CloseSection() {
  const { d, month } = useApp()
  const [m, setM] = useState(null)
  const months = [prevMonth(month), prevMonth(prevMonth(month))].filter(x => !START_MONTH || x >= START_MONTH)
  return (
    <section className="card">
      <h2>סגירת חודש</h2>
      <p className="muted small">בסגירה, היתרה של כל אחד עוברת לחיסכון האישי שלו, ויתרת הבית יכולה לעבור לקופה משותפת.</p>
      {months.map(x => {
        const closed = d.month_closes.some(c => c.month === x && !c.member_id)
        return (
          <div key={x} className="row between line">
            <span>{monthName(x)}</span>
            {closed ? <span className="pill ok">נסגר</span> : <button className="btn small primary" onClick={() => setM(x)}>סגירה</button>}
          </div>
        )
      })}
      <p className="muted small">אפשר לסגור גם את החודש הנוכחי בסופו.</p>
      {!d.month_closes.some(c => c.month === month && !c.member_id) && <button className="btn" onClick={() => setM(month)}>סגירת {monthName(month)}</button>}
      {m && <CloseMonth month={m} onClose={() => setM(null)} />}
    </section>
  )
}

export function CloseMonth({ month, onClose }) {
  const { d, me, act } = useApp()
  const shared = d.funds.filter(f => f.kind === 'shared')
  const [fund, setFund] = useState(shared[0]?.id || '')
  const h = householdMonth(d, month)
  const householdLeft = h.free + Math.max(0, h.rewardPool - h.rewardsUsed) + h.envLeft
  const rows = d.members.map(m => ({ m, mm: memberMonth(d, m.id, month) })).filter(r => r.mm.available > 0 || r.mm.spent > 0)
  return (
    <Modal title={`סגירת ${monthName(month)}`} onClose={onClose}>
      <div className="stack">
        {rows.map(({ m, mm }) => (
          <div key={m.id} className="row between line">
            <span className="row gap"><Avatar m={m} size={26} />{m.name}</span>
            <span className={mm.left < 0 ? 'neg' : 'pos'}>{mm.left > 0 ? `${ils(mm.left)} לחיסכון האישי` : mm.left < 0 ? `חריגה ${ils(-mm.left)}` : 'אין יתרה'}</span>
          </div>
        ))}
        {(d.envelopes || []).filter(v => v.active !== false).map(v => { const m = envelopeMonth(d, v.id, month); return (
          <div key={v.id} className="row between line">
            <span>{v.icon} {v.name}</span>
            <span className={m.left < 0 ? 'neg' : 'pos'}>{m.left > 0 ? `נשאר ${ils(m.left)}, נכנס ליתרת הבית` : m.left < 0 ? `חריגה ${ils(-m.left)}, יורד מיתרת הבית` : 'נוצל בדיוק'}</span>
          </div>) })}
        <div className="card">
          <div className="row between"><b>יתרת הבית</b><span className={householdLeft < 0 ? 'neg' : 'pos'}>{ils(householdLeft)}</span></div>
          {householdLeft > 0 && shared.length > 0 && (
            <Field label="להעביר לקופה">
              <select value={fund} onChange={e => setFund(e.target.value)}>
                <option value="">לא להעביר</option>
                {shared.map(f => <option key={f.id} value={f.id}>{f.emoji} {f.name}</option>)}
              </select>
            </Field>
          )}
        </div>
        <button className="btn primary wide" onClick={() => act(() => closeMonth(d, me, month, fund), 'החודש נסגר והיתרות הועברו').then(onClose)}>סגירה והעברת יתרות</button>
      </div>
    </Modal>
  )
}
