-- Expand the activity journal to purchases, supplier/customer records, quotes, budgets and payments.
create or replace function private.capture_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row jsonb;
  v_org_id uuid;
  v_location_id uuid;
  v_actor_id uuid;
  v_entity_id uuid;
  v_visibility text;
  v_summary text;
  v_details jsonb;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_org_id := nullif(v_row->>'organization_id','')::uuid;
  v_location_id := nullif(v_row->>'location_id','')::uuid;
  v_actor_id := coalesce((select auth.uid()), nullif(v_row->>'created_by','')::uuid);
  v_entity_id := coalesce(nullif(v_row->>'id','')::uuid,nullif(v_row->>'member_id','')::uuid,nullif(v_row->>'employee_id','')::uuid);

  v_visibility := case
    when tg_table_name in ('expenses','other_revenues','invoices','invoice_payments','sale_payments','budgets') then 'finance'
    when tg_table_name in ('sales','quotes','customers') then 'sales'
    when tg_table_name in ('inventory_movements','products','suppliers') then 'inventory'
    when tg_table_name = 'employees' then 'hr'
    else 'management'
  end;

  v_summary := case
    when tg_table_name = 'expenses' and tg_op = 'INSERT' then 'Dépense enregistrée'
    when tg_table_name = 'expenses' and tg_op = 'UPDATE' then 'Dépense modifiée'
    when tg_table_name = 'expenses' then 'Dépense supprimée'
    when tg_table_name = 'other_revenues' and tg_op = 'INSERT' then 'Autre revenu enregistré'
    when tg_table_name = 'other_revenues' and tg_op = 'UPDATE' then 'Autre revenu modifié'
    when tg_table_name = 'other_revenues' then 'Autre revenu supprimé'
    when tg_table_name = 'sales' and tg_op = 'INSERT' then 'Vente créée'
    when tg_table_name = 'sales' and tg_op = 'UPDATE' then 'Vente mise à jour'
    when tg_table_name = 'sales' then 'Vente supprimée'
    when tg_table_name = 'inventory_movements' then 'Mouvement de stock / achat enregistré'
    when tg_table_name = 'invoices' and tg_op = 'INSERT' then 'Facture créée'
    when tg_table_name = 'invoices' and tg_op = 'UPDATE' then 'Facture modifiée'
    when tg_table_name = 'invoices' then 'Facture supprimée'
    when tg_table_name = 'invoice_payments' then 'Paiement de facture enregistré'
    when tg_table_name = 'sale_payments' then 'Paiement de vente enregistré'
    when tg_table_name = 'budgets' and tg_op = 'INSERT' then 'Budget créé'
    when tg_table_name = 'budgets' and tg_op = 'UPDATE' then 'Budget modifié'
    when tg_table_name = 'budgets' then 'Budget supprimé'
    when tg_table_name = 'quotes' and tg_op = 'INSERT' then 'Devis créé'
    when tg_table_name = 'quotes' and tg_op = 'UPDATE' then 'Devis modifié'
    when tg_table_name = 'quotes' then 'Devis supprimé'
    when tg_table_name = 'customers' and tg_op = 'INSERT' then 'Client créé'
    when tg_table_name = 'customers' and tg_op = 'UPDATE' then 'Client modifié'
    when tg_table_name = 'customers' then 'Client supprimé'
    when tg_table_name = 'suppliers' and tg_op = 'INSERT' then 'Fournisseur créé'
    when tg_table_name = 'suppliers' and tg_op = 'UPDATE' then 'Fournisseur modifié'
    when tg_table_name = 'suppliers' then 'Fournisseur supprimé'
    when tg_table_name = 'products' and tg_op = 'INSERT' then 'Produit créé'
    when tg_table_name = 'products' and tg_op = 'UPDATE' then 'Produit modifié'
    when tg_table_name = 'products' then 'Produit supprimé'
    when tg_table_name = 'employees' and tg_op = 'INSERT' then 'Fiche employé créée'
    when tg_table_name = 'employees' and tg_op = 'UPDATE' then 'Fiche employé modifiée'
    when tg_table_name = 'employees' then 'Fiche employé supprimée'
    when tg_table_name = 'organization_members' and tg_op = 'INSERT' then 'Membre ajouté à l’entreprise'
    when tg_table_name = 'organization_members' and tg_op = 'UPDATE' and v_row->>'status' = 'terminated' then 'Départ d’un membre enregistré'
    when tg_table_name = 'organization_members' and tg_op = 'UPDATE' then 'Accès d’un membre modifié'
    when tg_table_name = 'organization_members' then 'Membre supprimé'
    when tg_table_name = 'invitations' and tg_op = 'INSERT' then 'Invitation créée'
    when tg_table_name = 'invitations' and tg_op = 'UPDATE' then 'Invitation mise à jour'
    else 'Action enregistrée'
  end;

  v_details := jsonb_strip_nulls(jsonb_build_object(
    'status', v_row->>'status',
    'number', coalesce(v_row->>'sale_number',v_row->>'invoice_number',v_row->>'quote_number',v_row->>'employee_number'),
    'name', v_row->>'name',
    'category', v_row->>'category',
    'description', v_row->>'description',
    'vendor', v_row->>'vendor',
    'amount_minor', coalesce(v_row->>'amount_minor',v_row->>'total_minor'),
    'currency', v_row->>'currency',
    'payment_method', v_row->>'payment_method',
    'movement_type', v_row->>'movement_type',
    'quantity_delta', v_row->>'quantity_delta',
    'reference_type', v_row->>'reference_type',
    'departure_reason', v_row->>'departure_reason',
    'departure_date', v_row->>'departure_date',
    'role_id', v_row->>'role_id',
    'period_start', v_row->>'period_start',
    'period_end', v_row->>'period_end'
  ));

  if v_org_id is not null then
    insert into public.activity_events(organization_id,location_id,actor_id,event_type,entity_type,entity_id,summary,visibility,details)
    values(v_org_id,v_location_id,v_actor_id,lower(tg_table_name || '.' || tg_op),tg_table_name,v_entity_id,v_summary,v_visibility,v_details);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists activity_capture_budgets on public.budgets;
