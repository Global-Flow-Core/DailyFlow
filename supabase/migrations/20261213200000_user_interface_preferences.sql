-- Personal appearance preferences. This migration is development-branch only.
create table if not exists public.user_interface_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  color_mode text not null default 'system'
    check (color_mode in ('light','dark','system')),
  accent_color text not null default 'violet'
    check (accent_color in ('violet','blue','emerald','amber','rose','cyan')),
  interface_style text not null default 'classic'
    check (interface_style in ('classic','soft','minimal')),
  density text not null default 'comfortable'
    check (density in ('comfortable','compact')),
  sidebar_style text not null default 'midnight'
    check (sidebar_style in ('midnight','light','accent')),
  updated_at timestamptz not null default now()
);

alter table public.user_interface_preferences enable row level security;
revoke all on table public.user_interface_preferences from anon, authenticated;
grant select, insert, update, delete on table public.user_interface_preferences to authenticated;

create policy "Users read their own interface preferences"
on public.user_interface_preferences for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users create their own interface preferences"
on public.user_interface_preferences for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users update their own interface preferences"
on public.user_interface_preferences for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users delete their own interface preferences"
on public.user_interface_preferences for delete
to authenticated
using ((select auth.uid()) = user_id);
