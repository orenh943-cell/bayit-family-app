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
