import { useMemo, useState } from 'react'
import { useApp, Avatar, Chips, Empty } from '../ui.jsx'
import { ils, isParent, canSeeMember } from '../logic.js'
import { PERIODS, periodRange, choreStats, rate } from '../stats.js'

const fmtDay = s => (s ? new Date(s + 'T12:00').toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }) : '')
const pct = v => (v == null ? '—' : `${v}%`)

// One bar for "could have earned": earned, waiting for approval, lost, and still open.
function MoneyBar({ t }) {
  const total = t.potential
  if (!total) return null
  const parts = [
    { k: 'earned', v: t.earned, cls: 'ok', label: 'הרוויח/ה' },
    { k: 'pending', v: t.pendingMoney, cls: 'warn', label: 'ממתין לאישור' },
    { k: 'lost', v: t.lost, cls: 'bad', label: 'הפסיד/ה' },
    { k: 'open', v: t.openMoney, cls: 'open', label: 'עוד אפשר' },
  ].filter(p => p.v > 0)
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="seg-bar" role="img" aria-label={parts.map(p => `${p.label} ${ils(p.v)}`).join(', ')}>
        {parts.map(p => <div key={p.k} className={'seg ' + p.cls} style={{ flexGrow: p.v }} title={`${p.label}: ${ils(p.v)}`} />)}
      </div>
      <div className="legend">
        {parts.map(p => <span key={p.k}><i className={'dot ' + p.cls} />{p.label} <b className="money">{ils(p.v)}</b></span>)}
      </div>
    </div>
  )
}

function Kpis({ t, who }) {
  const r = rate(t)
  return (
    <div className="grid2">
      <div className="stat accent"><span className="muted small">{who ? 'הרווחת' : 'הילדים הרוויחו'}</span><b>{ils(t.earned)}</b></div>
      <div className="stat"><span className="muted small">{who ? 'יכולת להרוויח' : 'יכלו להרוויח'}</span><b>{ils(t.potential)}</b></div>
      <div className="stat"><span className="muted small">כסף שהלך לאיבוד</span><b className={t.lost ? 'neg' : ''}>{ils(t.lost)}</b></div>
      <div className="stat"><span className="muted small">אחוז ביצוע</span><b>{pct(r)}</b></div>
    </div>
  )
}

