// Chore statistics: what each kid earned, what they could have earned, and what they missed.
//
// Nothing here is stored. Every chore is expanded into the periods it was due
// (each day for daily chores, each week for weekly ones, once for one-time chores),
// from the day it was created until today (or until it was removed), and each
// period is matched with its completion row, if there is one.
import { dateStr, num, START_MONTH, isShared } from './logic.js'

const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const dayOf = ts => (ts ? dateStr(new Date(ts)) : null)
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return dateStr(d) }
const sundayOf = s => { const d = parseDay(s); d.setDate(d.getDate() - d.getDay()); return dateStr(d) }
const maxS = (a, b) => (!a ? b : !b ? a : a > b ? a : b)
const minS = (a, b) => (!a ? b : !b ? a : a < b ? a : b)

// The date a completion belongs to, read from its period key.
function completionDay(c) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(c.period || '')) return c.period
  if (/^w\d{4}-\d{2}-\d{2}$/.test(c.period || '')) return c.period.slice(1)
  return dayOf(c.created_at)
}

export const PERIODS = [
  { value: 'week', label: 'השבוע' },
  { value: 'month', label: 'החודש' },
  { value: 'prev', label: 'חודש שעבר' },
  { value: 'all', label: 'מההתחלה' },
]

// [from, to] as YYYY-MM-DD strings (to is never after today).
export function periodRange(kind, now = new Date()) {
  const today = dateStr(now)
  const first = new Date(now.getFullYear(), now.getMonth(), 1)
  const start = START_MONTH ? START_MONTH + '-01' : null
  if (kind === 'week') return { from: maxS(sundayOf(today), start), to: today }
  if (kind === 'month') return { from: maxS(dateStr(first), start), to: today }
  if (kind === 'prev') {
    const from = dateStr(new Date(now.getFullYear(), now.getMonth() - 1, 1))
    const to = dateStr(new Date(now.getFullYear(), now.getMonth(), 0))
    return { from: maxS(from, start), to }
  }
  return { from: start, to: today }
}

// Every due period of every chore inside [from, to], with its status.
// status: done (approved), pending (waiting for a parent), parent (a parent did it instead),
//         missed (the period ended and nobody did it), open (still time to do it).
export function occurrences(d, { from, to }, now = new Date()) {
  const today = dateStr(now)
  const thisWeek = sundayOf(today)
  const rewardOf = ch => num(d.rewards.find(r => r.id === ch.reward_id)?.amount)
  const owners = ch => (isShared(ch) ? ch.assignees || [] : ch.assigned_to ? [ch.assigned_to] : [])
  const comps = new Map()
  for (const c of d.completions) comps.set(c.chore_id + '|' + c.period, c)
  const used = new Set()
  const out = []
  const inRange = day => (!from || day >= from) && (!to || day <= to)

  function push(ch, day, period, ended, comp) {
    if (comp) used.add(comp.id)
    let status, value = rewardOf(ch), who = owners(ch)
    if (comp?.status === 'approved' && comp.destination === 'forfeit') { status = 'parent'; value = num(comp.reward_amount) || value }
    else if (comp?.status === 'approved') { status = 'done'; value = num(comp.reward_amount); who = [comp.member_id] }
    else if (comp?.status === 'pending') { status = 'pending'; who = [comp.member_id] }
    else status = ended ? 'missed' : 'open'
    out.push({ chore: ch, day, period, status, value, who, comp })
  }

  for (const ch of d.chores) {
    let start = dayOf(ch.created_at) || today
    if (START_MONTH) start = maxS(start, START_MONTH + '-01')
    // A removed chore stops counting the day it was removed. Chores removed before
    // that date was recorded stop at their last completion.
    let end = today
    if (ch.active === false) {
      const last = d.completions.filter(c => c.chore_id === ch.id).map(completionDay).filter(Boolean).sort().pop()
      end = ch.removed_at ? addDays(dayOf(ch.removed_at), -1) : (last || start)
    }
    const a = maxS(start, from), b = minS(end, to)

    if (ch.recurrence === 'daily') {
      if (a > b) continue
      for (let day = a; day <= b; day = addDays(day, 1)) push(ch, day, day, day < today, comps.get(ch.id + '|' + day))
    } else if (ch.recurrence === 'weekly') {
      for (let w = sundayOf(start); w <= end; w = addDays(w, 7)) {
        const day = maxS(w, start) // the first week counts from the day the chore was created
        if (!inRange(day) || day > end) continue
        push(ch, day, 'w' + w, w < thisWeek, comps.get(ch.id + '|w' + w))
      }
    } else {
      const comp = comps.get(ch.id + '|once')
      const day = comp ? completionDay(comp) : start
      if (inRange(day) && (comp || ch.active !== false)) push(ch, day, 'once', false, comp)
    }
  }

  // Completions that don't fit a generated period (e.g. the chore's frequency was changed later).
  for (const c of d.completions) {
    if (used.has(c.id) || c.status === 'rejected') continue
    const ch = d.chores.find(x => x.id === c.chore_id)
    const day = completionDay(c)
    if (!ch || !day || !inRange(day)) continue
    push(ch, day, c.period, true, c)
  }
  return out
}

const blank = () => ({ done: 0, pending: 0, parent: 0, missed: 0, open: 0, earned: 0, pendingMoney: 0, lost: 0, openMoney: 0, potential: 0 })
function add(t, o) {
  t[o.status]++
  t.potential += o.value
  if (o.status === 'done') t.earned += o.value
  else if (o.status === 'pending') t.pendingMoney += o.value
  else if (o.status === 'open') t.openMoney += o.value
  else t.lost += o.value
}
// Share of the chores that were due and already decided, that the kid actually did.
export const rate = t => { const n = t.done + t.missed + t.parent; return n ? Math.round((t.done / n) * 100) : null }

// Totals per member, plus a per-chore breakdown for each member.
// A shared chore nobody did counts as missed for each kid it was offered to,
// so the family total counts each period once and is not the sum of the rows.
export function choreStats(d, range, now = new Date()) {
  const occ = occurrences(d, range, now)
  const members = new Map()
  const family = blank()
  for (const o of occ) {
    add(family, o)
    for (const id of o.who) {
      if (!members.has(id)) members.set(id, { ...blank(), chores: new Map() })
      const m = members.get(id)
      add(m, o)
      if (!m.chores.has(o.chore.id)) m.chores.set(o.chore.id, { chore: o.chore, ...blank() })
      add(m.chores.get(o.chore.id), o)
    }
  }
  return { family, members, occurrences: occ }
}
