import { useState } from 'react'
import { useApp, Progress, Money, Avatar, Empty } from '../ui.jsx'
import { memberMonth, householdMonth, visibleMembers, canSeeHousehold, canSeeFixed, canSeeIncomes, settingsOf, isParent, isAdmin,
  fundBalance, prevMonth, monthName, ils, num, choreCompletion, categoryOf, memberName, choreFor, envelopeMonth } from '../logic.js'
import { Approvals, ChoreRow, MissedRewards, RewardPoolModal } from './Chores.jsx'
import { ExpenseForm } from './Expenses.jsx'
import { CloseMonth, FixedForm } from './Manage.jsx'
import { Modal, MoneyInput, PlanDiff } from '../ui.jsx'
import { api } from '../store.js'
import { dateStr, START_MONTH } from '../logic.js'

export default function Home() {
  const { d, me, month, go } = useApp()
  const [closing, setClosing] = useState(null)
  const s = settingsOf(d)
  const warn = num(s.alert_pct) || 80
  const mine = memberMonth(d, me.id, month)
  const others = visibleMembers(me, d.members).filter(m => m.id !== me.id)
  const myChores = d.chores.filter(c => c.active !== false && choreFor(c, me.id))
    .filter(c => !(c.recurrence === 'once' && choreCompletion(d, c)?.status === 'approved'))
  const myFunds = d.funds.filter(f => f.owner_id === me.id || (f.members || []).includes(me.id))
  const pm = prevMonth(month)
  const needsClose = isAdmin(me) && (!START_MONTH || pm >= START_MONTH) && !d.month_closes.some(c => c.month === pm && !c.member_id)

  return (
    <div className="stack">
      <h1 className="hello">שלום {me.name} 👋 <small>{monthName(month)}</small></h1>

      {needsClose && (
        <div className="card callout">
          <b>חודש {monthName(pm)} הסתיים.</b> אפשר להעביר את היתרות לחיסכון.
          <button className="btn primary" onClick={() => setClosing(pm)}>סגירת חודש</button>
        </div>
      )}
      {closing && <CloseMonth month={closing} onClose={() => setClosing(null)} />}

      {(mine.available > 0 || mine.spent > 0) && (
        <section className="card budget-card">
          <div className="row between">
            <span className="muted">נשאר לך החודש</span>
            <span className="muted">{Math.round(mine.pct)}% נוצל</span>
          </div>
          <div className={'big-money' + (mine.left < 0 ? ' neg' : '')}>{ils(mine.left)}</div>
          <Progress pct={mine.pct} warn={warn} />
          <div className="row between small muted">
            <span>הוצאת {ils(mine.spent)}</span>
            <span>מתוך {ils(mine.available)}{mine.rewards > 0 && ` (כולל ${ils(mine.rewards)} פרסים)`}</span>
          </div>
          {mine.pct >= 100 ? <p className="alert bad">התקציב החודשי נגמר.</p>
            : mine.pct >= warn ? <p className="alert warn">שים לב: מתקרבים לסוף התקציב.</p> : null}
        </section>
      )}

      {isParent(me) && <Approvals />}

      {!isParent(me) && <MissedRewards />}
      {myChores.length > 0 && (
        <section className="card">
          <div className="row between"><h2>המטלות שלי</h2><button className="link" onClick={() => go('chores')}>הכול</button></div>
          {myChores.map(c => <ChoreRow key={c.id} chore={c} />)}
        </section>
      )}

      {others.length > 0 && (
        <section className="card">
          <h2>בני המשפחה</h2>
          {others.map(m => {
            const mm = memberMonth(d, m.id, month)
            return (
              <div key={m.id} className="member-line">
                <Avatar m={m} />
                <div className="grow">
                  <div className="row between"><b>{m.name}</b><span className={mm.left < 0 ? 'neg' : ''}>נשאר {ils(mm.left)}</span></div>
                  <Progress pct={mm.pct} warn={warn} />
                </div>
              </div>
            )
          })}
        </section>
      )}

      <EnvelopesCard />
      {canSeeHousehold(me) && <HouseholdCard />}
      {canSeeFixed(me) && <FixedCard />}

      <section className="card">
        <div className="row between"><h2>הקופות שלי</h2><button className="link" onClick={() => go('funds')}>הכול</button></div>
        {myFunds.length === 0 ? <Empty>עוד אין קופות</Empty> : myFunds.map(f => {
          const bal = fundBalance(d, f.id)
          return (
            <div key={f.id} className="fund-line">
              <span className="emoji">{f.emoji}</span>
              <div className="grow">
                <div className="row between"><b>{f.name}</b><Money v={bal} /></div>
                {num(f.target) > 0 && <Progress pct={(bal / f.target) * 100} warn={101} />}
              </div>
            </div>
          )
        })}
      </section>
      {!canSeeIncomes(me) && null}
    </div>
  )
}

