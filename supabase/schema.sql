-- =====================================================================
--  הבית שלנו  |  Supabase schema
--  Paste this whole file into Supabase > SQL Editor > New query > Run.
--  Every row is scoped to a family, and Row Level Security enforces
--  what each member is allowed to see (chosen by the admin).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  user_id uuid unique references auth.users on delete set null,
  name text not null,
  role text not null default 'child' check (role in ('admin','parent','child')),
  color text default '#2f6f5e',
  default_budget numeric not null default 0,
  invite_code text unique default upper(substr(md5(random()::text), 1, 6)),
  -- members: ids whose budget/expenses this member may see
  -- funds: extra fund ids this member may see
  -- chores: 'own' | 'all'
  visibility jsonb not null default '{"members":[],"funds":[],"chores":"own","household":false,"incomes":false}',
  created_at timestamptz default now()
);

create table if not exists settings (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null unique references families on delete cascade,
  reward_pool numeric not null default 0,
  alert_pct numeric not null default 80,
  created_at timestamptz default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null,
  icon text default '🧾',
  keywords text default '',
  created_at timestamptz default now()
);

create table if not exists incomes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  month text not null,              -- 'YYYY-MM'
  title text not null default 'משכורת',
  amount numeric not null,
  created_at timestamptz default now()
);

create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  member_id uuid not null references members on delete cascade,
  month text not null,
  amount numeric not null,
  created_at timestamptz default now(),
  unique (member_id, month)
);

create table if not exists fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  title text not null,
  amount numeric not null,
  category_id uuid references categories on delete set null,
  day int not null default 1,
  member_id uuid references members on delete cascade,   -- null = household
  active boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  member_id uuid references members on delete cascade,   -- null = household
  amount numeric not null,
  category_id uuid references categories on delete set null,
  date date not null default current_date,
  month text not null,
  note text,
  receipt text,                     -- compressed image (data URL)
  fixed_id uuid references fixed_expenses on delete set null,
  created_by uuid references members on delete set null,
  created_at timestamptz default now()
);
create unique index if not exists expenses_fixed_once on expenses (fixed_id, month) where fixed_id is not null;

create table if not exists rewards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  title text not null,
  amount numeric not null,
  destination text not null default 'savings' check (destination in ('savings','budget')),
  created_at timestamptz default now()
);

create table if not exists chores (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  title text not null,
  assigned_to uuid references members on delete cascade,
  assignees jsonb not null default '[]',   -- shared chore: first to finish wins
  recurrence text not null default 'once' check (recurrence in ('once','daily','weekly')),
  reward_id uuid references rewards on delete set null,
  active boolean not null default true,
  removed_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists completions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  chore_id uuid references chores on delete cascade,
  member_id uuid references members on delete cascade,
  period text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reward_amount numeric default 0,
  destination text,
  month text,
  reviewed_by uuid references members on delete set null,
  created_at timestamptz default now(),
  unique (chore_id, period)
);

create table if not exists funds (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null,
  emoji text default '🎯',
  kind text not null default 'shared' check (kind in ('personal','shared')),
  owner_id uuid references members on delete cascade,
  members jsonb not null default '[]',   -- participant member ids (shared funds)
  target numeric default 0,
  deadline date,
  created_at timestamptz default now()
);

create table if not exists fund_tx (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  fund_id uuid not null references funds on delete cascade,
  amount numeric not null,
  type text not null check (type in ('deposit','leftover','reward','withdraw')),
  source_member uuid references members on delete set null,  -- whose monthly budget it came from (null = family money)
  member_id uuid references members on delete set null,      -- who made it
  month text not null,
  note text,
  created_at timestamptz default now()
);

create table if not exists month_closes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  month text not null,
  member_id uuid references members on delete cascade,
  amount numeric not null default 0,
  created_at timestamptz default now()
);

-- ---------- helper functions ----------
create or replace function my_family() returns uuid language sql stable security definer set search_path = public as
$$ select family_id from members where user_id = auth.uid() limit 1 $$;

create or replace function my_member_id() returns uuid language sql stable security definer set search_path = public as
$$ select id from members where user_id = auth.uid() limit 1 $$;

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members where user_id = auth.uid() and role = 'admin') $$;

create or replace function is_parent() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members where user_id = auth.uid() and role in ('admin','parent')) $$;

create or replace function can_see_member(target uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members m where m.user_id = auth.uid()
     and (m.role = 'admin' or m.id = target or (m.visibility->'members') ? target::text)) $$;

