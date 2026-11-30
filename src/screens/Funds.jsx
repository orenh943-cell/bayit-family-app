import { useState } from 'react'
import { useApp, Modal, Field, MoneyInput, Money, Empty, Progress, Chips, Avatar } from '../ui.jsx'
import { api } from '../store.js'
import { fundBalance, memberMonth, isAdmin, isParent, curMonth as monthKey, ils, num, memberName, monthName } from '../logic.js'

const TX_NAMES = { deposit: 'הפקדה', leftover: 'יתרה מסוף חודש', reward: 'פרס על מטלה', withdraw: 'משיכה' }

export default function Funds() {
  const { d, me } = useApp()
  const [open, setOpen] = useState(null)
  const [editing, setEditing] = useState(null)
  const personal = d.funds.filter(f => f.kind === 'personal')
  const shared = d.funds.filter(f => f.kind === 'shared')

  return (
    <div className="stack">
      <div className="row between">
        <h2>קופות משותפות</h2>
        {isAdmin(me) && <button className="btn primary small" onClick={() => setEditing({ kind: 'shared' })}>＋ קופה</button>}
      </div>
      {shared.length === 0 ? <Empty>אין קופות משותפות עדיין</Empty> : shared.map(f => <FundCard key={f.id} f={f} onOpen={() => setOpen(f)} />)}
      <h2>חיסכון אישי</h2>
      {personal.length === 0 ? <Empty>אין קופות אישיות</Empty> : personal.map(f => <FundCard key={f.id} f={f} onOpen={() => setOpen(f)} />)}
      {open && <FundDetails f={d.funds.find(x => x.id === open.id) || open} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null) }} />}
      {editing && <FundForm fund={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function FundCard({ f, onOpen }) {
  const { d } = useApp()
  const bal = fundBalance(d, f.id)
  const target = num(f.target)
  const owner = d.members.find(m => m.id === f.owner_id)
  const people = f.kind === 'shared' ? d.members.filter(m => (f.members || []).includes(m.id)) : owner ? [owner] : []
  return (
    <button className="card fund-card" onClick={onOpen}>
      <div className="row gap">
        <span className="emoji big">{f.emoji}</span>
        <div className="grow">
          <b>{f.name}</b>
          <div className="avatars">{people.map(m => <Avatar key={m.id} m={m} size={22} />)}</div>
        </div>
        <Money v={bal} className="big" />
      </div>
      {target > 0 && (<>
        <Progress pct={(bal / target) * 100} warn={101} />
        <div className="row between small muted">
          <span>{Math.round((bal / target) * 100)}% מהיעד</span>
          <span>יעד {ils(target)}{f.deadline ? ` עד ${new Date(f.deadline).toLocaleDateString('he-IL')}` : ''}</span>
        </div>
      </>)}
    </button>
  )
}

function FundDetails({ f, onClose, onEdit }) {
  const { d, me, act, month } = useApp()
  const [mode, setMode] = useState(null)
  const [amount, setAmount] = useState('')
  const [source, setSource] = useState('me')
  const [note, setNote] = useState('')
  const bal = fundBalance(d, f.id)
  const mine = memberMonth(d, me.id, month)
  const tx = d.fund_tx.filter(t => t.fund_id === f.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const target = num(f.target)
  const canDeposit = f.owner_id === me.id || (f.members || []).includes(me.id) || isParent(me)
  const deadlineMonths = f.deadline ? Math.max(1, Math.round((new Date(f.deadline) - new Date()) / (30.4 * 864e5))) : null
  const perMonth = target > bal && deadlineMonths ? (target - bal) / deadlineMonths : null

  async function submit(e) {
    e.preventDefault()
    const a = num(amount); if (!a) return
    const row = mode === 'withdraw'
      ? { fund_id: f.id, amount: -a, type: 'withdraw', source_member: null, member_id: me.id, month: monthKey(), note: note || null }
      : { fund_id: f.id, amount: a, type: 'deposit', source_member: source === 'me' ? me.id : null, member_id: me.id, month: monthKey(), note: note || null }
    await act(() => api.insert('fund_tx', row), mode === 'withdraw' ? 'המשיכה נרשמה' : 'הכסף הופקד')
    setMode(null); setAmount(''); setNote('')
  }

  return (
    <Modal title={`${f.emoji} ${f.name}`} onClose={onClose}>
      <div className="stack">
        <div className="big-money center">{ils(bal)}</div>
        {target > 0 && <Progress pct={(bal / target) * 100} warn={101} />}
        {perMonth && <p className="note">כדי להגיע ליעד בזמן צריך להפקיד בערך {ils(perMonth)} בחודש.</p>}
        {!mode && (
          <div className="row gap">
            {canDeposit && <button className="btn primary grow" onClick={() => setMode('deposit')}>הפקדה</button>}
            {isAdmin(me) && <button className="btn grow" onClick={() => setMode('withdraw')}>משיכה</button>}
            {isAdmin(me) && <button className="btn grow" onClick={onEdit}>עריכה</button>}
          </div>
        )}
        {mode && (
          <form className="card stack" onSubmit={submit}>
            <Field label={mode === 'withdraw' ? 'כמה למשוך' : 'כמה להפקיד'}><MoneyInput value={amount} onChange={setAmount} autoFocus required /></Field>
            {mode === 'deposit' && isParent(me) && (
              <div className="field"><span className="field-label">מאיפה הכסף</span>
                <Chips options={[{ value: 'me', label: 'מהתקציב שלי' }, { value: 'family', label: 'מהכנסות הבית' }]} value={source} onChange={setSource} /></div>
            )}
            {mode === 'deposit' && source === 'me' && <p className="muted small">יורד מהתקציב שלך החודש (נשאר לך {ils(mine.left)}).</p>}
            <Field label="הערה (לא חובה)"><input value={note} onChange={e => setNote(e.target.value)} /></Field>
            <div className="row gap"><button className="btn primary grow">אישור</button><button type="button" className="btn" onClick={() => setMode(null)}>ביטול</button></div>
          </form>
        )}
        <h3>היסטוריה</h3>
        {tx.length === 0 ? <Empty>עוד אין תנועות</Empty> : tx.map(t => (
          <div key={t.id} className="row between tx-line">
            <div>
              <b>{TX_NAMES[t.type]}</b>
              <div className="muted small">{monthName(t.month)} · {t.note || ''} {t.source_member ? `· מהתקציב של ${memberName(d, t.source_member)}` : ''}</div>
            </div>
            <span className={num(t.amount) < 0 ? 'neg money' : 'pos money'}>{num(t.amount) > 0 ? '+' : ''}{ils(t.amount)}</span>
          </div>
        ))}
      </div>
    </Modal>
  )
}

export function FundForm({ fund, onClose }) {
  const { d, act } = useApp()
  const [name, setName] = useState(fund.name || '')
  const [emoji, setEmoji] = useState(fund.emoji || '🎯')
  const [kind, setKind] = useState(fund.kind || 'shared')
  const [owner, setOwner] = useState(fund.owner_id || d.members[0]?.id)
  const [members, setMembers] = useState(fund.members || d.members.map(m => m.id))
  const [target, setTarget] = useState(fund.target ? String(fund.target) : '')
  const [deadline, setDeadline] = useState(fund.deadline || '')
  const EMOJIS = ['🎯', '🏖️', '✈️', '⛺', '🎮', '🚲', '🚗', '🏠', '🎁', '💻', '🐷', '🎓']

  async function save(e) {
    e.preventDefault()
    const row = { name: name.trim(), emoji, kind, owner_id: kind === 'personal' ? owner : null, members: kind === 'shared' ? members : [], target: num(target), deadline: deadline || null }
    await act(() => (fund.id ? api.update('funds', fund.id, row) : api.insert('funds', row)), 'הקופה נשמרה')
    onClose()
  }
  const toggle = id => setMembers(members.includes(id) ? members.filter(x => x !== id) : [...members, id])

  return (
    <Modal title={fund.id ? 'עריכת קופה' : 'קופה חדשה'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="שם הקופה"><input required value={name} onChange={e => setName(e.target.value)} placeholder="חופשה משפחתית, טיול אבא ובן…" /></Field>
        <div className="field"><span className="field-label">סמל</span>
          <div className="chips">{EMOJIS.map(x => <button type="button" key={x} className={'chip emoji-chip' + (emoji === x ? ' on' : '')} onClick={() => setEmoji(x)}>{x}</button>)}</div></div>
        <div className="field"><span className="field-label">סוג</span>
          <Chips options={[{ value: 'shared', label: 'משותפת' }, { value: 'personal', label: 'אישית' }]} value={kind} onChange={setKind} /></div>
        {kind === 'personal' ? (
          <div className="field"><span className="field-label">של מי</span>
            <Chips options={d.members.map(m => ({ value: m.id, label: m.name }))} value={owner} onChange={setOwner} /></div>
        ) : (
          <div className="field"><span className="field-label">משתתפים (רואים ויכולים להפקיד)</span>
            <div className="chips">{d.members.map(m => <button type="button" key={m.id} className={'chip' + (members.includes(m.id) ? ' on' : '')} onClick={() => toggle(m.id)}>{m.name}</button>)}</div></div>
        )}
        <Field label="סכום יעד (לא חובה)"><MoneyInput value={target} onChange={setTarget} /></Field>
        <Field label="תאריך יעד (לא חובה)"><input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} /></Field>
        <button className="btn primary wide">שמירה</button>
        {fund.id && <button type="button" className="btn danger wide" onClick={() => { if (confirm('למחוק את הקופה וכל התנועות שלה?')) act(() => api.remove('funds', fund.id), 'הקופה נמחקה').then(onClose) }}>מחיקת הקופה</button>}
      </form>
    </Modal>
  )
}
