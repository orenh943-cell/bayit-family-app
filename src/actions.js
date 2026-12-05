import { api } from './store.js'
import { monthKey, curMonth, START_MONTH, periodKey, dateStr, memberMonth, envelopeMonth, personalFund, settingsOf, householdMonth, num, ils } from './logic.js'

export async function addExpense(d, me, row) {
  const limit0 = num(settingsOf(d).alert_pct) || 80
  if (row.envelope_id) {
    const before = envelopeMonth(d, row.envelope_id, row.month).pct
    const saved = await api.insert('expenses', { ...row, created_by: me.id })
    const after = envelopeMonth({ ...d, expenses: [...d.expenses, saved] }, row.envelope_id, row.month)
    const name = d.envelopes.find(v => v.id === row.envelope_id)?.name || 'התקציב המשותף'
    if (after.pct >= 100 && before < 100) notify(`${name}: התקציב נגמר`, `נשאר ${ils(after.left)} לחודש`)
    else if (after.pct >= limit0 && before < limit0) notify(`${name}: מתקרבים לסוף`, `נוצלו ${Math.round(after.pct)}%. נשארו ${ils(after.left)}`)
    return saved
  }
  const before = row.member_id ? memberMonth(d, row.member_id, row.month).pct : 0
  const saved = await api.insert('expenses', { ...row, created_by: me.id })
  if (row.member_id) {
    const after = memberMonth({ ...d, expenses: [...d.expenses, saved] }, row.member_id, row.month)
    const limit = num(settingsOf(d).alert_pct) || 80
    if (after.pct >= 100 && before < 100) notify('התקציב נגמר', `נשאר ${ils(after.left)} מהתקציב החודשי`)
    else if (after.pct >= limit && before < limit) notify('מתקרבים לסוף התקציב', `נוצלו ${Math.round(after.pct)}%. נשארו ${ils(after.left)}`)
  }
  return saved
}

export async function notify(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) reg.showNotification(title, { body, icon: './icon-192.png', dir: 'rtl', lang: 'he' })
    else new Notification(title, { body })
  } catch { /* notifications unsupported */ }
}

// Fixed monthly expenses are added automatically once their day of the month arrives.
export async function applyFixedExpenses(d, me) {
  const today = new Date(); const m = monthKey(today)
  if (START_MONTH && m < START_MONTH) return 0
  let added = 0
  for (const f of d.fixed_expenses) {
    if (f.active === false || num(f.day) > today.getDate()) continue
    if (d.expenses.some(e => e.fixed_id === f.id && e.month === m)) continue
    const date = dateStr(new Date(today.getFullYear(), today.getMonth(), num(f.day) || 1))
    try {
      await api.insert('expenses', { member_id: f.member_id || null, amount: f.amount, category_id: f.category_id, date, month: m, note: f.title, fixed_id: f.id, created_by: me.id })
      added++
    } catch { /* already added by another device */ }
  }
  return added
}

export async function ensurePersonalFund(d, member) {
  const f = personalFund(d, member.id)
  if (f) return f
  return api.insert('funds', { name: `החיסכון של ${member.name}`, emoji: '🐷', kind: 'personal', owner_id: member.id, members: [], target: 0 })
}

export async function approveCompletion(d, me, completion, reward, destination) {
  const amount = num(reward?.amount)
  const m = curMonth()
  let dest = destination || reward?.destination || 'budget'
  if (amount > 0 && dest === 'savings') {
    const member = d.members.find(x => x.id === completion.member_id)
    let fund = personalFund(d, member.id)
    if (!fund && me.role === 'admin') fund = await ensurePersonalFund(d, member)
    if (fund) {
      const chore = d.chores.find(c => c.id === completion.chore_id)
      await api.insert('fund_tx', { fund_id: fund.id, amount, type: 'reward', source_member: null, member_id: me.id, month: m, note: `פרס: ${chore?.title || ''}` })
    } else dest = 'budget'
  }
  return api.update('completions', completion.id, { status: 'approved', reward_amount: amount, destination: amount ? dest : null, month: m, reviewed_by: me.id })
}

// A parent did the chore: nobody gets the reward, and its amount is taken out of this month's reward pool.
export async function parentDid(d, me, chore) {
  const reward = d.rewards.find(r => r.id === chore.reward_id)
  const row = await api.insert('completions', { chore_id: chore.id, member_id: me.id, period: periodKey(chore), status: 'pending', month: curMonth() })
  return api.update('completions', row.id, { status: 'approved', reward_amount: num(reward?.amount), destination: 'forfeit', reviewed_by: me.id })
}

// Reopen a chore marked by mistake: removes the completion (the reward pool is refunded automatically)
// and, if the reward already went into savings, takes that deposit back out.
export async function reopenChore(d, me, comp) {
  if (comp.status === 'approved' && comp.destination === 'savings' && num(comp.reward_amount) > 0) {
    const chore = d.chores.find(c => c.id === comp.chore_id)
    const fund = personalFund(d, comp.member_id)
    const tx = d.fund_tx.filter(t => t.type === 'reward' && t.fund_id === fund?.id && num(t.amount) === num(comp.reward_amount)
      && (!chore || (t.note || '').includes(chore.title))).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0]
    if (tx) { try { await api.remove('fund_tx', tx.id) } catch { /* only the admin can remove deposits */ } }
  }
  return api.remove('completions', comp.id)
}

// Month close: each member's unused budget goes to their personal savings,
// and the household's leftover (plus unused reward pool) can go to a shared fund.
export async function closeMonth(d, me, month, sharedFundId) {
  const results = []
  for (const member of d.members) {
    const mm = memberMonth(d, member.id, month)
    if (mm.available <= 0 && mm.spent <= 0) continue
    if (mm.left > 0) {
      const fund = await ensurePersonalFund(d, member)
      if (!d.funds.some(f => f.id === fund.id)) d = { ...d, funds: [...d.funds, fund] }
      await api.insert('fund_tx', { fund_id: fund.id, amount: Math.round(mm.left * 100) / 100, type: 'leftover', source_member: member.id, member_id: me.id, month, note: 'יתרת תקציב' })
    }
    await api.insert('month_closes', { month, member_id: member.id, amount: mm.left })
    results.push({ member, left: mm.left })
  }
  const h = householdMonth(d, month)
  const householdLeft = h.free + Math.max(0, h.rewardPool - h.rewardsUsed) + h.envLeft
  if (sharedFundId && householdLeft > 0) {
    await api.insert('fund_tx', { fund_id: sharedFundId, amount: Math.round(householdLeft * 100) / 100, type: 'leftover', source_member: null, member_id: me.id, month, note: 'יתרת הבית' })
  }
  await api.insert('month_closes', { month, member_id: null, amount: householdLeft })
  return { results, householdLeft }
}

// Remove or restore a chore, remembering when it was removed so the statistics stop counting it from that day.
// Works before supabase/chore-stats.sql is run too: then it saves without the date.
export async function setChoreActive(chore, active) {
  const patch = active ? { active: true, removed_at: null } : { active: false, removed_at: new Date().toISOString() }
  try { return await api.update('chores', chore.id, patch) }
  catch (e) {
    if (!/removed_at/.test(e.message)) throw e
    return api.update('chores', chore.id, { active })
  }
}
