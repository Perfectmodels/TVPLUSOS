begin;
create table public.editorial_archive_usage(
 id uuid primary key default gen_random_uuid(),
 archive_id uuid not null references public.editorial_archives(id) on delete restrict,
 subject_id uuid not null references public.production_subjects(id) on delete restrict,
 purpose text not null check(char_length(trim(purpose)) between 1 and 1000),
 rights_snapshot text not null check(char_length(trim(rights_snapshot)) between 1 and 2000),
 actor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(archive_id,subject_id)
);
alter table public.editorial_archive_usage enable row level security;
revoke all on public.editorial_archive_usage from public,anon,authenticated;
grant select,insert on public.editorial_archive_usage to service_role;
create or replace function public.link_editorial_archive_usage(p_archive uuid,p_subject uuid,p_purpose text,p_actor uuid)
returns public.editorial_archive_usage language plpgsql security invoker set search_path='' as $$
declare a public.editorial_archives; s public.production_subjects; result public.editorial_archive_usage;
begin
 select * into a from public.editorial_archives where id=p_archive and archived_at is null for share;
 if not found or length(trim(a.rights))=0 then raise exception using errcode='23514',message='Droits non renseignés ou archive indisponible.';end if;
 select * into s from public.production_subjects where id=p_subject and archived_at is null for share;
 if not found or s.archived_at is not null or p_actor is null or length(trim(coalesce(p_purpose,''))) not between 1 and 1000 then
 raise exception using errcode='23514',message='Sujet ou usage invalide.';end if;
 insert into public.editorial_archive_usage(archive_id,subject_id,purpose,rights_snapshot,actor_id)
 values(p_archive,p_subject,trim(p_purpose),a.rights,p_actor) returning * into result;
 return result;
end $$;
revoke all on function public.link_editorial_archive_usage(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.link_editorial_archive_usage(uuid,uuid,text,uuid) to service_role;
commit;
