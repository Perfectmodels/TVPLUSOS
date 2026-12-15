begin;
insert into public.tv_speakers(legacy_id,name,occupation,email,phone)
select r->>0,trim(concat_ws(' ',coalesce(nullif(r->>4,''),r->>19),coalesce(nullif(r->>5,''),r->>20))),
coalesce(nullif(r->>7,''),r->>8,''),coalesce(r->>21,''),coalesce(nullif(r->>14,''),r->>22,'')
from tvplus_archive.mysql_20261215 cross join lateral jsonb_array_elements(records) r where source='intervenants' on conflict(legacy_id) do nothing;
with raw as (select r,md5('tvplu2877988/conducteurs/'||(r->>4)) h from tvplus_archive.mysql_20261215 cross join lateral jsonb_array_elements(records) r where source='parcours_intervenants')
insert into public.tv_speaker_visits(legacy_id,speaker_id,conductor_id,legacy_conductor,legacy_sequence,milestones)
select r->>0,s.id,c.id,r->>4,r->>3,jsonb_strip_nulls(jsonb_build_object('invitation',r->>6,'confirmation',r->>7,'qr',r->>8,'trajet',r->>9,'accueil',r->>10,'attente',r->>11,'maquillage',r->>12,'pret',r->>13,'plateau',r->>14,'fin',r->>15))
from raw join public.tv_speakers s on s.legacy_id=r->>2 left join public.production_conductors c on c.id=(case when h ~ '^.{12}[1-5]...[89ab]' then h else overlay(overlay(h placing '3' from 13 for 1) placing 'a' from 17 for 1) end)::uuid on conflict(legacy_id) do nothing;
commit;