function HouseholdCard() {
  const { d, me, month } = useApp()
  const h = householdMonth(d, month)
  const [openFixed, setOpenFixed] = useState(false)
  const [openPool, setOpenPool] = useState(false)
  const fixedExp = d.expenses.filter(e => e.fixed_id && e.month === month)
  const fixedPosted = fixedExp.reduce((a, e) => a + num(e.amount), 0)
  return (
    <section className="card">
      <h2>תמונת מצב של הבית</h2>
      <div className="grid2">
        {canSeeIncomes(me) && <Stat label="הכנסות החודש" v={h.income} />}
        <Stat label="תקציבים לבני המשפחה" v={h.memberBudgets} />
        {canSeeFixed(me) && <Stat label="הוצאות קבועות" v={fixedPosted + h.envBudget} sub={h.envBudget ? 'כולל תקציבים משותפים · פירוט' : 'לחיצה לפירוט ועריכה'} onClick={() => setOpenFixed(true)} />}
        <Stat label="הוצאות בית אחרות" v={h.otherHomeExp} />
        <Stat label="קופת פרסים (נשאר)" v={h.rewardPool - h.rewardsUsed} sub={`ירד ${ils(h.rewardsUsed)} מתוך ${ils(h.rewardPool)} · פירוט`} onClick={() => setOpenPool(true)} />
        {canSeeIncomes(me) && <Stat label="פנוי כרגע" v={h.free} accent />}
        {canSeeIncomes(me) && <Stat label="צפי פנוי לסוף החודש" v={h.forecastFree} sub={h.fixedExpected !== h.fixedPlanned ? `לפי מה שיצא בפועל בהוצאות הקבועות` : undefined} />}
      </div>
      {openFixed && <FixedMonthModal onClose={() => setOpenFixed(false)} />}
      {openPool && <RewardPoolModal onClose={() => setOpenPool(false)} />}
    </section>
  )
}

