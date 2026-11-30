import { useState } from 'react'
import { useApp, Modal, Field, Empty, Chips, Avatar } from '../ui.jsx'
import { api } from '../store.js'
import { isParent, choreCompletion, periodKey, RECURRENCE, curMonth as monthKey, ils, settingsOf, householdMonth, num, memberName, isShared, choreFor } from '../logic.js'
import { approveCompletion, parentDid, reopenChore } from '../actions.js'

export function ChoreRow({ chore, showWho }) {
  const { d, me, act } = useApp()
  const comp = choreCompletion(d, chore)
  const reward = d.rewards.find(r => r.id === chore.reward_id)
  const shared = isShared(chore)
  // A shared chore can only be marked by one of its kids; the first one to mark it takes it.
  const canMark = shared ? (chore.assignees || []).includes(me.id) : (chore.assigned_to === me.id || isParent(me))
  const who = d.members.find(m => m.id === (shared ? comp?.member_id : chore.assigned_to))
  const sharedNames = shared ? (chore.assignees || []).map(id => memberName(d, id)).join(', ') : ''

  function done() {
    return act(() => api.insert('completions', { chore_id: chore.id, member_id: shared ? me.id : chore.assigned_to, period: periodKey(chore), status: 'pending', month: monthKey() }),
      isParent(me) && !shared ? 'סומן כבוצע' : 'מעולה! ההורים יקבלו בקשה לאשר')
      .catch(() => {})
  }
  function undo() { return act(() => api.remove('completions', comp.id)) }

  let status
  const iDid = () => act(() => parentDid(d, me, chore), reward ? `נרשם. ${ils(reward.amount)} יצאו מקופת הפרסים` : 'נרשם שההורים עשו')
  if (!comp) status = (
    <span className="row gap wrap end">
      {canMark && <button className="btn small primary" onClick={done}>בוצע ✓</button>}
      {!canMark && !isParent(me) && <span className="pill">לביצוע</span>}
      {isParent(me) && <button className="btn small" onClick={iDid} title="ההורים עשו את המטלה במקום הילדים">🙋 אני עשיתי</button>}
    </span>
  )
  else if (comp.destination === 'forfeit') status = <span className="pill bad">{memberName(d, comp.member_id)} עשה/תה{num(comp.reward_amount) ? ` · ${ils(comp.reward_amount)} הלכו` : ''}</span>
  else if (shared && comp.member_id !== me.id && !isParent(me)) status = <span className="pill">{memberName(d, comp.member_id)} כבר ביצע/ה</span>
  else if (comp.status === 'pending') status = (
    <span className="row gap">
      <span className="pill warn">ממתין לאישור</span>
      {comp.member_id === me.id && <button className="link small" onClick={undo}>ביטול</button>}
    </span>
  )
  else if (comp.status === 'approved') status = <span className="pill ok">אושר{num(comp.reward_amount) ? ` +${ils(comp.reward_amount)}` : ''}</span>
  else status = <span className="row gap"><span className="pill bad">לא אושר</span>{canMark && <button className="link small" onClick={undo}>לנסות שוב</button>}</span>

  if (comp && isParent(me)) status = (
    <span className="row gap wrap end">{status}
      <button className="link small" onClick={() => act(() => reopenChore(d, me, comp), 'המטלה הוחזרה לביצוע')}>↩ החזרה</button>
    </span>
  )

  return (
    <div className="chore-line">
      {showWho && (who ? <Avatar m={who} size={28} /> : <span className="avatar" style={{ background: 'var(--brand-soft)', width: 28, height: 28, fontSize: 14 }}>🏁</span>)}
      <div className="grow">
        <b>{chore.title}</b>
        <div className="muted small">{shared && '🏁 כל הקודם זוכה · '}{RECURRENCE[chore.recurrence]}{reward ? ` · פרס: ${reward.title}` : ''}{shared ? ` · ${sharedNames}${comp ? ` · בוצע ע"י ${memberName(d, comp.member_id)}` : ''}` : showWho && who ? ` · ${who.name}` : ''}</div>
      </div>
      {status}
    </div>
  )
}

export function Approvals() {
  const { d, me, act } = useApp()
  const pending = d.completions.filter(c => c.status === 'pending')
  const [choice, setChoice] = useState({})
  const [pool, setPool] = useState(false)
  if (!pending.length) return null
  const h = householdMonth(d, monthKey())
  const poolLeft = h.rewardPool - h.rewardsUsed

  return (
    <section className="card callout">
      <h2>מחכה לאישור שלך ({pending.length})</h2>
      <button className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => setPool(true)}>נשאר בקופת הפרסים החודש: {ils(poolLeft)} · פירוט</button>
      {pool && <RewardPoolModal onClose={() => setPool(false)} />}
      {pending.map(c => {
        const chore = d.chores.find(x => x.id === c.chore_id)
        const def = d.rewards.find(r => r.id === chore?.reward_id)
        const sel = choice[c.id] ?? def?.id ?? ''
        const reward = d.rewards.find(r => r.id === sel)
        const over = reward && num(reward.amount) > poolLeft
        return (
          <div key={c.id} className="approval">
            <div className="row gap"><Avatar m={d.members.find(m => m.id === c.member_id)} size={28} />
              <span><b>{memberName(d, c.member_id)}</b> סיים/ה: {chore?.title || 'מטלה'}</span></div>
            <div className="row gap wrap">
              <span className="small">לאשר את הפרס?</span>
              <select value={sel} onChange={e => setChoice({ ...choice, [c.id]: e.target.value })}>
                <option value="">בלי פרס</option>
                {d.rewards.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </div>
            {over && <p className="alert warn small">הפרס גדול ממה שנשאר בקופת הפרסים.</p>}
            <div className="row gap">
              <button className="btn small primary" onClick={() => act(() => approveCompletion(d, me, c, reward), reward ? `אושר! ${reward.title}` : 'אושר')}>אישור</button>
              <button className="btn small" onClick={() => act(() => api.remove('completions', c.id), 'לא אושר. המטלה חזרה להיות פתוחה')}>לא בוצע ↩</button>
            </div>
          </div>
        )
      })}
    </section>
  )
}

// Rewards the kids missed because a parent did their chore.
// Where this month's reward pool went: every payout and every amount a parent's "I did it" removed.
export function RewardPoolModal({ onClose }) {
  const { d, month } = useApp()
  const h = householdMonth(d, month)
  const rows = d.completions.filter(c => c.status === 'approved' && c.month === month && num(c.reward_amount) > 0)
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
  const DEST = { savings: 'לחיסכון', budget: 'לתקציב', forfeit: 'ההורים עשו, ירד מהקופה' }
  return (
    <Modal title="פירוט קופת הפרסים" onClose={onClose}>
      <div className="stack">
        <div className="grid2">
          <div className="stat"><span className="muted small">תקציב פרסים לחודש</span><b>{ils(h.rewardPool)}</b></div>
          <div className="stat accent"><span className="muted small">נשאר</span><b className={h.rewardPool - h.rewardsUsed < 0 ? 'neg' : ''}>{ils(h.rewardPool - h.rewardsUsed)}</b></div>
        </div>
        <div className="row between"><span>ירד עד עכשיו</span><b className="money">{ils(h.rewardsUsed)}</b></div>
        {rows.length === 0 ? <Empty>עוד לא חולקו פרסים החודש</Empty> : rows.map(c => {
          const chore = d.chores.find(x => x.id === c.chore_id)
          return (
            <div key={c.id} className="row between line">
              <span>{chore?.title || 'מטלה'}<div className="muted small">{memberName(d, c.member_id)} · {DEST[c.destination] || ''} · {new Date(c.created_at).toLocaleDateString('he-IL')}</div></span>
              <span className={'money' + (c.destination === 'forfeit' ? ' neg' : '')}>-{ils(c.reward_amount)}</span>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

export function MissedRewards() {
  const { d, me, month, act } = useApp()
  const list = d.completions.filter(c => c.destination === 'forfeit' && c.month === month)
    .map(c => ({ c, chore: d.chores.find(x => x.id === c.chore_id) }))
    .filter(({ chore }) => isParent(me) || (chore && choreFor(chore, me.id)))
  if (!list.length) return null
  const total = list.reduce((a, { c }) => a + num(c.reward_amount), 0)
  return (
    <section className="card missed">
      <div className="row between"><h2>💸 {isParent(me) ? 'פרסים שהילדים פספסו' : 'פרסים שפספסת'} החודש</h2><b className="neg money">{ils(total)}</b></div>
      {!isParent(me) && <p className="small">את המטלות האלה ההורים עשו במקומך. בפעם הבאה הכסף יכול להיות שלך! 💪</p>}
      {list.map(({ c, chore }) => (
        <div key={c.id} className="row between line">
          <span>{chore?.title || 'מטלה'}<div className="muted small">{memberName(d, c.member_id)} עשה/תה את זה</div></span>
          <span className="row gap">
            <span className="money neg">{ils(c.reward_amount)}</span>
            {isParent(me) && <button className="btn small" onClick={() => act(() => reopenChore(d, me, c), 'המטלה הוחזרה והכסף חזר לקופת הפרסים')}>↩ החזרה</button>}
          </span>
        </div>
      ))}
    </section>
  )
}

export default function Chores() {
  const { d, me, act } = useApp()
  const [view, setView] = useState(isParent(me) ? 'all' : 'mine')
  const [editing, setEditing] = useState(null)
  const parent = isParent(me)
  const active = d.chores.filter(c => c.active !== false)
  const mine = active.filter(c => choreFor(c, me.id))
  const shown = view === 'mine' ? mine : active
  const canSeeAll = active.some(c => !choreFor(c, me.id))

  return (
    <div className="stack">
      {parent && <Approvals />}
      <MissedRewards />
      <div className="row between">
        {canSeeAll ? <Chips options={[{ value: 'mine', label: 'שלי' }, { value: 'all', label: 'כל המשפחה' }]} value={view} onChange={setView} /> : <h2>המטלות שלי</h2>}
        {parent && <button className="btn primary small" onClick={() => setEditing({})}>＋ מטלה</button>}
      </div>
      <section className="card">
        {shown.length === 0 ? <Empty>{view === 'mine' ? 'אין לך מטלות כרגע 🎉' : 'עוד לא הוגדרו מטלות'}</Empty>
          : shown.map(c => (
            <div key={c.id} className="chore-wrap">
              <ChoreRow chore={c} showWho={view === 'all'} />
              {parent && <button className="link small" onClick={() => setEditing(c)}>עריכה</button>}
            </div>
          ))}
      </section>
      {parent && d.chores.some(c => c.active === false) && (
        <details className="card">
          <summary><b>מטלות שהוסרו ({d.chores.filter(c => c.active === false).length})</b></summary>
          {d.chores.filter(c => c.active === false).map(c => (
            <div key={c.id} className="row between line">
              <span>{c.title}<div className="muted small">{isShared(c) ? (c.assignees || []).map(id => memberName(d, id)).join(', ') : memberName(d, c.assigned_to)}</div></span>
              <button className="btn small" onClick={() => act(() => api.update('chores', c.id, { active: true }), 'המטלה חזרה לרשימה')}>↩ להחזיר</button>
            </div>
          ))}
        </details>
      )}
      {parent && <RewardsInfo />}
      {editing && <ChoreForm chore={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function RewardsInfo() {
  const { d, go, me, month } = useApp()
  const s = settingsOf(d)
  const [pool, setPool] = useState(false)
  const h = householdMonth(d, month)
  return (
    <section className="card">
      <h2>מאגר הפרסים</h2>
      <p className="muted small">תקציב פרסים חודשי: {ils(s.reward_pool)}. פרס "לחיסכון" נכנס לקופה האישית של הילד, פרס "לתקציב" מגדיל את התקציב החודשי שלו.</p>
      {d.rewards.map(r => <div key={r.id} className="row between"><span>🎁 {r.title}</span><span className="muted small">{r.destination === 'savings' ? 'לחיסכון' : 'לתקציב'}</span></div>)}
      <button className="btn" onClick={() => setPool(true)}>פירוט הקופה החודש: ירד {ils(h.rewardsUsed)}, נשאר {ils(h.rewardPool - h.rewardsUsed)}</button>
      {pool && <RewardPoolModal onClose={() => setPool(false)} />}
      {me.role === 'admin' && <button className="link" onClick={() => go('manage')}>עריכת פרסים בניהול</button>}
    </section>
  )
}

function ChoreForm({ chore, onClose }) {
  const { d, me, act } = useApp()
  const [newAmount, setNewAmount] = useState('')
  const [newDest, setNewDest] = useState('savings')
  const [title, setTitle] = useState(chore.title || '')
  const [assigned, setAssigned] = useState(chore.assigned_to || d.members.find(m => m.role === 'child')?.id || d.members[0]?.id)
  const [shared, setShared] = useState(isShared(chore))
  const [many, setMany] = useState(chore.assignees?.length ? chore.assignees : d.members.filter(m => m.role === 'child').map(m => m.id))
  const toggle = id => setMany(many.includes(id) ? many.filter(x => x !== id) : [...many, id])
  const [rec, setRec] = useState(chore.recurrence || 'daily')
  const [reward, setReward] = useState(chore.reward_id || (d.rewards.length ? '' : (me.role === 'admin' ? 'new' : '')))

  async function save(e) {
    e.preventDefault()
    if (shared && !many.length) return
    await act(async () => {
      let rewardId = reward && reward !== 'new' ? reward : null
      if (reward === 'new' && num(newAmount) > 0) {
        const a = num(newAmount)
        const existing = d.rewards.find(r => num(r.amount) === a && r.destination === newDest)
        rewardId = existing ? existing.id : (await api.insert('rewards', { title: `${a} ₪ ${newDest === 'savings' ? 'לחיסכון' : 'לתקציב'}`, amount: a, destination: newDest })).id
      }
      const row = shared
        ? { title: title.trim(), assigned_to: null, assignees: many, recurrence: rec, reward_id: rewardId, active: true }
        : { title: title.trim(), assigned_to: assigned, assignees: [], recurrence: rec, reward_id: rewardId, active: true }
      return chore.id ? api.update('chores', chore.id, row) : api.insert('chores', row)
    }, 'המטלה נשמרה')
    onClose()
  }
  return (
    <Modal title={chore.id ? 'עריכת מטלה' : 'מטלה חדשה'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="מה צריך לעשות"><input required value={title} onChange={e => setTitle(e.target.value)} placeholder="לסדר את החדר" /></Field>
        <div className="field"><span className="field-label">למי</span>
          <Chips options={[{ value: 'one', label: 'לאחד' }, { value: 'shared', label: '🏁 לכמה, כל הקודם זוכה' }]} value={shared ? 'shared' : 'one'} onChange={v => setShared(v === 'shared')} />
          {shared
            ? <><div className="chips">{d.members.map(m => <button type="button" key={m.id} className={'chip' + (many.includes(m.id) ? ' on' : '')} onClick={() => toggle(m.id)}>{m.name}</button>)}</div>
                <span className="hint">המטלה מופיעה לכל מי שסימנת. הראשון שמסמן "בוצע" לוקח אותה, והיא נסגרת לשאר.</span></>
            : <Chips options={d.members.map(m => ({ value: m.id, label: m.name }))} value={assigned} onChange={setAssigned} />}
        </div>
        <div className="field"><span className="field-label">תדירות</span>
          <Chips options={Object.entries(RECURRENCE).map(([value, label]) => ({ value, label }))} value={rec} onChange={setRec} /></div>
        <Field label="פרס על ביצוע">
          <select value={reward} onChange={e => setReward(e.target.value)}>
            <option value="">בלי פרס</option>
            {d.rewards.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
            {me.role === 'admin' && <option value="new">＋ פרס חדש…</option>}
          </select>
        </Field>
        {reward === 'new' && (
          <div className="card perm stack">
            <Field label="סכום הפרס (₪)"><input type="number" inputMode="decimal" min="0" value={newAmount} onChange={e => setNewAmount(e.target.value)} placeholder="10" /></Field>
            <Chips options={[{ value: 'savings', label: 'נכנס לחיסכון שלו' }, { value: 'budget', label: 'מוסיף לתקציב החודשי' }]} value={newDest} onChange={setNewDest} />
          </div>
        )}
        <button className="btn primary wide">שמירה</button>
        {chore.id && <button type="button" className="btn danger wide" onClick={() => act(() => api.update('chores', chore.id, { active: false }), 'המטלה הוסרה').then(onClose)}>הסרת המטלה</button>}
      </form>
    </Modal>
  )
}