create or replace function can_see_household() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members m where m.user_id = auth.uid()
     and (m.role = 'admin' or coalesce((m.visibility->>'household')::boolean, false))) $$;

create or replace function can_see_incomes() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members m where m.user_id = auth.uid()
     and (m.role = 'admin' or coalesce((m.visibility->>'incomes')::boolean, false))) $$;

create or replace function can_see_all_chores() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members m where m.user_id = auth.uid()
     and (m.role in ('admin','parent') or m.visibility->>'chores' = 'all')) $$;

create or replace function can_see_fund(fid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from funds f join members m on m.user_id = auth.uid() and m.family_id = f.family_id
     where f.id = fid and (m.role = 'admin' or f.owner_id = m.id or f.members ? m.id::text
       or (m.visibility->'funds') ? f.id::text)) $$;

-- ---------- onboarding RPCs ----------
create or replace function create_family(fname text, my_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists(select 1 from members where user_id = auth.uid()) then raise exception 'כבר שייך למשפחה'; end if;
  insert into families(name) values (fname) returning id into fid;
  insert into members(family_id, user_id, name, role, invite_code) values (fid, auth.uid(), my_name, 'admin', null);
  insert into settings(family_id, reward_pool) values (fid, 200);
  insert into categories(family_id, name, icon, keywords) values
    (fid,'מזון וסופר','🛒','שופרסל,רמי לוי,ויקטורי,יוחננוף,טיב טעם,מגה,סופר,מכולת,אושר עד,חצי חינם,יינות ביתן,קרפור,am:pm'),
    (fid,'מסעדות ובילויים','🍔','מסעדה,קפה,פיצה,בורגר,מקדונלד,ארומה,קולנוע,סינמה,yes planet,וולט,wolt,תן ביס'),
    (fid,'דלק ותחבורה','⛽','פז,דלק,סונול,דור אלון,ten,yellow,רב קו,רכבת,מונית,gett,חניה,פנגו'),
    (fid,'בגדים והנעלה','👕','קסטרו,פוקס,זארה,h&m,טרמינל,גולף,רנואר,נעליים,אמריקן איגל'),
    (fid,'פארם ובריאות','💊','סופר-פארם,סופר פארם,be,ניו פארם,מכבי,כללית,מאוחדת,לאומית,בית מרקחת'),
    (fid,'חינוך וחוגים','📚','חוג,ספרים,סטימצקי,צומת ספרים,בית ספר,שיעור'),
    (fid,'בית וחשבונות','🏠','חשמל,מים,ארנונה,גז,ועד בית,בזק,הוט,פרטנר,סלקום,ace,איקאה,הום סנטר'),
    (fid,'אחר','🧾','');
  return fid;
end $$;

create or replace function join_family(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists(select 1 from members where user_id = auth.uid()) then raise exception 'כבר שייך למשפחה'; end if;
  update members set user_id = auth.uid(), invite_code = null
    where invite_code = upper(trim(code)) and user_id is null returning id into mid;
  if mid is null then raise exception 'קוד הזמנה לא נמצא'; end if;
  return mid;
end $$;

grant execute on function create_family(text, text) to authenticated;
grant execute on function join_family(text) to authenticated;

-- ---------- row level security ----------
alter table families enable row level security;
alter table members enable row level security;
alter table settings enable row level security;
alter table categories enable row level security;
alter table incomes enable row level security;
alter table budgets enable row level security;
alter table fixed_expenses enable row level security;
alter table expenses enable row level security;
alter table rewards enable row level security;
alter table chores enable row level security;
alter table completions enable row level security;
alter table funds enable row level security;
alter table fund_tx enable row level security;
alter table month_closes enable row level security;

create policy fam_read on families for select using (id = my_family());
create policy fam_write on families for update using (id = my_family() and is_admin());

create policy mem_read on members for select using (family_id = my_family());
create policy mem_write on members for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());

-- family-wide reference data: everyone reads, admin writes
create policy set_read on settings for select using (family_id = my_family());
create policy set_write on settings for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());
create policy cat_read on categories for select using (family_id = my_family());
create policy cat_write on categories for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());
create policy rew_read on rewards for select using (family_id = my_family());
create policy rew_write on rewards for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());
create policy fix_read on fixed_expenses for select using (family_id = my_family() and can_see_household());
create policy fix_write on fixed_expenses for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());
create policy mc_read on month_closes for select using (family_id = my_family());
create policy mc_write on month_closes for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());

create policy inc_read on incomes for select using (family_id = my_family() and can_see_incomes());
create policy inc_write on incomes for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());

