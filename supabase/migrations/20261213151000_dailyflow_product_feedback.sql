-- Retours privés des propriétaires et administrateurs sur DailyFlow.
create table if not exists public.dailyflow_product_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  category text not null check (category in ('suggestion','bug','experience','feature','other')),
  rating smallint not null check (rating between 1 and 5),
  message text not null check (char_length(message) between 10 and 5000),
  status text not null default 'new' check (status in ('new','reviewing','planned','completed','declined')),
  created_at timestamptz not null default now()
);
create index if not exists dailyflow_product_feedback_created_idx on public.dailyflow_product_feedback(created_at desc);
create index if not exists dailyflow_product_feedback_org_idx on public.dailyflow_product_feedback(organization_id, created_at desc);
alter table public.dailyflow_product_feedback enable row level security;
revoke all on public.dailyflow_product_feedback from public, anon, authenticated;

create or replace function public.submit_dailyflow_feedback(
  p_organization_id uuid, p_category text, p_rating smallint, p_message text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid();
  v_feedback_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_permission(p_organization_id, 'members.manage') then
    raise exception 'Not allowed to submit product feedback' using errcode = '42501';
  end if;
  if p_category not in ('suggestion','bug','experience','feature','other')
     or p_rating not between 1 and 5
     or char_length(btrim(p_message)) not between 10 and 5000 then
    raise exception 'Invalid feedback' using errcode = '22023';
  end if;
  insert into public.dailyflow_product_feedback(organization_id, submitted_by, category, rating, message)
  values (p_organization_id, v_user_id, p_category, p_rating, btrim(p_message))
  returning id into v_feedback_id;
  return v_feedback_id;
end;
$$;
revoke all on function public.submit_dailyflow_feedback(uuid,text,smallint,text) from public, anon;
grant execute on function public.submit_dailyflow_feedback(uuid,text,smallint,text) to authenticated;
