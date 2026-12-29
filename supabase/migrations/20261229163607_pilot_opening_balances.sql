begin;
-- Opening balances are an explicitly dated, reviewed accounting reference, not a money movement.
alter table public.tv_pilot_records drop constraint tv_pilot_records_kind_check;
alter table public.tv_pilot_records add constraint tv_pilot_records_kind_check
 check(kind in ('hrcontracts','leaves','objectives','payroll','clients','prospects','contracts','quotes','invoices','expenses','transactions','budgets','docs','requests','opening_balances'));
alter table public.tv_pilot_records add constraint tv_pilot_opening_balance_fields check(
 kind<>'opening_balances' or (
 coalesce(data->>'account','') in ('Banque','Caisse','Mobile Money') and
 coalesce(data->>'date','') ~ '^\d{4}-\d{2}-\d{2}$' and
 coalesce(jsonb_typeof(data->'amount')='number',false) and (data->>'amount') ~ '^-?[0-9]+$' and
 (data->>'amount')::numeric between -1000000000000 and 1000000000000 and
 (data->>'account'='Banque' or (data->>'amount')::numeric>=0) and
 coalesce(data->>'proof','')<>'' and
 coalesce(data->>'status','') in ('Brouillon','Validé') and
 unique_key is not null and unique_key=(data->>'account')||'|'||(data->>'date')
 ));
commit;
