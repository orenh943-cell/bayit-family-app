import { monthKey, dateStr, prevMonth } from './logic.js'

// Sample family so the app can be explored before connecting a real database.
export function seedDemo(uid) {
  const F = 'demo'
  const now = new Date()
  const m = monthKey(now)
  const day = n => dateStr(new Date(now.getFullYear(), now.getMonth(), Math.min(n, now.getDate())))
  const ts = new Date().toISOString()
  const base = r => ({ id: uid(), family_id: F, created_at: ts, ...r })

  const dad = base({ name: 'אבא', role: 'admin', color: '#2f6f5e', default_budget: 1500, invite_code: null,
    visibility: { members: [], funds: [], chores: 'all', household: true, incomes: true } })
  const mom = base({ name: 'אמא', role: 'parent', color: '#b55a7a', default_budget: 1500, invite_code: 'MOM123',
    visibility: { members: [], funds: [], chores: 'all', household: true, incomes: false } })
  const noa = base({ name: 'נועה', role: 'child', color: '#6a5acd', default_budget: 400, invite_code: 'NOA456',
    visibility: { members: [], funds: [], chores: 'own', household: false, incomes: false } })
  const itay = base({ name: 'איתי', role: 'child', color: '#d9822b', default_budget: 150, invite_code: 'ITY789',
    visibility: { members: [], funds: [], chores: 'own', household: false, incomes: false } })
  mom.visibility.members = [noa.id, itay.id]

  const cat = (name, icon, keywords) => base({ name, icon, keywords })
  const categories = [
    cat('מזון וסופר', '🛒', 'שופרסל,רמי לוי,ויקטורי,יוחננוף,טיב טעם,מגה,סופר,מכולת,אושר עד,חצי חינם,יינות ביתן,קרפור'),
    cat('מסעדות ובילויים', '🍔', 'מסעדה,קפה,פיצה,בורגר,מקדונלד,ארומה,קולנוע,סינמה,וולט,wolt,תן ביס'),
    cat('דלק ותחבורה', '⛽', 'פז,דלק,סונול,דור אלון,ten,yellow,רב קו,רכבת,מונית,gett,חניה,פנגו'),
    cat('בגדים והנעלה', '👕', 'קסטרו,פוקס,זארה,h&m,טרמינל,גולף,רנואר,נעליים'),
    cat('פארם ובריאות', '💊', 'סופר-פארם,סופר פארם,ניו פארם,מכבי,כללית,מאוחדת,לאומית,בית מרקחת'),
    cat('חינוך וחוגים', '📚', 'חוג,ספרים,סטימצקי,צומת ספרים,בית ספר,שיעור'),
    cat('בית וחשבונות', '🏠', 'חשמל,מים,ארנונה,גז,ועד בית,בזק,הוט,פרטנר,סלקום,איקאה,הום סנטר'),
    cat('אחר', '🧾', ''),
  ]
  const [food, fun, fuel, clothes, , edu, home] = categories

  const fixed = [
    base({ title: 'משכנתא', amount: 5200, category_id: home.id, day: 1, member_id: null, active: true }),
    base({ title: 'ארנונה', amount: 650, category_id: home.id, day: 5, member_id: null, active: true }),
    base({ title: 'חשמל', amount: 480, category_id: home.id, day: 10, member_id: null, active: true }),
    base({ title: 'חוג כדורגל - איתי', amount: 260, category_id: edu.id, day: 3, member_id: null, active: true }),
  ]
  const exp = (member, amount, category, d, note, fixedRow) =>
    base({ member_id: member?.id || null, amount, category_id: category.id, date: day(d), month: m, note, receipt: null, fixed_id: fixedRow?.id || null, created_by: (member || dad).id })
  const expenses = [
    exp(null, 5200, home, 1, 'משכנתא', fixed[0]),
    exp(null, 260, edu, 3, 'חוג כדורגל - איתי', fixed[3]),
    exp(null, 1240, food, 2, 'קנייה שבועית שופרסל'),
    exp(dad, 320, fuel, 4, 'דלק'),
    exp(mom, 410, clothes, 6, 'בגדים'),
    exp(noa, 85, fun, 3, 'קולנוע עם חברות'),
    exp(noa, 140, clothes, 8, 'חולצה'),
    exp(itay, 35, fun, 5, 'פיצה'),
  ]

  const r10 = base({ title: '10 ₪ לחיסכון', amount: 10, destination: 'savings' })
  const r20 = base({ title: '20 ₪ לתקציב', amount: 20, destination: 'budget' })
  const r5 = base({ title: '5 ₪ לתקציב', amount: 5, destination: 'budget' })
  const chores = [
    base({ title: 'לסדר את החדר', assigned_to: itay.id, recurrence: 'daily', reward_id: r5.id, active: true }),
    base({ title: 'להוציא את הכלב', assigned_to: noa.id, recurrence: 'daily', reward_id: r5.id, active: true }),
    base({ title: 'לשטוף כלים אחרי ארוחת שישי', assigned_to: noa.id, recurrence: 'weekly', reward_id: r20.id, active: true }),
    base({ title: 'לעזור לשטוף את האוטו', assigned_to: itay.id, recurrence: 'once', reward_id: r10.id, active: true }),
  ]
  const completions = [
    base({ chore_id: chores[3].id, member_id: itay.id, period: 'once', status: 'pending', reward_amount: 0, destination: null, month: m }),
  ]
  // Three weeks of history so the statistics screen has something to show.
  const ago = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)
  for (const c of chores.slice(0, 3)) c.created_at = ago(21).toISOString()
  const did = (chore, kid, date, period, amount, destination = 'budget') => completions.push(base({ chore_id: chore.id, member_id: kid.id,
    period, status: 'approved', reward_amount: amount, destination, month: monthKey(date), created_at: date.toISOString() }))
  for (let n = 1; n <= 21; n++) {
    const date = ago(n)
    if (n % 3 !== 0) did(chores[0], itay, date, dateStr(date), 5)
    if (n % 5 !== 0) did(chores[1], noa, date, dateStr(date), 5)
    else if (n === 10) did(chores[1], dad, date, dateStr(date), 5, 'forfeit')
  }
  for (const n of [7, 14, 21]) {
    const date = ago(n); const sun = new Date(date); sun.setDate(date.getDate() - date.getDay())
    if (n !== 14) did(chores[2], noa, date, 'w' + dateStr(sun), 20)
  }

  const fNoa = base({ name: 'החיסכון של נועה', emoji: '🐷', kind: 'personal', owner_id: noa.id, members: [], target: 1000, deadline: null })
  const fItay = base({ name: 'החיסכון של איתי', emoji: '🐷', kind: 'personal', owner_id: itay.id, members: [], target: 500, deadline: null })
  const fVac = base({ name: 'חופשה משפחתית', emoji: '🏖️', kind: 'shared', owner_id: null, members: [dad.id, mom.id, noa.id, itay.id], target: 12000, deadline: `${now.getFullYear() + 1}-07-15` })
  const fTrip = base({ name: 'טיול אבא ובן', emoji: '⛺', kind: 'shared', owner_id: null, members: [dad.id, itay.id], target: 3000, deadline: null })
  const pm = prevMonth(m)
  const tx = (fund, amount, type, src, note, month = pm) => base({ fund_id: fund.id, amount, type, source_member: src?.id || null, member_id: (src || dad).id, month, note })
  const fund_tx = [
    tx(fNoa, 120, 'leftover', noa, 'יתרה מחודש קודם'),
    tx(fItay, 45, 'leftover', itay, 'יתרה מחודש קודם'),
    tx(fItay, 10, 'reward', null, 'פרס: לעזור בגינה'),
    tx(fVac, 2600, 'leftover', null, 'יתרת הבית מחודש קודם'),
    tx(fTrip, 400, 'deposit', null, 'הפקדה'),
  ]

  return {
    members: [dad, mom, noa, itay],
    settings: [base({ reward_pool: 200, alert_pct: 80 })],
    categories,
    incomes: [base({ month: m, title: 'משכורת אבא', amount: 14500 }), base({ month: m, title: 'משכורת אמא', amount: 11000 })],
    budgets: [],
    expenses,
    fixed_expenses: fixed,
    rewards: [r10, r20, r5],
    chores, completions,
    funds: [fNoa, fItay, fVac, fTrip],
    fund_tx,
    month_closes: [{ id: uid(), family_id: F, month: pm, member_id: null, amount: 0, created_at: ts }],
  }
}