// This month's fixed charges: change the amount or skip it for this month only, or edit the recurring item.
function FixedMonthModal({ onClose }) {
  const { d, me, month, act } = useApp()
  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null) // fixed id whose amount is being changed
  const [amount, setAmount] = useState('')
  const admin = isAdmin(me)
  const list = d.fixed_expenses.filter(f => f.active !== false).sort((a, b) => num(a.day) - num(b.day))
  const charge = f => d.expenses.find(e => e.fixed_id === f.id && e.month === month)
  const [y, m] = month.split('-').map(Number)
  const dateFor = f => dateStr(new Date(y, m - 1, Math.min(28, num(f.day) || 1)))

  function setThisMonth(f, value, note) {
    const c = charge(f)
    if (c) return act(() => api.update('expenses', c.id, { amount: value, note: note || f.title }), 'עודכן לחודש הזה')
    return act(() => api.insert('expenses', { member_id: f.member_id || null, amount: value, category_id: f.category_id, date: dateFor(f), month, note: note || f.title, fixed_id: f.id, created_by: me.id }), 'עודכן לחודש הזה')
  }

  const envs = (d.envelopes || []).filter(v => v.active !== false)
  const total = list.reduce((a, f) => { const c = charge(f); return a + num(c ? c.amount : f.amount) }, 0) + envs.reduce((a, v) => a + num(v.amount), 0)
  return (
    <Modal title={`הוצאות קבועות · ${monthName(month)}`} onClose={onClose}>
      <div className="stack">
        {list.length === 0 && <p className="muted">עוד אין הוצאות קבועות.</p>}
        {list.map(f => {
          const c = charge(f)
          const skipped = c && num(c.amount) === 0
          const changed = c && !skipped && num(c.amount) !== num(f.amount)
          return (
            <div key={f.id} className="card tight">
              <div className="row between">
                <b>{categoryOf(d, f.category_id).icon} {f.title}</b>
                <span className={skipped ? 'muted' : 'money'}>{skipped ? 'בוטל החודש' : ils(c ? c.amount : f.amount)}</span>
              </div>
              <div className="muted small">
                {skipped ? `מתוכנן: ${ils(f.amount)}` : c ? (changed ? `מתוכנן ${ils(f.amount)} · יצא בפועל ${ils(c.amount)}` : '✓ נרשם לפי המתוכנן') : `יירשם ב-${f.day} לחודש`}
                {f.member_id ? ` · ${memberName(d, f.member_id)}` : ''}
              </div>
              {changed && <PlanDiff planned={f.amount} actual={c.amount} />}
              {admin && editing === f.id && (
                <form className="stack" onSubmit={e => { e.preventDefault(); setThisMonth(f, num(amount)).then(() => setEditing(null)) }}>
                  <span className="muted small">כמה יצא בפועל החודש? (מתוכנן: {ils(f.amount)})</span>
                  <div className="row gap">
                  <MoneyInput value={amount} onChange={setAmount} autoFocus />
                  <button className="btn small primary">שמירה</button>
                  <button type="button" className="btn small" onClick={() => setEditing(null)}>ביטול</button>
                  </div>
                </form>
              )}
              {admin && editing !== f.id && (
                <div className="row gap wrap">
                  {skipped
                    ? <button className="btn small" onClick={() => setThisMonth(f, num(f.amount))}>להחזיר לחודש הזה</button>
                    : <>
                      <button className="btn small" onClick={() => { setEditing(f.id); setAmount(String(c ? c.amount : f.amount)) }}>✏️ כמה יצא בפועל</button>
                      <button className="btn small" onClick={() => setThisMonth(f, 0, `${f.title} (בוטל החודש)`)}>לבטל החודש</button>
                    </>}
                  <button className="link small" onClick={() => setForm(f)}>עריכה קבועה</button>
                </div>
              )}
            </div>
          )
        })}
        {envs.length > 0 && <div className="card tight">
          {envs.map(v => { const m = envelopeMonth(d, v.id, month); return (
        <div key={v.id} className="row between line">
          <span>{v.icon} {v.name}<div className="muted small">תקציב משותף · יצא {ils(m.spent)} · {m.left >= 0 ? `נשאר ${ils(m.left)}` : `חריגה ${ils(-m.left)}`}</div></span>
          <Money v={v.amount} />
        </div>) })}
          <span className="muted small">תקציב משותף יורד במהלך החודש. מה שנשאר בסוף החודש עובר לחיסכון, וחריגה מקטינה את החיסכון.</span>
        </div>}
        <div className="row between split-total"><span>סה"כ החודש</span><Money v={total} /></div>
        {admin && <button className="btn primary wide" onClick={() => setForm({})}>＋ הוספת הוצאה קבועה</button>}
        <p className="muted small">"כמה יצא בפועל" ו"לבטל" משנים רק את החודש הזה, והסכום המתוכנן נשאר. "עריכה קבועה" משנה את המתוכנן מכאן והלאה.</p>
      </div>
      {form && <FixedForm f={form} onClose={() => setForm(null)} />}
    </Modal>
  )
}

