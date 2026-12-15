// Pure calculations shared by every screen.
const pad = n => String(n).padStart(2, '0')
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
export const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export function weekKey(d = new Date()) { const s = new Date(d); s.setDate(d.getDate() - d.getDay()); return 'w' + dateStr(s) }
import { START_MONTH } from './config.js'
export { START_MONTH }
export const clampMonth = m => (START_MONTH && m < START_MONTH ? START_MONTH : m)
export const curMonth = () => clampMonth(monthKey())
export function prevMonth(m) { const [y, mm] = m.split('-').map(Number); return monthKey(new Date(y, mm - 2, 1)) }
export function nextMonth(m) { const [y, mm] = m.split('-').map(Number); return monthKey(new Date(y, mm, 1)) }
export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
export const monthName = m => { const [y, mm] = m.split('-').map(Number); return `${MONTHS[mm - 1]} ${y}` }

export const num = v => Number(v) || 0
export const sum = (arr, f = x => x) => arr.reduce((a, b) => a + num(f(b)), 0)
// Wrapped in LTR isolates so negative amounts render as -₪120 inside Hebrew text.
export const ils = n => { const v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + '₪' + Math.abs(v).toLocaleString('he-IL') + '\u2069' }

export const isAdmin = m => m?.role === 'admin'
export const isParent = m => m?.role === 'admin' || m?.role === 'parent'
export const ROLE_NAMES = { admin: 'מנהל', parent: 'הורה', child: 'ילד/ה' }

export function vis(m) {
  return { members: [], funds: [], chores: 'own', household: false, incomes: false, ...(m?.visibility || {}) }
}
export function canSeeMember(me, id) { return isAdmin(me) || me?.id === id || vis(me).members.includes(id) }
export function canSeeHousehold(me) { return isAdmin(me) || !!vis(me).household }
// Until set separately, fixed expenses follow the household permission.
export function canSeeFixed(me) { const v = vis(me); return isAdmin(me) || !!(v.fixed ?? v.household) }
export function canSeeIncomes(me) { return isAdmin(me) || !!vis(me).incomes }
export function visibleMembers(me, members) { return members.filter(m => canSeeMember(me, m.id)) }
export function canSeeFund(me, f) {
  return isAdmin(me) || f.owner_id === me.id || (f.members || []).includes(me.id) || vis(me).funds.includes(f.id)
}
export const isShared = c => (c.assignees || []).length > 0
export const choreFor = (c, id) => c.assigned_to === id || (c.assignees || []).includes(id)
export function canUseEnvelope(me, e) { return isAdmin(me) || (e.members || []).includes(me.id) }
export function canSeeChore(me, c) { return isParent(me) || choreFor(c, me.id) || vis(me).chores === 'all' }

// Same rules the database enforces with RLS; applied here too so demo mode behaves identically.
export function filterForViewer(d, me) {
  if (!me || isAdmin(me)) return d
  const funds = d.funds.filter(f => canSeeFund(me, f))
  const fundIds = new Set(funds.map(f => f.id))
  return {
    ...d,
    incomes: canSeeIncomes(me) ? d.incomes : [],
    budgets: d.budgets.filter(b => canSeeMember(me, b.member_id)),
    fixed_expenses: canSeeFixed(me) ? d.fixed_expenses : [],
    envelopes: (d.envelopes || []).filter(e => canUseEnvelope(me, e)),
    expenses: d.expenses.filter(e => (e.member_id ? canSeeMember(me, e.member_id) : e.fixed_id ? canSeeFixed(me) : canSeeHousehold(me))
      || (e.envelope_id && (d.envelopes || []).some(v => v.id === e.envelope_id && canUseEnvelope(me, v)))),
    chores: d.chores.filter(c => canSeeChore(me, c)),
    completions: d.completions.filter(c => isParent(me) || canSeeMember(me, c.member_id) || c.destination === 'forfeit' || d.chores.some(ch => ch.id === c.chore_id && (ch.assignees || []).includes(me.id))),
    funds,
    fund_tx: d.fund_tx.filter(t => fundIds.has(t.fund_id)),
  }
}

export const settingsOf = d => d.settings[0] || { reward_pool: 0, alert_pct: 80 }

export function budgetFor(d, memberId, month) {
  const b = d.budgets.find(x => x.member_id === memberId && x.month === month)
  if (b) return num(b.amount)
  const m = d.members.find(x => x.id === memberId)
  return num(m?.default_budget)
}

