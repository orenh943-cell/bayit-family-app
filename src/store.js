import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js'
import { seedDemo } from './demo.js'

export const TABLES = ['members', 'settings', 'categories', 'incomes', 'budgets', 'expenses', 'fixed_expenses',
  'rewards', 'chores', 'completions', 'funds', 'fund_tx', 'month_closes', 'envelopes']

const forceDemo = typeof location !== 'undefined' && /[?&]demo\b/.test(location.search)
export const MODE = SUPABASE_URL && SUPABASE_ANON_KEY && !forceDemo ? 'cloud' : 'demo'
export const supabase = MODE === 'cloud' ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
}) : null

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

// ---------- demo adapter (localStorage, single device) ----------
const LS_KEY = 'bayit-demo-v1'
let memory = null
function lsGet(k) { try { return localStorage.getItem(k) } catch { return null } }
function lsSet(k, v) { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
function loadDemo() {
  if (memory) return memory
  try { memory = JSON.parse(lsGet(LS_KEY) || 'null') } catch { memory = null }
  if (!memory) { memory = seedDemo(uid); saveDemo() }
  for (const t of TABLES) memory[t] ||= []
  return memory
}
function saveDemo() { lsSet(LS_KEY, JSON.stringify(memory)) }
export function resetDemo() { memory = null; lsSet(LS_KEY, ''); try { localStorage.removeItem(LS_KEY) } catch {} }
export const demoPrefs = { get: k => lsGet('bayit-pref-' + k), set: (k, v) => lsSet('bayit-pref-' + k, v) }

const demoApi = {
  async loadAll() { return structuredClone(loadDemo()) },
  async insert(table, row) {
    const d = loadDemo()
    const full = { id: uid(), family_id: 'demo', created_at: new Date().toISOString(), ...row }
    if (table === 'members' && full.invite_code === undefined) full.invite_code = Math.random().toString(36).slice(2, 8).toUpperCase()
    d[table].push(full); saveDemo(); return full
  },
  async update(table, id, patch) {
    const d = loadDemo(); const r = d[table].find(x => x.id === id)
    if (r) Object.assign(r, patch); saveDemo(); return r
  },
  async remove(table, id) { const d = loadDemo(); d[table] = d[table].filter(x => x.id !== id); saveDemo() },
  subscribe() { return () => {} },
}

// ---------- cloud adapter (Supabase) ----------
let familyId = null
export function setFamily(id) { familyId = id }
function check({ data, error }) { if (error) throw new Error(error.message); return data }
const cloudApi = {
  async loadAll() {
    const res = await Promise.all(TABLES.map(t => supabase.from(t).select('*').order('created_at')))
    const out = {}
    // Tables added later may not exist yet until their SQL is run; don't break the app over them.
    const OPTIONAL = ['envelopes']
    TABLES.forEach((t, i) => { out[t] = OPTIONAL.includes(t) && res[i].error ? [] : check(res[i]) || [] })
    return out
  },
  async insert(table, row) { return check(await supabase.from(table).insert({ family_id: familyId, ...row }).select().single()) },
  async update(table, id, patch) { return check(await supabase.from(table).update(patch).eq('id', id).select().maybeSingle()) },
  async remove(table, id) { check(await supabase.from(table).delete().eq('id', id)) },
  subscribe(onChange) {
    let t = null
    const ch = supabase.channel('family-changes')
    TABLES.forEach(table => ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      clearTimeout(t); t = setTimeout(onChange, 300)
    }))
    ch.subscribe()
    return () => supabase.removeChannel(ch)
  },
}

export const api = MODE === 'cloud' ? cloudApi : demoApi
