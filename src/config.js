// Supabase project (public values: Row Level Security protects the data).
// Leave empty to run in demo mode. Environment variables override these.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://qtimgynjbmexucqqcrub.supabase.co'
// The family's books start here: nothing before this month is shown, closed or rolled over.
const isDemo = typeof location !== 'undefined' && /[?&]demo\b/.test(location.search)
export const START_MONTH = isDemo ? '' : '2026-12'
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_mMD5ADoFwtjyrsUq0rq6kw_NR_vTNbG'
