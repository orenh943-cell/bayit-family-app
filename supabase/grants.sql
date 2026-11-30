-- Newer Supabase projects don't grant table access to signed-in users by default.
-- Row Level Security still decides which rows each family member can see.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
