create table if not exists public.watch_feed_registry(label text primary key,source_id uuid not null references public.editorial_sources(id) on delete restrict);
alter table public.watch_feed_registry enable row level security;
revoke all on public.watch_feed_registry from anon,authenticated;
grant select on public.watch_feed_registry to service_role;
do $$ declare f record; sid uuid; begin
for f in select * from (values ('Gabon Media Time','https://gabonmediatime.com/feed/','Gabon'),
('Gabon Actu','https://gabonactu.com/feed/','Gabon'),
('Gabonreview','https://www.gabonreview.com/feed/','Gabon'),
('Direct Infos Gabon','https://directinfosgabon.com/feed/','Gabon'),
('Gabon Matin','https://gabonmatin.com/feed/','Gabon'),
('Infos Gabon','https://fr.infosgabon.com/feed/','Gabon'),
('Gabonews','https://www.gabonews.com/spip.php?page=backend','Gabon'),
('Agence gabonaise de presse','https://agpgabon.ga/feed/','Gabon'),
('Africanews','https://fr.africanews.com/feed/rss','Afrique'),
('AllAfrica','https://fr.allafrica.com/tools/headlines/rdf/latest/headlines.rdf','Afrique'),
('RFI Afrique','https://www.rfi.fr/fr/afrique/rss','Afrique')) as v(label,url,country) loop
 select id into sid from public.editorial_sources where name=f.label and url=f.url and not confidential and archived_at is null order by created_at limit 1;
 if sid is null then insert into public.editorial_sources(name,source_type,url,country,reliability) values(f.label,'media',f.url,f.country,'inconnue') returning id into sid; end if;
 insert into public.watch_feed_registry(label,source_id) values(f.label,sid) on conflict(label) do nothing;
end loop;
end $$;
create or replace function public.link_collected_watch_source() returns trigger language plpgsql set search_path=public as $$
begin
 if new.ingest_key is not null then
 insert into public.editorial_watch_sources(watch_item_id,source_id,note)
 select new.id,source_id,'Collecte RSS automatique' from public.watch_feed_registry where label=new.source_label on conflict do nothing;
 end if;
 return new;
end $$;
revoke execute on function public.link_collected_watch_source() from public,anon,authenticated;
grant execute on function public.link_collected_watch_source() to service_role;
drop trigger if exists link_collected_watch_source on public.editorial_watch_items;
create trigger link_collected_watch_source after insert on public.editorial_watch_items for each row execute function public.link_collected_watch_source();
insert into public.editorial_watch_sources(watch_item_id,source_id,note)
select w.id,r.source_id,'Collecte RSS automatique' from public.editorial_watch_items w join public.watch_feed_registry r on r.label=w.source_label where w.ingest_key is not null on conflict do nothing;