function EnvelopesCard() {
  const { d, month, me } = useApp()
  const [add, setAdd] = useState(null)
  const envs = (d.envelopes || []).filter(v => v.active !== false)
  if (!envs.length) return null
  const warn = num(settingsOf(d).alert_pct) || 80
  return (
    <section className="card">
      <h2>תקציבים משותפים</h2>
      {envs.map(v => {
        const m = envelopeMonth(d, v.id, month)
        return (
          <div key={v.id} className="env-line">
            <div className="row between"><b>{v.icon} {v.name}</b><span className={m.left < 0 ? 'neg' : ''}>נשאר {ils(m.left)}</span></div>
            <Progress pct={m.pct} warn={warn} />
            <div className="row between small muted">
              <span>יצא {ils(m.spent)} מתוך {ils(m.amount)}</span>
              <button className="link small" onClick={() => setAdd(v.id)}>＋ קנייה</button>
            </div>
          </div>
        )
      })}
      {add && <ExpenseForm envelopeId={add} onClose={() => setAdd(null)} />}
    </section>
  )
}

function FixedCard() {
  const { d, me, month } = useApp()
  const [open, setOpen] = useState(false)
  const list = d.fixed_expenses.filter(f => f.active !== false).sort((a, b) => num(a.day) - num(b.day))
  const envs = (d.envelopes || []).filter(v => v.active !== false)
  if (!list.length && !envs.length) return null
  const actualOf = f => { const c = d.expenses.find(e => e.fixed_id === f.id && e.month === month); return num(c ? c.amount : f.amount) }
  const total = list.reduce((a, f) => a + actualOf(f), 0) + envs.reduce((a, v) => a + num(v.amount), 0)
  return (
    <section className="card">
      <div className="row between"><h2>הוצאות קבועות החודש</h2>{isAdmin(me) && <button className="link" onClick={() => setOpen(true)}>עריכה / כמה יצא</button>}</div>
      {open && <FixedMonthModal onClose={() => setOpen(false)} />}
      {list.map(f => {
        const c = d.expenses.find(e => e.fixed_id === f.id && e.month === month)
        const changed = c && num(c.amount) !== 0 && num(c.amount) !== num(f.amount)
        return (
          <div key={f.id} className={'row between line' + (isAdmin(me) ? ' clickable' : '')} onClick={isAdmin(me) ? () => setOpen(true) : undefined}>
            <span>{categoryOf(d, f.category_id).icon} {f.title}<div className="muted small">{!c ? `יירשם ב-${f.day} לחודש` : num(c.amount) === 0 ? 'בוטל החודש' : changed ? `מתוכנן ${ils(f.amount)}` : '✓ נרשם'}{f.member_id ? ` · ${memberName(d, f.member_id)}` : ''}</div>
              {changed && <PlanDiff planned={f.amount} actual={c.amount} />}</span>
            <Money v={c ? c.amount : f.amount} />
          </div>
        )
      })}
      {envs.map(v => { const m = envelopeMonth(d, v.id, month); return (
        <div key={v.id} className="row between line">
          <span>{v.icon} {v.name}<div className="muted small">תקציב משותף · יצא {ils(m.spent)} · {m.left >= 0 ? `נשאר ${ils(m.left)}` : `חריגה ${ils(-m.left)}`}</div></span>
          <Money v={v.amount} />
        </div>) })}
      <div className="row between split-total"><span>סה"כ</span><Money v={total} /></div>
    </section>
  )
}

function Stat({ label, v, sub, accent, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'stat' + (accent ? ' accent' : '') + (onClick ? ' clickable' : '')} onClick={onClick}>
      <span className="muted small">{label}</span>
      <b className={num(v) < 0 ? 'neg' : ''}>{ils(v)}</b>
      {sub && <span className="muted small">{sub}</span>}
    </Tag>
  )
}
