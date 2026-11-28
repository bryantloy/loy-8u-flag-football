-- OB Broncos: Plays tab storage. Applied to bryants-fun-projects (football schema).
-- Coaches create, edit and delete plays. Approved members only see published plays.
create table if not exists football.plays (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references football.teams(id) on delete cascade,
  number integer,
  name text not null check (length(name) between 1 and 60),
  play_type text not null default 'pass' check (play_type in ('pass','run','trick')),
  formation text not null default 'Spread' check (length(formation) between 1 and 40),
  package text not null default 'Core' check (package in ('Core','Plus','Other')),
  positions jsonb not null default '{}'::jsonb,
  routes jsonb not null default '{}'::jsonb,
  key_note text check (key_note is null or length(key_note) <= 300),
  published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plays_team_idx on football.plays(team_id, number);

create or replace function football_private.touch_play() returns trigger
  language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists plays_touch on football.plays;
create trigger plays_touch before update on football.plays
  for each row execute function football_private.touch_play();

alter table football.plays enable row level security;
revoke all on football.plays from anon;
grant select, insert, update, delete on football.plays to authenticated;

drop policy if exists "members see published plays" on football.plays;
create policy "members see published plays" on football.plays for select to authenticated
  using ((published and football_private.is_member(team_id)) or football_private.is_coach(team_id));
drop policy if exists "coaches add plays" on football.plays;
create policy "coaches add plays" on football.plays for insert to authenticated
  with check (football_private.is_coach(team_id));
drop policy if exists "coaches edit plays" on football.plays;
create policy "coaches edit plays" on football.plays for update to authenticated
  using (football_private.is_coach(team_id)) with check (football_private.is_coach(team_id));
drop policy if exists "coaches delete plays" on football.plays;
create policy "coaches delete plays" on football.plays for delete to authenticated
  using (football_private.is_coach(team_id));
