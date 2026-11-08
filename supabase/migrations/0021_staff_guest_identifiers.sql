-- Immutable, collision-resistant TV+ identifiers, assigned server-side.
create sequence if not exists public.tvplus_staff_number_seq;
create sequence if not exists public.tvplus_guest_number_seq;
alter table public.profiles add column if not exists matricule text;
alter table public.production_guests add column if not exists guest_reference text;
create unique index if not exists profiles_matricule_unique on public.profiles(matricule);
create unique index if not exists production_guests_reference_unique on public.production_guests(guest_reference);

create or replace function public.tvplus_assign_staff_matricule()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.matricule := 'TVP-' || lpad(nextval('public.tvplus_staff_number_seq')::text, 7, '0');
  elsif new.matricule is distinct from old.matricule then
    raise exception 'Le matricule du personnel est immuable';
  end if;
  return new;
end $$;
drop trigger if exists tvplus_assign_staff_matricule on public.profiles;
create trigger tvplus_assign_staff_matricule before insert or update on public.profiles
for each row execute function public.tvplus_assign_staff_matricule();

create or replace function public.tvplus_assign_guest_reference()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.guest_reference := 'TVP-INV-' || lpad(nextval('public.tvplus_guest_number_seq')::text, 7, '0');
  elsif new.guest_reference is distinct from old.guest_reference then
    raise exception 'La référence invité est immuable';
  end if;
  return new;
end $$;
drop trigger if exists tvplus_assign_guest_reference on public.production_guests;
create trigger tvplus_assign_guest_reference before insert or update on public.production_guests
for each row execute function public.tvplus_assign_guest_reference();

-- Backfill existing records without changing their existing identifiers.
update public.profiles set matricule = 'TVP-' || lpad(nextval('public.tvplus_staff_number_seq')::text, 7, '0') where matricule is null;
update public.production_guests set guest_reference = 'TVP-INV-' || lpad(nextval('public.tvplus_guest_number_seq')::text, 7, '0') where guest_reference is null;