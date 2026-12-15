begin;
alter table public.production_conductors
 add column if not exists presenter_name text not null default '' check(length(presenter_name)<=200),
 add column if not exists opening_text text not null default '' check(length(opening_text)<=5000),
 add column if not exists closing_text text not null default '' check(length(closing_text)<=5000),
 add column if not exists copied_from uuid references public.production_conductors(id) on delete set null;
create index if not exists production_copy_source on public.production_conductors(copied_from);
create unique index if not exists production_one_show_day on public.production_conductors(show_id,air_date) where show_id is not null and show_id <> 'custom' and archived_at is null;
create or replace function public.create_tv_edition(h jsonb, lines jsonb) returns public.production_conductors
language plpgsql security invoker set search_path='' as $$
declare c public.production_conductors;
begin
 c:=public.create_structured_conductor(h,lines);
 update public.production_conductors set presenter_name=coalesce(h->>'presenter_name',''),opening_text=coalesce(h->>'opening_text',''),closing_text=coalesce(h->>'closing_text','')
 where id=c.id returning * into c;
 return c;
end $$;
create or replace function public.copy_tv_edition(src uuid, airdate date, actor uuid) returns public.production_conductors
language plpgsql security invoker set search_path='' as $$
declare c public.production_conductors; d public.production_conductors;
begin
 select * into strict c from public.production_conductors where id=src for update;
 if c.show_id is null or airdate=c.air_date then raise exception 'Choisissez une autre date pour cette émission'; end if;
 insert into public.production_conductors(name,air_date,created_by,show_id,planned_start,planned_duration_seconds,edition_theme,presenter_name,opening_text,closing_text,copied_from)
 values(regexp_replace(c.name,' · N°[0-9]+$',''),airdate,actor,c.show_id,c.planned_start,c.planned_duration_seconds,c.edition_theme,c.presenter_name,c.opening_text,c.closing_text,c.id) returning * into d;
 insert into public.production_subjects(conductor_id,position,show_name,subject_type,title,angle,duration_seconds,guest_names,script,studio_notes,camera_source,block_id,block_title,created_by,updated_by)
 select d.id,row_number() over(order by position,id)-1,show_name,subject_type,title,angle,duration_seconds,guest_names,script,studio_notes,camera_source,block_id,block_title,actor,actor
 from public.production_subjects where conductor_id=c.id and archived_at is null;
 return d;
end $$;
create or replace function public.order_tv_sequences(edition uuid, ids uuid[], actor uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.production_conductors where id=edition and archived_at is null and workflow_state not in ('clos','archive','verrouille') for update;
 if not found or (select array_agg(id order by id) from public.production_subjects where conductor_id=edition and archived_at is null) is distinct from (select array_agg(x order by x) from unnest(ids) x) then raise exception 'Édition modifiée, rechargez le conducteur'; end if;
 update public.production_subjects s set position=p.n-1,updated_by=actor,updated_at=now() from unnest(ids) with ordinality p(id,n)
 where s.id=p.id and s.conductor_id=edition and s.position<>p.n-1;
end $$;
revoke all on function public.create_tv_edition(jsonb,jsonb),public.copy_tv_edition(uuid,date,uuid),public.order_tv_sequences(uuid,uuid[],uuid) from public,anon,authenticated;
grant execute on function public.create_tv_edition(jsonb,jsonb),public.copy_tv_edition(uuid,date,uuid),public.order_tv_sequences(uuid,uuid[],uuid) to service_role;
notify pgrst,'reload schema';
commit;