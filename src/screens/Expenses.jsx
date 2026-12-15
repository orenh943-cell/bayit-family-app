import { useMemo, useState } from 'react'
import { useApp, Modal, Field, MoneyInput, Money, Empty, Chips, Avatar, PlanDiff } from '../ui.jsx'
import { api } from '../store.js'
import { visibleMembers, canSeeHousehold, canSeeFixed, isAdmin, monthKey, clampMonth, START_MONTH, dateStr, prevMonth, nextMonth, monthName, sum, ils,
  categoryOf, memberName, num } from '../logic.js'
import { addExpense } from '../actions.js'
import { compressImage, scanReceipt } from '../receipt.js'

export default function Expenses() {
  const { d, me, month: thisMonth, act } = useApp()
  const [month, setMonth] = useState(thisMonth)
  const [who, setWho] = useState(isAdmin(me) ? 'all' : me.id)
  const [open, setOpen] = useState(null)
  const members = visibleMembers(me, d.members)

  const whoOptions = [
    ...(members.length > 1 || canSeeHousehold(me) ? [{ value: 'all', label: 'הכול' }] : []),
    ...members.map(m => ({ value: m.id, label: m.name })),
    ...(canSeeHousehold(me) || canSeeFixed(me) ? [{ value: 'home', label: 'הבית' }] : []),
  ]
  const list = d.expenses
    .filter(e => e.month === month)
    .filter(e => who === 'all' || (who === 'home' ? !e.member_id : e.member_id === who))
    .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at))
  const total = sum(list, e => e.amount)
  const byCat = useMemo(() => {
    const map = new Map()
    list.forEach(e => map.set(e.category_id, (map.get(e.category_id) || 0) + num(e.amount)))
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [list])
  const groups = []
  list.forEach(e => { const g = groups[groups.length - 1]; if (g && g.date === e.date) g.items.push(e); else groups.push({ date: e.date, items: [e] }) })

  return (
    <div className="stack">
      <div className="month-nav">
        <button className="icon-btn" onClick={() => setMonth(prevMonth(month))} disabled={!!START_MONTH && month <= START_MONTH} aria-label="חודש קודם">›</button>
        <b>{monthName(month)}</b>
        <button className="icon-btn" onClick={() => setMonth(nextMonth(month))} disabled={month >= thisMonth} aria-label="חודש הבא">‹</button>
      </div>
      {whoOptions.length > 1 && <Chips options={whoOptions} value={who} onChange={setWho} />}

      <section className="card">
        <div className="row between"><h2>סה"כ הוצאות</h2><Money v={total} className="big" /></div>
        {byCat.map(([cid, amt]) => {
          const c = categoryOf(d, cid)
          return (
            <div key={cid || 'none'} className="cat-line">
              <span>{c.icon} {c.name}</span>
              <div className="cat-bar"><div style={{ width: (total ? (amt / total) * 100 : 0) + '%' }} /></div>
              <span className="money">{ils(amt)}</span>
            </div>
          )
        })}
        {list.length === 0 && <Empty>אין הוצאות בחודש הזה</Empty>}
      </section>

      {groups.map(g => (
        <section key={g.date} className="card tight">
          <div className="muted small">{new Date(g.date).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          {g.items.map(e => {
            const c = categoryOf(d, e.category_id)
            const m = d.members.find(x => x.id === e.member_id)
            return (
              <button key={e.id} className="exp-line" onClick={() => setOpen(e)}>
                <span className="emoji">{c.icon}</span>
                <div className="grow">
                  <b>{e.note || c.name}</b>
                  <div className="muted small">{c.name} · {m ? m.name : 'הבית'}{e.envelope_id ? ` · מתקציב ${(d.envelopes || []).find(v => v.id === e.envelope_id)?.name || 'משותף'}` : ''}{e.fixed_id ? ' · קבועה' : ''}{e.receipt ? ' · 📎 קבלה' : ''}</div>
                </div>
                <Money v={e.amount} />
              </button>
            )
          })}
        </section>
      ))}

      {open && <ExpenseDetails e={d.expenses.find(x => x.id === open.id) || open} onClose={() => setOpen(null)} />}
    </div>
  )
}

// Tap an expense: see it, change how much actually came out (for a fixed charge the planned amount stays), or delete it.
function ExpenseDetails({ e: open, onClose }) {
  const { d, me, act } = useApp()
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState(String(open.amount))
  const canEdit = isAdmin(me) || (open.member_id && open.member_id === me.id)
  const fixed = open.fixed_id ? d.fixed_expenses.find(f => f.id === open.fixed_id) : null
  const setOpen = () => onClose()
  function saveAmount(ev) {
    ev.preventDefault()
    if (amount === '' || num(amount) < 0) return
    act(() => api.update('expenses', open.id, { amount: num(amount) }), 'הסכום עודכן').then(() => setEditing(false))
  }
  return (
        <Modal title={open.note || 'הוצאה'} onClose={onClose}>
          <div className="stack">
            {fixed && <div className="row between"><span>מתוכנן</span><span className="money">{ils(fixed.amount)}</span></div>}
            <div className="row between"><span>{fixed ? 'יצא בפועל' : 'סכום'}</span><Money v={open.amount} className="big" /></div>
            {fixed && <PlanDiff planned={fixed.amount} actual={open.amount} />}
            {canEdit && (editing
              ? <form className="stack" onSubmit={saveAmount}>
                  <Field label={fixed ? `כמה יצא בפועל? (מתוכנן ${ils(fixed.amount)})` : 'סכום חדש (₪)'}>
                    <MoneyInput value={amount} onChange={setAmount} autoFocus />
                  </Field>
                  <div className="row gap">
                    <button className="btn primary">שמירה</button>
                    <button type="button" className="btn" onClick={() => { setEditing(false); setAmount(String(open.amount)) }}>ביטול</button>
                  </div>
                </form>
              : <button className="btn" onClick={() => setEditing(true)}>✏️ {fixed ? 'לשנות כמה יצא בפועל' : 'לשנות סכום'}</button>)}
            <div className="row between"><span>קטגוריה</span><span>{categoryOf(d, open.category_id).icon} {categoryOf(d, open.category_id).name}</span></div>
            <div className="row between"><span>של</span><span>{memberName(d, open.member_id)}</span></div>
            <div className="row between"><span>תאריך</span><span>{new Date(open.date).toLocaleDateString('he-IL')}</span></div>
            {open.receipt && <img className="receipt" src={open.receipt} alt="קבלה" />}
            {(isAdmin(me) || open.member_id === me.id) && (
              <button className="btn danger" onClick={() => act(() => api.remove('expenses', open.id), 'ההוצאה נמחקה').then(() => setOpen(null))}>מחיקת ההוצאה</button>
            )}
            {fixed && canEdit && <p className="muted small">השינוי הוא רק לחודש הזה. הסכום המתוכנן לא משתנה.</p>}
          </div>
        </Modal>
  )
}

export function ExpenseForm({ onClose, envelopeId }) {
  const { d, me, act } = useApp()
  const envs = (d.envelopes || []).filter(v => v.active !== false)
  const [envId, setEnvId] = useState(envelopeId || '')
  const owners = isAdmin(me) ? [...d.members.map(m => ({ value: m.id, label: m.name })), { value: '', label: 'הבית' }] : []
  const [memberId, setMemberId] = useState(me.id)
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState(envs.find(v => v.id === envelopeId)?.category_id || null)
  const [date, setDate] = useState(dateStr())
  const [note, setNote] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [scan, setScan] = useState(null) // {progress} | {done, found} | {error}
  const [busy, setBusy] = useState(false)

  async function onPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setReceipt(await compressImage(file))
    setScan({ progress: 0 })
    try {
      const r = await scanReceipt(file, d.categories, p => setScan({ progress: p }))
      if (r.amount && !amount) setAmount(String(r.amount))
      if (r.categoryId && !categoryId) setCategoryId(r.categoryId)
      setScan({ done: true, found: !!(r.amount || r.categoryId), amount: r.amount, cat: r.categoryId })
    } catch (err) {
      setScan({ error: 'לא הצלחתי לקרוא את הקבלה. אפשר למלא ידנית.' })
    }
  }

  async function save(e) {
    e.preventDefault()
    if (!num(amount)) return
    setBusy(true)
    try {
      await act(() => addExpense(d, me, {
        member_id: envId ? me.id : (memberId || null), envelope_id: envId || null, amount: num(amount), category_id: categoryId || d.categories.find(c => c.name === 'אחר')?.id || null,
        date, month: clampMonth(monthKey(new Date(date))), note: note.trim() || null, receipt,
      }), 'ההוצאה נשמרה')
      onClose()
    } finally { setBusy(false) }
  }

  return (
    <Modal title="הוצאה חדשה" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label className="photo-btn">
          <input type="file" accept="image/*" capture="environment" onChange={onPhoto} hidden />
          {receipt ? <img src={receipt} alt="קבלה" /> : <span>📷 צילום קבלה</span>}
        </label>
        {scan?.progress !== undefined && !scan.done && <p className="note">קורא את הקבלה… {Math.round((scan.progress || 0) * 100)}%</p>}
        {scan?.done && <p className="note">{scan.found ? `זוהה${scan.amount ? ` סכום ${ils(scan.amount)}` : ''}${scan.cat ? ` וקטגוריה ${categoryOf(d, scan.cat).name}` : ''}. כדאי לבדוק.` : 'לא זוהה סכום. אפשר למלא ידנית.'}</p>}
        {scan?.error && <p className="note">{scan.error}</p>}

        {envs.length > 0 && (
          <div className="field"><span className="field-label">מאיזה תקציב</span>
            <Chips options={[{ value: '', label: 'אישי' }, ...envs.map(v => ({ value: v.id, label: `${v.icon} ${v.name}` }))]} value={envId}
              onChange={v => { setEnvId(v); const env = envs.find(x => x.id === v); if (env?.category_id) setCategoryId(env.category_id) }} /></div>
        )}
        <Field label="סכום (₪)"><MoneyInput value={amount} onChange={setAmount} required autoFocus /></Field>
        <div className="field">
          <span className="field-label">קטגוריה</span>
          <div className="cat-grid">
            {d.categories.map(c => (
              <button type="button" key={c.id} className={'cat-btn' + (categoryId === c.id ? ' on' : '')} onClick={() => setCategoryId(c.id)}>
                <span>{c.icon}</span><small>{c.name}</small>
              </button>
            ))}
          </div>
        </div>
        {owners.length > 0 && !envId && (
          <div className="field"><span className="field-label">על חשבון</span><Chips options={owners} value={memberId || ''} onChange={setMemberId} /></div>
        )}
        <Field label="תיאור (לא חובה)"><input value={note} onChange={e => setNote(e.target.value)} placeholder="למשל: קנייה בסופר" /></Field>
        <Field label="תאריך"><input type="date" value={date} max={dateStr()} onChange={e => setDate(e.target.value)} /></Field>
        <button className="btn primary wide" disabled={busy || !num(amount)}>שמירה</button>
      </form>
    </Modal>
  )
}
