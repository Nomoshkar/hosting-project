-- seed.sql
-- Idempotent seed data for the five published games.

insert into public.games (slug, title, description, url, category, sort_order, is_published)
values
  (
    'ironhold',
    'Ironhold',
    'Build your defenses and keep a tiny island standing against the tide.',
    'https://nomoshkar.github.io/island-tower-defense-web/',
    'strategy',
    1,
    true
  ),
  (
    'little-web-hero',
    'Little Web Hero',
    'Swing, boost, and bounce through a toy-sized city on one very good web.',
    'https://nomoshkar.github.io/little-web-hero-web/',
    'adventure',
    2,
    true
  ),
  (
    'super-wonder-bros',
    'Super Wonder Bros',
    'A five-world platform adventure with old-school jumps and big-hearted heroes.',
    'https://nomoshkar.github.io/wonder-bros-web/',
    'adventure',
    3,
    true
  ),
  (
    'neon-kart-racer',
    'Neon Kart Racer',
    'Drift through glowing circuits, dodge the pack, and chase a new best lap.',
    'https://nomoshkar.github.io/kart-track-racing-web/',
    'racing',
    4,
    true
  ),
  (
    'godot-kart-racing',
    'Godot Kart Racing',
    'Sixty-eight tracks, wild power-ups, and a galaxy-sized need for speed.',
    'https://nomoshkar.github.io/kart-racing-gadot-web/',
    'racing',
    5,
    true
  )
on conflict (slug) do update set
  title = excluded.title,
  description = excluded.description,
  url = excluded.url,
  category = excluded.category,
  sort_order = excluded.sort_order,
  is_published = true,
  updated_at = now();