export function memberMonth(d, memberId, month) {
  const base = budgetFor(d, memberId, month)
  const rewards = sum(d.completions.filter(c => c.member_id === memberId && c.status === 'approved' && c.destination === 'budget' && c.month === month), c => c.reward_amount)
  const expenses = d.expenses.filter(e => e.member_id === memberId && e.month === month && !e.envelope_id)
  const spentExp = sum(expenses, e => e.amount)
  const deposits = sum(d.fund_tx.filter(t => t.source_member === memberId && t.month === month && (t.type === 'deposit' || t.type === 'leftover')), t => t.amount)
  const available = base + rewards
  const spent = spentExp + deposits
  const left = available - spent
  const pct = available > 0 ? (spent / available) * 100 : spent > 0 ? 100 : 0
  return { base, rewards, expenses, spentExp, deposits, available, spent, left, pct }
}

export function householdMonth(d, month) {
  const s = settingsOf(d)
  const income = sum(d.incomes.filter(i => i.month === month), i => i.amount)
  const memberBudgets = sum(d.members, m => budgetFor(d, m.id, month))
  const rewardPool = num(s.reward_pool)
  const rewardsUsed = sum(d.completions.filter(c => c.status === 'approved' && c.month === month), c => c.reward_amount)
  const householdExp = sum(d.expenses.filter(e => !e.member_id && !e.envelope_id && e.month === month), e => e.amount)
  const envs = (d.envelopes || []).filter(v => v.active !== false)
  const envBudget = sum(envs, v => v.amount)
  const envSpent = sum(d.expenses.filter(e => e.envelope_id && e.month === month), e => e.amount)
  const envTaken = sum(envs, v => Math.max(num(v.amount), envelopeMonth(d, v.id, month).spent))
  const fixedPlanned = sum(d.fixed_expenses.filter(f => f.active !== false && !f.member_id), f => f.amount)
  const familyDeposits = sum(d.fund_tx.filter(t => !t.source_member && t.month === month && (t.type === 'deposit' || t.type === 'leftover')), t => t.amount)
  // What the fixed charges actually cost this month: the posted amount when it was entered, otherwise the planned one.
  const homeFixed = d.fixed_expenses.filter(f => f.active !== false && !f.member_id)
  const postedOf = f => d.expenses.find(e => e.fixed_id === f.id && e.month === month)
  const fixedExpected = sum(homeFixed, f => { const c = postedOf(f); return c ? c.amount : f.amount })
  const fixedPostedHome = sum(d.expenses.filter(e => e.fixed_id && !e.member_id && !e.envelope_id && e.month === month), e => e.amount)
  const otherHomeExp = householdExp - fixedPostedHome
  const plannedFree = income - memberBudgets - rewardPool - fixedPlanned - envBudget
  const forecastFree = plannedFree + fixedPlanned - fixedExpected - otherHomeExp
  const free = income - memberBudgets - rewardPool - householdExp - familyDeposits - envTaken
  const envLeft = Math.max(0, envBudget - envSpent)
  return { income, memberBudgets, rewardPool, rewardsUsed, householdExp, fixedPlanned, fixedExpected, otherHomeExp, forecastFree, familyDeposits, plannedFree, free, envBudget, envSpent, envLeft }
}

export function envelopeMonth(d, envId, month) {
  const v = (d.envelopes || []).find(x => x.id === envId)
  const amount = num(v?.amount)
  const expenses = d.expenses.filter(e => e.envelope_id === envId && e.month === month)
  const spent = sum(expenses, e => e.amount)
  return { amount, spent, left: amount - spent, pct: amount > 0 ? (spent / amount) * 100 : spent > 0 ? 100 : 0, expenses }
}

export const fundBalance = (d, fundId) => sum(d.fund_tx.filter(t => t.fund_id === fundId), t => t.amount)
export const personalFund = (d, memberId) => d.funds.find(f => f.kind === 'personal' && f.owner_id === memberId)

export function periodKey(chore, date = new Date()) {
  if (chore.recurrence === 'daily') return dateStr(date)
  if (chore.recurrence === 'weekly') return weekKey(date)
  return 'once'
}
export function choreCompletion(d, chore, date = new Date()) {
  const p = periodKey(chore, date)
  return d.completions.find(c => c.chore_id === chore.id && c.period === p)
}
export const RECURRENCE = { once: 'חד-פעמית', daily: 'כל יום', weekly: 'כל שבוע' }

export function guessCategory(categories, text) {
  const t = (text || '').toLowerCase()
  let best = null, bestScore = 0
  for (const c of categories) {
    const words = (c.keywords || '').split(',').map(w => w.trim().toLowerCase()).filter(Boolean)
    const score = words.filter(w => t.includes(w)).length
    if (score > bestScore) { best = c; bestScore = score }
  }
  return best?.id || null
}

export const memberName = (d, id) => d.members.find(m => m.id === id)?.name || 'הבית'
export const categoryOf = (d, id) => d.categories.find(c => c.id === id) || { name: 'ללא קטגוריה', icon: '🧾' }