create trigger activity_capture_budgets after insert or update or delete on public.budgets for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_customers on public.customers;
create trigger activity_capture_customers after insert or update or delete on public.customers for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_suppliers on public.suppliers;
create trigger activity_capture_suppliers after insert or update or delete on public.suppliers for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_quotes on public.quotes;
create trigger activity_capture_quotes after insert or update or delete on public.quotes for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_sale_payments on public.sale_payments;
create trigger activity_capture_sale_payments after insert or update or delete on public.sale_payments for each row execute function private.capture_activity_event();
drop trigger if exists activity_capture_invoice_payments on public.invoice_payments;
create trigger activity_capture_invoice_payments after insert or update or delete on public.invoice_payments for each row execute function private.capture_activity_event();

-- Backfill creation-time entries so the journal also contains existing records.
insert into public.activity_events(organization_id,location_id,actor_id,event_type,entity_type,entity_id,summary,visibility,details,created_at)
select e.organization_id,e.location_id,e.created_by,'expenses.insert','expenses',e.id,'Dépense enregistrée','finance',
  jsonb_strip_nulls(jsonb_build_object('category',e.category,'description',e.description,'vendor',e.vendor,'amount_minor',e.amount_minor,'currency',e.currency,'payment_method',e.payment_method)),e.created_at
from public.expenses e where not exists(select 1 from public.activity_events a where a.entity_type='expenses' and a.entity_id=e.id)
union all
select r.organization_id,r.location_id,r.created_by,'other_revenues.insert','other_revenues',r.id,'Autre revenu enregistré','finance',
  jsonb_strip_nulls(jsonb_build_object('category',r.category,'description',r.description,'amount_minor',r.amount_minor,'currency',r.currency,'payment_method',r.payment_method)),r.created_at
from public.other_revenues r where not exists(select 1 from public.activity_events a where a.entity_type='other_revenues' and a.entity_id=r.id)
union all
select s.organization_id,s.location_id,s.created_by,'sales.insert','sales',s.id,'Vente enregistrée','sales',
  jsonb_strip_nulls(jsonb_build_object('number',s.sale_number,'status',s.status,'amount_minor',s.total_minor,'currency',s.currency)),s.created_at
from public.sales s where not exists(select 1 from public.activity_events a where a.entity_type='sales' and a.entity_id=s.id)
union all
select m.organization_id,m.location_id,m.created_by,'inventory_movements.insert','inventory_movements',m.id,'Mouvement de stock / achat enregistré','inventory',
  jsonb_strip_nulls(jsonb_build_object('movement_type',m.movement_type,'quantity_delta',m.quantity_delta,'reference_type',m.reference_type)),m.created_at
from public.inventory_movements m where not exists(select 1 from public.activity_events a where a.entity_type='inventory_movements' and a.entity_id=m.id)
union all
select i.organization_id,i.location_id,i.created_by,'invoices.insert','invoices',i.id,'Facture enregistrée','finance',
  jsonb_strip_nulls(jsonb_build_object('number',i.invoice_number,'status',i.status,'amount_minor',i.total_minor,'currency',i.currency)),i.created_at
from public.invoices i where not exists(select 1 from public.activity_events a where a.entity_type='invoices' and a.entity_id=i.id)
union all
select q.organization_id,q.location_id,q.created_by,'quotes.insert','quotes',q.id,'Devis enregistré','sales',
  jsonb_strip_nulls(jsonb_build_object('number',q.quote_number,'status',q.status,'amount_minor',q.total_minor,'currency',q.currency)),q.created_at
from public.quotes q where not exists(select 1 from public.activity_events a where a.entity_type='quotes' and a.entity_id=q.id)
union all
select b.organization_id,b.location_id,b.created_by,'budgets.insert','budgets',b.id,'Budget enregistré','finance',
  jsonb_strip_nulls(jsonb_build_object('category',b.category,'status',b.status,'amount_minor',b.amount_minor,'currency',b.currency,'period_start',b.period_start,'period_end',b.period_end)),b.created_at
from public.budgets b where not exists(select 1 from public.activity_events a where a.entity_type='budgets' and a.entity_id=b.id)
union all
select p.organization_id,p.location_id,p.created_by,'sale_payments.insert','sale_payments',p.id,'Paiement de vente enregistré','finance',
  jsonb_strip_nulls(jsonb_build_object('status',p.status,'amount_minor',p.amount_minor,'currency',p.currency,'payment_method',p.payment_method)),p.created_at
from public.sale_payments p where not exists(select 1 from public.activity_events a where a.entity_type='sale_payments' and a.entity_id=p.id)
union all
select p.organization_id,p.location_id,p.created_by,'invoice_payments.insert','invoice_payments',p.id,'Paiement de facture enregistré','finance',
  jsonb_strip_nulls(jsonb_build_object('amount_minor',p.amount_minor,'currency',p.currency,'payment_method',p.payment_method)),p.created_at
from public.invoice_payments p where not exists(select 1 from public.activity_events a where a.entity_type='invoice_payments' and a.entity_id=p.id);
