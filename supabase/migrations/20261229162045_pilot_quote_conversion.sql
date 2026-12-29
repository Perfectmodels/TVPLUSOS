begin;
-- A quote conversion creates a draft invoice, not a payment or cash movement.
create function public.tv_pilot_quote_invoice(p_actor uuid,p_quote uuid,p_revision integer,p_due date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare q public.tv_pilot_records; v_invoice uuid; v_amount bigint; v_client uuid; v_title text;
begin
 if not exists(
   select 1 from public.profiles p where p.id=p_actor and p.role<>'en_attente'
    and (p.role_metier='president_directeur_general' or 'president_directeur_general'=any(p.role_metiers)
     or exists(select 1 from public.tv_pilot_access a where a.account_id=p.id and a.business_role='commercial'))
 ) then raise exception 'Habilitation commerciale requise' using errcode='42501'; end if;
 if p_due is null or p_due < (timezone('Africa/Libreville',now()))::date then raise exception 'Échéance invalide' using errcode='22023'; end if;
 select * into q from public.tv_pilot_records where id=p_quote and kind='quotes' for update;
 if not found then raise exception 'Devis introuvable' using errcode='22023'; end if;
 if q.revision<>p_revision then raise exception 'Version modifiée' using errcode='40001'; end if;
 if q.data->>'status' is distinct from 'Accepté' then raise exception 'Devis non accepté' using errcode='22023'; end if;
 if q.data ? 'invoice_id' or exists(select 1 from public.tv_pilot_records where kind='invoices' and unique_key='quote:'||p_quote::text) then
   raise exception 'Devis déjà converti' using errcode='23505';
 end if;
 if coalesce(q.data->>'amount','') !~ '^[0-9]{1,13}$' then raise exception 'Montant invalide' using errcode='22023'; end if;
 v_amount:=(q.data->>'amount')::bigint; if v_amount<=0 or v_amount>1000000000000 then raise exception 'Montant invalide' using errcode='22023'; end if;
 if coalesce(q.data->>'client','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Client invalide' using errcode='22023'; end if;
 v_client:=(q.data->>'client')::uuid;
 if not exists(select 1 from public.tv_pilot_records where id=v_client and kind='clients') then raise exception 'Client introuvable' using errcode='22023'; end if;
 v_title:=btrim(coalesce(q.data->>'title',''));
 if length(v_title)=0 or length(v_title)>220 then raise exception 'Intitulé invalide' using errcode='22023'; end if;
 insert into public.tv_pilot_records(kind,service,data,unique_key,created_by)
 values('invoices','Commercial',jsonb_build_object('client',v_client,'title',v_title,'amount',v_amount,'due',p_due,'status','Brouillon','paid',0,'source_quote',p_quote,'notes','Facture issue d’un devis accepté'), 'quote:'||p_quote::text,p_actor)
 returning id into v_invoice;
 update public.tv_pilot_records set data=data||jsonb_build_object('invoice_id',v_invoice),revision=revision+1,updated_at=now() where id=p_quote;
 insert into public.tv_pilot_audit(actor_id,action,kind,record_id,detail) values
  (p_actor,'Conversion en facture','quotes',p_quote,'Devis accepté converti en brouillon de facture'),
  (p_actor,'Facture créée depuis devis','invoices',v_invoice,'Brouillon, aucun encaissement');
 return v_invoice;
end $$;
revoke all on function public.tv_pilot_quote_invoice(uuid,uuid,integer,date) from public,anon,authenticated;
grant execute on function public.tv_pilot_quote_invoice(uuid,uuid,integer,date) to service_role;
commit;