function SummaryTable({ rows }) {
  return (
    <section className="card">
      <h2>סיכום לפי ילד</h2>
      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr><th>שם</th><th>הרוויח</th><th>יכול היה</th><th>לא בוצעו</th><th>ביצוע</th></tr>
          </thead>
          <tbody>
            {rows.map(({ m, t }) => (
              <tr key={m.id}>
                <td><span className="row gap"><Avatar m={m} size={24} />{m.name}</span></td>
                <td className="money pos">{ils(t.earned)}</td>
                <td className="money">{ils(t.potential)}</td>
                <td className={t.missed + t.parent ? 'neg num' : 'num'}>{t.missed + t.parent}</td>
                <td className="num">{pct(rate(t))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">"לא בוצעו" כולל גם מטלות שההורים עשו במקום הילד.</p>
    </section>
  )
}

function MemberCard({ m, t }) {
  const chores = [...t.chores.values()].sort((a, b) => (b.missed + b.parent) - (a.missed + a.parent) || b.potential - a.potential)
  const worst = chores.find(c => c.missed + c.parent > 0)
  const r = rate(t)
  return (
    <section className="card" id={'stats-' + m.id}>
      <div className="row between">
        <span className="row gap"><Avatar m={m} size={34} /><h2>{m.name}</h2></span>
        {r != null && <span className={'pill ' + (r >= 80 ? 'ok' : r >= 50 ? 'warn' : 'bad')}>{r}% ביצוע</span>}
      </div>
      <div className="row between">
        <span>הרוויח/ה <b className="money pos">{ils(t.earned)}</b></span>
        <span className="muted">מתוך <b className="money">{ils(t.potential)}</b> אפשריים</span>
      </div>
      <MoneyBar t={t} />
      <div className="counts">
        <span>✅ בוצעו <b>{t.done}</b></span>
        <span>❌ לא בוצעו <b>{t.missed}</b></span>
        {t.parent > 0 && <span>🙋 ההורים עשו <b>{t.parent}</b></span>}
        {t.pending > 0 && <span>⏳ ממתינות <b>{t.pending}</b></span>}
        {t.open > 0 && <span>🕒 עוד פתוחות <b>{t.open}</b></span>}
      </div>
      {worst && <p className="note">הכי מפוספסת: <b>{worst.chore.title}</b> ({worst.missed + worst.parent} פעמים, {ils(worst.lost)})</p>}
      <details>
        <summary className="link small">פירוט לפי מטלה ({chores.length})</summary>
        <div className="table-wrap">
          <table className="stats-table">
            <thead><tr><th>מטלה</th><th>בוצע</th><th>לא</th><th>הרוויח</th><th>הפסיד</th></tr></thead>
            <tbody>
              {chores.map(c => (
                <tr key={c.chore.id}>
                  <td>{c.chore.title}{c.chore.active === false && <span className="muted small"> (הוסרה)</span>}</td>
                  <td className="num">{c.done}{c.pending ? <span className="muted small"> +{c.pending}⏳</span> : null}</td>
                  <td className={c.missed + c.parent ? 'num neg' : 'num'}>{c.missed + c.parent}</td>
                  <td className="money">{ils(c.earned)}</td>
                  <td className={'money' + (c.lost ? ' neg' : '')}>{ils(c.lost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

export default function Stats() {
  const { d, me } = useApp()
  const [period, setPeriod] = useState('month')
  const range = useMemo(() => periodRange(period), [period])
  const stats = useMemo(() => choreStats(d, range), [d, range])
  const parent = isParent(me)
  const rows = d.members
    .filter(m => stats.members.has(m.id) && (parent || canSeeMember(me, m.id)))
    .sort((a, b) => (a.role === 'child' ? 0 : 1) - (b.role === 'child' ? 0 : 1))
    .map(m => ({ m, t: stats.members.get(m.id) }))
  const mine = stats.members.get(me.id)
  const headline = parent ? stats.family : mine

  return (
    <div className="stack">
      <h1>📊 נתוני מטלות</h1>
      <Chips options={PERIODS} value={period} onChange={setPeriod} />
      <span className="muted small">{range.from ? `${fmtDay(range.from)} עד ${fmtDay(range.to)}` : `עד ${fmtDay(range.to)}`}</span>

      {rows.length === 0 ? <Empty>אין עדיין מטלות בתקופה הזו</Empty> : (
        <>
          {headline && <Kpis t={headline} who={!parent} />}
          {rows.length > 1 && <SummaryTable rows={rows} />}
          {rows.map(({ m, t }) => <MemberCard key={m.id} m={m} t={t} />)}
          <details className="card">
            <summary><b>איך זה מחושב?</b></summary>
            <ul className="small muted explain">
              <li><b>הרוויח:</b> סכום הפרסים שאושרו על מטלות שבוצעו.</li>
              <li><b>יכול היה להרוויח:</b> הפרס של כל מטלה בכל פעם שהיה צריך לעשות אותה (כל יום במטלה יומית, כל שבוע במטלה שבועית), מהיום שהמטלה נוספה.</li>
              <li><b>לא בוצעו:</b> יום או שבוע שנגמרו בלי שהמטלה סומנה, או שההורים עשו אותה במקום הילד. היום הנוכחי והשבוע הנוכחי עוד לא נחשבים כפספוס.</li>
              <li><b>אחוז ביצוע:</b> כמה מהמטלות שהזמן שלהן עבר בוצעו בפועל.</li>
              <li>מטלה משותפת ("כל הקודם זוכה") שאף אחד לא עשה נחשבת כפספוס לכל מי שהיא הוצעה לו, ולכן בסיכום המשפחתי היא נספרת פעם אחת בלבד.</li>
            </ul>
          </details>
        </>
      )}
    </div>
  )
}
