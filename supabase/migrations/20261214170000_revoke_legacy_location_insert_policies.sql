-- Remove historical permissive INSERT policies that would bypass owner-only location management.
-- PostgreSQL combines permissive policies with OR, so retaining any manager policy defeats the owner-only policy.

drop policy if exists "managers can create locations" on public.locations;
drop policy if exists "managers can create locations within plan limit" on public.locations;
drop policy if exists "managers can create subscribed additional locations" on public.locations;
drop policy if exists "managers can create locations within plan or active add-on" on public.locations;
