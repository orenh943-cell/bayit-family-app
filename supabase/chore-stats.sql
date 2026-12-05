-- Chore statistics: remember the day a chore was removed, so it stops counting as "missed" from then on.
alter table chores add column if not exists removed_at timestamptz;

-- Chores that were already removed: assume they were removed right after their last completion.
update chores c set removed_at = coalesce(
  (select max(created_at) from completions m where m.chore_id = c.id), c.created_at) + interval '1 day'
where c.active = false and c.removed_at is null;
