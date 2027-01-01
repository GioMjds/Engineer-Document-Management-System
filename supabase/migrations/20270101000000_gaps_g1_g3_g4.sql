-- Gaps G1, G3, G4 from docs/phase-1-scope-gap-analysis.md
-- Apply with: supabase migration up (or paste into SQL editor). NOT auto-applied.
-- After applying, check Dashboard > Storage > Policies: permissive policies are OR-ed,
-- so delete any pre-existing permissive bucket policies that conflict with the
-- edms_storage_* policies below.

-- =====================================================================
-- G1: expired NOC status
-- =====================================================================

-- Recreate any status_code-only CHECK constraint with 'expired' included.
-- Constraints that also mention expiry_date are left untouched.
do $$
declare
  r record;
begin
  for r in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'project_nocs'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%status_code%'
      and pg_get_constraintdef(con.oid) not ilike '%expiry_date%'
  loop
    execute format('alter table public.project_nocs drop constraint %I', r.conname);
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'project_nocs_status_code_check') then
    alter table public.project_nocs
      add constraint project_nocs_status_code_check
      check (status_code in (
        'not_started', 'applied', 'submitted',
        'pending_payment', 'pending_for_payment',
        'approved', 'obtained', 'rejected', 'expired', 'not_needed'
      ));
  end if;
end $$;

-- One-time backfill: approved permits past expiry become expired.
-- The daily cron route keeps this current from now on.
update public.project_nocs
set status_code = 'expired', updated_at = now()
where status_code = 'approved'
  and expiry_date is not null
  and expiry_date < current_date;

-- =====================================================================
-- G3: BIM coordination metadata on documents (current revision row)
-- =====================================================================

alter table public.documents
  add column if not exists bim_model_version text,
  add column if not exists lod_level text,
  add column if not exists bim_signoff_status text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_bim_metadata_check') then
    alter table public.documents
      add constraint documents_bim_metadata_check check (
        (bim_model_version is null or char_length(bim_model_version) <= 50)
        and (lod_level is null or lod_level in ('LOD100', 'LOD200', 'LOD300', 'LOD350', 'LOD400', 'LOD500'))
        and (bim_signoff_status is null or bim_signoff_status in ('not_required', 'pending', 'signed_off', 'rejected'))
      );
  end if;
end $$;

-- =====================================================================
-- G4: storage buckets and policies (documents, receipts, submissions)
-- =====================================================================

insert into storage.buckets (id, name, public)
values
  ('documents', 'documents', false),
  ('receipts', 'receipts', false),
  ('submissions', 'submissions', false)
on conflict (id) do update set public = false;

drop policy if exists edms_storage_select on storage.objects;
drop policy if exists edms_storage_insert on storage.objects;
drop policy if exists edms_storage_update on storage.objects;
drop policy if exists edms_storage_delete on storage.objects;

-- Read: owner folder, project-scoped document/NOC files, or specialist files
-- stored at specialists/<project_code>/...
create policy edms_storage_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('documents', 'receipts', 'submissions')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.documents d
        where d.file_path = storage.objects.name
          and d.project_id is not null
          and private.can_see_project(d.project_id)
      )
      or exists (
        select 1 from public.project_nocs pn
        where (pn.receipt_file_url = storage.objects.name or pn.file_url = storage.objects.name)
          and private.can_see_project(pn.project_id)
      )
      or exists (
        select 1 from public.projects p
        where p.code = (storage.foldername(storage.objects.name))[2]
          and private.can_see_project(p.id)
      )
    )
  );

-- Write: upload-capable roles only, into their own user folder.
create policy edms_storage_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('documents', 'receipts', 'submissions')
    and (storage.foldername(name))[1] = auth.uid()::text
    and private.has_role(array['admin', 'authority_engineer', 'engineer', 'dc'])
  );

create policy edms_storage_update
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('documents', 'receipts', 'submissions')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('documents', 'receipts', 'submissions')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy edms_storage_delete
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('documents', 'receipts', 'submissions')
    and (storage.foldername(name))[1] = auth.uid()::text
  );
