alter table public.pointages
  add column if not exists arrivee_by uuid references auth.users (id) on delete set null,
  add column if not exists depart_by uuid references auth.users (id) on delete set null;

create index if not exists pointages_arrivee_by_idx on public.pointages (arrivee_by);
create index if not exists pointages_depart_by_idx on public.pointages (depart_by);

create or replace function public.record_attendance(
  p_member_id uuid,
  p_action text,
  p_actor_id uuid,
  p_jour date,
  p_heure time
)
returns public.pointages
language plpgsql
security definer
set search_path = public
as $$
declare
  member_row public.membres;
  attendance_row public.pointages;
begin
  select * into member_row
  from public.membres
  where id = p_member_id
  for update;
  if not found or member_row.statut <> 'actif' then
    raise exception using errcode = 'P0002', message = 'Membre actif introuvable.';
  end if;

  if p_action not in ('arrivee', 'depart') then
    raise exception using errcode = '23514', message = 'Le type de pointage est invalide.';
  end if;

  select * into attendance_row
  from public.pointages
  where membre_id = p_member_id and jour = p_jour
  for update;

  if p_action = 'arrivee' then
    if found and attendance_row.arrivee is not null then
      raise exception using errcode = '23514', message = 'L’arrivée de ce membre est déjà enregistrée.';
    end if;
    if found then
      update public.pointages
      set arrivee = p_heure, arrivee_by = p_actor_id
      where id = attendance_row.id
      returning * into attendance_row;
    else
      insert into public.pointages (membre_id, jour, arrivee, arrivee_by)
      values (p_member_id, p_jour, p_heure, p_actor_id)
      returning * into attendance_row;
    end if;
  else
    if not found or attendance_row.arrivee is null then
      raise exception using errcode = '23514', message = 'Enregistrez l’arrivée avant le départ.';
    end if;
    if attendance_row.depart is not null then
      raise exception using errcode = '23514', message = 'Le départ de ce membre est déjà enregistré.';
    end if;
    if p_heure < attendance_row.arrivee then
      raise exception using errcode = '23514', message = 'L’heure de départ ne peut pas précéder l’arrivée.';
    end if;
    update public.pointages
    set depart = p_heure, depart_by = p_actor_id
    where id = attendance_row.id
    returning * into attendance_row;
  end if;

  return attendance_row;
end;
$$;

revoke all on function public.record_attendance(uuid, text, uuid, date, time) from public, anon, authenticated;
grant execute on function public.record_attendance(uuid, text, uuid, date, time) to service_role;
