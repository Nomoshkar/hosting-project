# Compact SQL for the Supabase SQL Editor

Some browser or editor setups truncate a paste at roughly 100 lines. These
files contain exactly the same statements as the canonical setup files, but
each statement is kept on a single line so the whole file fits comfortably
under that limit.

Run them in this order:

1. `001_schema.sql` — 52 lines, same statements as `../migrations/001_schema.sql`
2. `002_security.sql` — 45 lines, same statements as `../migrations/002_security.sql`
3. `seed.sql` — 1 line, same statement as `../seed.sql`

The files in `../migrations/` and `../seed.sql` remain the readable source of
truth. These compact copies are only a convenience for pasting into the SQL
Editor; regenerate them if the canonical files change.
