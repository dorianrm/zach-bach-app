-- Crawl steel thread: what a challenge is (category), one line of rules (details), and two
-- new ways to score. Seeded from content/crawl.ts like the rest of the challenge.
--
-- - 'first': only the first team to do it scores `points`.
-- - 'per_member': +1 for each team member who does it, up to `max_points` per team.
--   `points` is 1.

alter table public.challenges
  add column category text not null default 'bar_game'
    check (category in ('bar_game', 'drink', 'walk', 'all_night')),
  add column details text,
  add column max_points int check (max_points > 0);

-- The default only fills rows that exist now. The seed always names the category.
alter table public.challenges alter column category drop default;

-- Rows from before this migration: anytime challenges are all night.
update public.challenges set category = 'all_night' where stop_id is null;

alter table public.challenges drop constraint challenges_kind_check;
alter table public.challenges
  add constraint challenges_kind_check check (kind in ('award', 'placement', 'first', 'per_member'));

-- A cap only means something for 'per_member', and 'per_member' always has one.
alter table public.challenges
  add constraint challenges_per_member_cap check ((kind = 'per_member') = (max_points is not null));
