begin;
create table if not exists public.production_guest_invitation_links(
 guest_id uuid primary key references public.production_guests(id) on delete cascade,
 token uuid not null unique default gen_random_uuid(),
 expires_at timestamptz not null,
 response text not null default 'pending' check(response in ('pending','confirmed','declined')),
 responded_at timestamptz,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
alter table public.production_guest_invitation_links enable row level security;
revoke all on public.production_guest_invitation_links from public,anon,authenticated;
grant select,insert,update on public.production_guest_invitation_links to service_role;
create or replace function public.create_guest_confirmation_link(p_guest uuid,p_actor uuid)
returns public.production_guest_invitation_links language plpgsql security invoker set search_path='' as $fn$
declare g public.production_guests; l public.production_guest_invitation_links;
begin
 select * into g from public.production_guests where id=p_guest and archived_at is null for update;
 if not found or g.stage<>'invite_sent' or g.air_date<(now() at time zone 'Africa/Libreville')::date then
 raise exception using errcode='23514',message='Invitation indisponible pour cette édition.';end if;
 insert into public.production_guest_invitation_links(guest_id,expires_at,created_by) values(p_guest,least(now()+interval '7 days',((g.air_date+1)::timestamp at time zone 'Africa/Libreville')),p_actor)
 on conflict(guest_id) do update set token=gen_random_uuid(),expires_at=excluded.expires_at,created_by=p_actor,created_at=now()
 where public.production_guest_invitation_links.expires_at<=now() and public.production_guest_invitation_links.response='pending';
 select * into l from public.production_guest_invitation_links where guest_id=p_guest;
 return l;
end $fn$;
create or replace function public.respond_guest_confirmation(p_token uuid,p_confirm boolean)
returns text language plpgsql security invoker set search_path='' as $fn$
declare l public.production_guest_invitation_links; g public.production_guests;
begin
 select * into l from public.production_guest_invitation_links where token=p_token;
 if not found or l.expires_at<=now() then return 'expired';end if;
 select * into g from public.production_guests where id=l.guest_id and archived_at is null for update;
 if not found then return 'expired';end if;
 select * into l from public.production_guest_invitation_links where token=p_token and guest_id=g.id for update;
 if not found or l.expires_at<=now() then return 'expired';end if;
 if l.response<>'pending' then return l.response;end if;
 if g.stage<>'invite_sent' then return 'closed';end if;
 update public.production_guest_invitation_links set response=case when p_confirm then 'confirmed' else 'declined' end,responded_at=now() where guest_id=g.id;
 if p_confirm then update public.production_guests set stage='confirmed',confirmed_at=now(),updated_at=now() where id=g.id;return 'confirmed';end if;
 return 'declined';
end $fn$;
revoke all on function public.create_guest_confirmation_link(uuid,uuid),public.respond_guest_confirmation(uuid,boolean) from public,anon,authenticated;
grant execute on function public.create_guest_confirmation_link(uuid,uuid),public.respond_guest_confirmation(uuid,boolean) to service_role;
commit;