-- Shared chores: one chore offered to several kids; the first to finish gets the reward.
alter table chores add column if not exists assignees jsonb not null default '[]';

drop policy if exists cho_read on chores;
create policy cho_read on chores for select using (family_id = my_family()
  and (can_see_all_chores() or assigned_to = my_member_id() or assignees ? my_member_id()::text));

drop policy if exists com_read on completions;
create policy com_read on completions for select using (family_id = my_family()
  and (is_parent() or can_see_member(member_id)
       or exists (select 1 from chores c where c.id = chore_id and c.assignees ? my_member_id()::text)));
