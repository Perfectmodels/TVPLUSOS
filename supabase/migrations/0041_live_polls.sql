begin;
create table if not exists public.production_polls(
 id uuid primary key default gen_random_uuid(),
 conductor_id uuid not null references public.production_conductors(id) on delete restrict,
 subject_id uuid not null unique references public.production_subjects(id) on delete restrict,
 question text not null check(length(trim(question)) between 5 and 255),
 token uuid not null unique default gen_random_uuid(),
 status text not null default 'draft' check(status in ('draft','open','closed')),
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 opened_at timestamptz,closed_at timestamptz
);
create table if not exists public.production_poll_candidates(
 id uuid primary key default gen_random_uuid(),
 poll_id uuid not null references public.production_polls(id) on delete restrict,
 speaker_id uuid references public.tv_speakers(id) on delete set null,
 name text not null,position integer not null,
 unique(poll_id,position),unique(poll_id,id)
);
create table if not exists public.production_poll_votes(
 poll_id uuid not null references public.production_polls(id) on delete restrict,
 candidate_id uuid not null,
 voter_hash text not null check(length(voter_hash)=64),
 created_at timestamptz not null default now(),
 primary key(poll_id,voter_hash),
 foreign key(poll_id,candidate_id) references public.production_poll_candidates(poll_id,id) on delete restrict
);
create index if not exists production_polls_edition_idx on public.production_polls(conductor_id);
create index if not exists production_poll_votes_recent_idx on public.production_poll_votes(poll_id,created_at);
alter table public.production_polls enable row level security;
alter table public.production_poll_candidates enable row level security;
alter table public.production_poll_votes enable row level security;
revoke all on public.production_polls,public.production_poll_candidates,public.production_poll_votes from public,anon,authenticated;
grant select,insert,update on public.production_polls to service_role;
grant select,insert on public.production_poll_candidates,public.production_poll_votes to service_role;
create or replace function public.create_production_poll(p_edition uuid,p_subject uuid,p_question text,p_actor uuid)
returns uuid language plpgsql security invoker set search_path='' as $fn$
declare s public.production_subjects; poll uuid; candidate uuid; candidate_name text; pos integer:=0;
begin
 if not exists(select 1 from public.production_conductors where id=p_edition and archived_at is null and workflow_state not in ('clos','archive')) then raise exception using errcode='23514',message='Édition indisponible.';end if;
 select * into s from public.production_subjects where id=p_subject and conductor_id=p_edition and archived_at is null for update;
 if not found or s.subject_type<>'plateau' or s.title not like '[Débat] %' or cardinality(s.booked_speaker_ids) not between 2 and 4 or (select count(distinct v) from unnest(s.booked_speaker_ids) v)<>cardinality(s.booked_speaker_ids) then raise exception using errcode='23514',message='Sélectionnez un débat avec 2 à 4 intervenants réservés.';end if;
 insert into public.production_polls(conductor_id,subject_id,question,created_by) values(p_edition,p_subject,trim(p_question),p_actor) returning id into poll;
 foreach candidate in array s.booked_speaker_ids loop
  select name into candidate_name from public.tv_speakers where id=candidate;
  if not found then raise exception using errcode='23514',message='Intervenant introuvable.';end if;
  insert into public.production_poll_candidates(poll_id,speaker_id,name,position) values(poll,candidate,candidate_name,pos);
  pos:=pos+1;
 end loop;
 return poll;
end $fn$;
create or replace function public.production_poll_results(p_poll uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('id',p.id,'question',p.question,'status',p.status,'total',(select count(*) from public.production_poll_votes where poll_id=p.id),'candidates',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'votes',(select count(*) from public.production_poll_votes v where v.poll_id=p.id and v.candidate_id=c.id)) order by c.position) from public.production_poll_candidates c where c.poll_id=p.id),'[]'::jsonb))
 from public.production_polls p where p.id=p_poll;
$fn$;
create or replace function public.record_production_vote(p_token uuid,p_candidate uuid,p_voter_hash text)
returns text language plpgsql security invoker set search_path='' as $fn$
declare p public.production_polls;
begin
 select * into p from public.production_polls where token=p_token for update;
 if not found or p.status<>'open' or not exists(select 1 from public.production_conductors where id=p.conductor_id and archived_at is null and workflow_state not in ('clos','archive')) then return 'closed';end if;
 if not exists(select 1 from public.production_poll_candidates where poll_id=p.id and id=p_candidate) then return 'invalid';end if;
 if exists(select 1 from public.production_poll_votes where poll_id=p.id and voter_hash=p_voter_hash) then return 'already';end if;
 if (select count(*) from public.production_poll_votes where poll_id=p.id and created_at>now()-interval '1 minute')>=600 then return 'rate';end if;
 insert into public.production_poll_votes(poll_id,candidate_id,voter_hash) values(p.id,p_candidate,p_voter_hash);
 return 'ok';
end $fn$;
revoke all on function public.create_production_poll(uuid,uuid,text,uuid),public.production_poll_results(uuid),public.record_production_vote(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_production_poll(uuid,uuid,text,uuid),public.production_poll_results(uuid),public.record_production_vote(uuid,uuid,text) to service_role;
commit;