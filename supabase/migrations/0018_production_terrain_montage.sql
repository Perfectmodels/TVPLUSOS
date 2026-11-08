-- Extend the existing editorial production workflow with field and editing stages.
-- Apply to the TV+A OS Supabase project only after reviewing existing migrations.
alter table public.production_subjects
  drop constraint if exists production_subjects_workflow_state_check;

alter table public.production_subjects
  add constraint production_subjects_workflow_state_check
  check (workflow_state in (
    'a_ecrire', 'en_redaction', 'terrain', 'montage', 'validation', 'livre', 'diffuse'
  ));
