-- Make the private-purpose counter's deny posture explicit for defense in depth.
create policy invoice_credit_note_counters_explicit_deny
on public.invoice_credit_note_counters
for all to authenticated
using (false)
with check (false);
