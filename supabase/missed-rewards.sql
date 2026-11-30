-- Kids can see chores the parents did instead of them (the reward is taken out of the pool).
drop policy if exists com_read on completions;
create policy com_read on completions for select using (family_id = my_family()
  and (is_parent() or can_see_member(member_id) or destination = 'forfeit'
       or exists (select 1 from chores c where c.id = chore_id and c.assignees ? my_member_id()::text)));
