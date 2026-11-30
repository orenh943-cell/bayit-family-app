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
