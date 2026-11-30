import { useState } from 'react'
import { useApp, Progress, Money, Avatar, Empty } from '../ui.jsx'
import { memberMonth, householdMonth, visibleMembers, canSeeHousehold, canSeeIncomes, settingsOf, isParent, isAdmin,
  fundBalance, prevMonth, monthName, ils, num, choreCompletion, categoryOf, memberName } from '../logic.js'
import { Approvals, ChoreRow } from './Chores.jsx'
import { CloseMonth } from './Manage.jsx'

export default function Home() {
  const { d, me, month, go } = useApp()
  const [closing, setClosing] = useState(null)
  const s = settingsOf(d)
  const warn = num(s.alert_pct) || 80
  const mine = memberMonth(d, me.id, month)
  const others = visibleMembers(me, d.members).filter(m => m.id !== me.id)
  const myChores = d.chores.filter(c => c.active !== false && c.assigned_to === me.id)
    .filter(c => !(c.recurrence === 'once' && choreCompletion(d, c)?.status === 'approved'))
  const myFunds = d.funds.filter(f => f.owner_id === me.id || (f.members || []).includes(me.id))
  const pm = prevMonth(month)
  const needsClose = isAdmin(me) && !d.month_closes.some(c => c.month === pm && !c.member_id)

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

      {canSeeHousehold(me) && <HouseholdCard />}
      {canSeeHousehold(me) && <FixedCard />}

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
  const fixedExp = d.expenses.filter(e => e.fixed_id && e.month === month)
  const fixedPosted = fixedExp.reduce((a, e) => a + num(e.amount), 0)
  const fixedPostedHome = fixedExp.filter(e => !e.member_id).reduce((a, e) => a + num(e.amount), 0)
  return (
    <section className="card">
      <h2>תמונת מצב של הבית</h2>
      <div className="grid2">
        {canSeeIncomes(me) && <Stat label="הכנסות החודש" v={h.income} />}
        <Stat label="תקציבים לבני המשפחה" v={h.memberBudgets} />
        <Stat label="הוצאות קבועות" v={fixedPosted} sub={fixedPosted < h.fixedPlanned ? `מתוך ${ils(h.fixedPlanned)} החודש` : null} />
        <Stat label="הוצאות בית אחרות" v={h.householdExp - fixedPostedHome} />
        <Stat label="קופת פרסים" v={h.rewardPool - h.rewardsUsed} sub={`מתוך ${ils(h.rewardPool)}`} />
        {canSeeIncomes(me) && <Stat label="פנוי כרגע" v={h.free} accent />}
        {canSeeIncomes(me) && <Stat label="צפי פנוי לסוף החודש" v={h.plannedFree - Math.max(0, h.householdExp - h.fixedPlanned)} />}
      </div>
    </section>
  )
}

function FixedCard() {
  const { d, me, month, go } = useApp()
  const list = d.fixed_expenses.filter(f => f.active !== false).sort((a, b) => num(a.day) - num(b.day))
  if (!list.length) return null
  const posted = f => d.expenses.some(e => e.fixed_id === f.id && e.month === month)
  const total = list.reduce((a, f) => a + num(f.amount), 0)
  return (
    <section className="card">
      <div className="row between"><h2>הוצאות קבועות החודש</h2>{isAdmin(me) && <button className="link" onClick={() => go('manage')}>עריכה</button>}</div>
      {list.map(f => (
        <div key={f.id} className="row between line">
          <span>{categoryOf(d, f.category_id).icon} {f.title}<div className="muted small">{posted(f) ? '✓ נרשם' : `יירשם ב-${f.day} לחודש`}{f.member_id ? ` · ${memberName(d, f.member_id)}` : ''}</div></span>
          <Money v={f.amount} />
        </div>
      ))}
      <div className="row between split-total"><span>סה"כ</span><Money v={total} /></div>
    </section>
  )
}

function Stat({ label, v, sub, accent }) {
  return (
    <div className={'stat' + (accent ? ' accent' : '')}>
      <span className="muted small">{label}</span>
      <b className={num(v) < 0 ? 'neg' : ''}>{ils(v)}</b>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}
