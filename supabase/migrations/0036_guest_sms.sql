begin;
alter table public.production_guests add column if not exists sms_invitation_status text not null default 'not_sent' check(sms_invitation_status in ('not_sent','sending','accepted','rejected','unknown'));
alter table public.production_guests add column if not exists sms_invitation_uuid text;
alter table public.production_guests add column if not exists sms_invitation_attempted_at timestamptz;
alter table public.production_guests add column if not exists sms_invitation_accepted_at timestamptz;
alter table public.production_guests add column if not exists sms_invitation_actor uuid references public.profiles(id) on delete set null;
commit;
