alter table public.production_conductors
  add column if not exists presenter_id uuid references public.profiles (id) on delete set null;

create index if not exists production_conductors_presenter_air_date_idx
  on public.production_conductors (presenter_id, air_date)
  where archived_at is null and presenter_id is not null;