create policy bud_read on budgets for select using (family_id = my_family() and can_see_member(member_id));
create policy bud_write on budgets for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());

create policy exp_read on expenses for select using (family_id = my_family()
  and case when member_id is null then can_see_household() else can_see_member(member_id) end);
create policy exp_insert on expenses for insert with check (family_id = my_family() and (is_admin() or member_id = my_member_id()));
create policy exp_update on expenses for update using (family_id = my_family() and (is_admin() or member_id = my_member_id()));
create policy exp_delete on expenses for delete using (family_id = my_family() and (is_admin() or member_id = my_member_id()));

create policy cho_read on chores for select using (family_id = my_family()
  and (can_see_all_chores() or assigned_to = my_member_id() or assignees ? my_member_id()::text));
create policy cho_write on chores for all using (family_id = my_family() and is_parent()) with check (family_id = my_family() and is_parent());

create policy com_read on completions for select using (family_id = my_family()
  and (is_parent() or can_see_member(member_id) or destination = 'forfeit'
       or exists (select 1 from chores c where c.id = chore_id and c.assignees ? my_member_id()::text)));
create policy com_insert on completions for insert with check (family_id = my_family() and status = 'pending' and (member_id = my_member_id() or is_parent()));
create policy com_update on completions for update using (family_id = my_family() and is_parent());
create policy com_delete on completions for delete using (family_id = my_family() and (is_parent() or (member_id = my_member_id() and status = 'pending')));

create policy fund_read on funds for select using (family_id = my_family() and can_see_fund(id));
create policy fund_write on funds for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());

create policy ftx_read on fund_tx for select using (family_id = my_family() and can_see_fund(fund_id));
create policy ftx_insert on fund_tx for insert with check (family_id = my_family() and (is_parent()
  or (type = 'deposit' and amount > 0 and source_member = my_member_id() and can_see_fund(fund_id))));
create policy ftx_delete on fund_tx for delete using (family_id = my_family() and is_admin());

-- ---------- table privileges (RLS above still filters rows) ----------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------- live updates ----------
do $$ begin
  alter publication supabase_realtime add table members, settings, categories, incomes, budgets, fixed_expenses,
    expenses, rewards, chores, completions, funds, fund_tx, month_closes;
exception when others then null; end $$;
-- Shared budgets ("envelopes"): a monthly amount for groceries, food delivery, etc.
-- Anyone allowed can record a purchase against it; it doesn't come out of their personal budget.
create table if not exists envelopes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null,
  icon text default '🛒',
  amount numeric not null default 0,
  category_id uuid references categories on delete set null,
  members jsonb not null default '[]',   -- member ids allowed to use and see it
  active boolean not null default true,
  created_at timestamptz default now()
);
alter table expenses add column if not exists envelope_id uuid references envelopes on delete set null;

create or replace function can_use_envelope(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from envelopes e join members m on m.user_id = auth.uid() and m.family_id = e.family_id
     where e.id = eid and (m.role = 'admin' or e.members ? m.id::text)) $$;

alter table envelopes enable row level security;
drop policy if exists env_read on envelopes;
drop policy if exists env_write on envelopes;
create policy env_read on envelopes for select using (family_id = my_family() and can_use_envelope(id));
create policy env_write on envelopes for all using (family_id = my_family() and is_admin()) with check (family_id = my_family() and is_admin());
grant select, insert, update, delete on envelopes to authenticated;

drop policy if exists exp_read on expenses;
create policy exp_read on expenses for select using (family_id = my_family()
  and (case when member_id is null then can_see_household() else can_see_member(member_id) end
       or (envelope_id is not null and can_use_envelope(envelope_id))));

do $$ begin alter publication supabase_realtime add table envelopes; exception when others then null; end $$;
-- Separate permission for fixed expenses (until set, it follows the household-expenses permission).
create or replace function can_see_fixed() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from members m where m.user_id = auth.uid()
     and (m.role = 'admin' or coalesce((m.visibility->>'fixed')::boolean, (m.visibility->>'household')::boolean, false))) $$;

drop policy if exists fix_read on fixed_expenses;
create policy fix_read on fixed_expenses for select using (family_id = my_family() and can_see_fixed());

drop policy if exists exp_read on expenses;
create policy exp_read on expenses for select using (family_id = my_family()
  and (case when member_id is not null then can_see_member(member_id)
            when fixed_id is not null then can_see_fixed()
            else can_see_household() end
       or (envelope_id is not null and can_use_envelope(envelope_id))));
