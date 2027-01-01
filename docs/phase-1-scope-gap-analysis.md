# Phase 1 Scope and Gap Analysis

> **Status date:** 2027-01-01
> **Basis:** audit of working-tree code against `docs/specs/roles/`, `docs/role-guides.md`, and the workflow guides in this folder.
> **Supersedes:** previous version of this file. The old text contradicted itself (pending items listed as resolved in later sections) and is replaced in full.
> **Companion docs:** `docs/specs/roles/00-foundation.md` to `07-ceo.md`, `docs/role-guides.md`, `docs/activity-log.md`. This file is the status summary; those files hold the detail.

## 1. Executive verdict

Phase 1 is functionally implemented. All seven roles, the document and review pipelines, the NOC matrix and tracker, the lifecycle stage gates, and email notifications exist in code. The remaining gaps are narrow: one missing database status flip, a placeholder notification center, deferred BIM metadata, and lost verification evidence.

Three caveats apply to everything below:

- "Implemented" means present in this repository. Whether every migration is applied to the live Supabase project, and whether GitHub Actions secrets and SMTP credentials are set, cannot be proven from the repo.
- The automated suites previously cited (`scripts/verify-*.ts`) were deleted in commit `d8a95c9`. Current test coverage is two unit-test files, 15 tests, all passing.
- `docs/screenshots/` and `docs/superpowers/plans|specs/` are empty. Demo and planning material referenced elsewhere does not exist in the repo.

## 2. Corrections to the previous version

The previous gap analysis marked the following as pending. All five are now implemented (mechanisms differ from the spec in two cases):

| Old claim                                  | Actual state                                                                                                                                                                                                             |
| :----------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project template NOC instantiator missing  | Done. `createProject` clones `noc_matrix_items` and their requirements into `project_nocs` / `project_noc_requirements` (`app/actions/admin.ts`).                                                                        |
| Project code auto-incrementer missing      | Done, differently. `getNextProjectCode` computes max sequence + 1 per year prefix; it does not use the `project_code_counters` table.                                                                                    |
| Engineer discipline restriction unenforced | Done. `uploadDocument` rejects uploads outside the caller's assigned `project_members.discipline` (`app/actions/documents.ts`).                                                                                          |
| Review queue disconnect                    | Done. `submitResidentEngineerReview` / `submitAreaManagerReview` write `document_reviews`, transition status, and audit-log (`app/actions/reviews.ts`).                                                                  |
| Expiry cron and email dispatcher pending   | Done, differently. No `pg_cron` or Resend: a daily GitHub Actions workflow calls `/api/cron/noc-expiry`, which emails via Brevo SMTP (nodemailer). Approved/rejected events email immediately from `app/actions/noc.ts`. |

Also corrected: the lifecycle has **four** stages in code (`Pre-Construction`, `Construction`, `Handover`, `Completed` — `types/noc.ts`), not three. Docs that say three are stale.

## 3. Implemented

### 3.1 Foundation and security

- Seven canonical roles (`admin`, `ceo`, `area_manager`, `resident_engineer`, `authority_engineer`, `engineer`, `dc`) in `lib/permissions.ts`, with per-role RLS migrations in `supabase/migrations/`.
- Dual-layer enforcement: capability checks in server actions (`requireCan`) plus `private.has_role()` / `private.can_see_project()` in Postgres.
- Financial split: contractor sum in `public.projects`; consultant sum in `public.project_confidential`, readable only by admin, CEO, and area manager.
- Audit log table with admin-only read, plus a dedicated `/audit-logs` page.

### 3.2 Identity and user administration

- Login, forgot/reset/set-password, confirm routes under `app/(auth)/`.
- Admin invite with branded SMTP email, resend-invite, role change with self-demotion and last-admin guards, user archive/reactivate (`app/actions/admin.ts`, `app/(app)/users/`).
- Account page at `/account`.

### 3.3 Projects

- Registration at `/projects/new`: sequential code with availability check, master-authority selection, contract sums and schedules, quick-register or two-phase staffing with searchable assignee popovers.
- Template instantiation of statutory NOCs and checklist requirements per selected authority, with audit count.
- Post-registration team management (`ProjectTeamDialog`), project documents view.
- Safe project deletion: impact pre-flight counts, archive vs permanent purge behind typed code confirmation, restore — `deleteProjectAction` / `restoreProjectAction`, archived-projects section in `/archive`.

### 3.4 Documents and specialists

- Upload R00 to the `documents` storage bucket, discipline-scope enforcement for engineers, in-place edit (admin/DC; authority engineer own files), revision upload R01+ after rejection, soft archive and restore, admin-only permanent purge (`app/actions/documents.ts`).
- Same-origin download route `/api/documents/[id]/download` and blob-download helper, fixing cross-origin download failures.
- Third-party specialist studies (Vertical Transportation, Traffic Impact, Green Building, Topographical, Geotechnical): real file upload to storage, revision indexing, RE approve / reject with mandatory remarks, downloads (`app/actions/specialists.ts`).

### 3.5 Review workflow

- RE Level-1: approve direct to `ready_for_authority`, escalate to AM, or reject with mandatory comment.
- AM Level-2: approve or reject escalated drawings, and submitted drawings where no RE is assigned.
- Every decision writes `document_reviews` and `audit_log`.

### 3.6 NOC matrix and tracker

- `/noc-matrix` workspace: authority tabs, item editor with checklist builder and prerequisite picker, revision timeline, atomic propagation RPC so edits cascade to unobtained project NOCs only.
- `/authorities` page: dynamic master/reviewing authority CRUD (`app/actions/authorities.ts`) — newer than the role specs.
- `/noc-tracker/[projectID]`: statutory checklist, submission logging, fee recording (amount, payer, receipt), authority decision (approved with expiry or permanent clearance, rejected with reason), resubmission flow keeping rejection history (`noc_resubmission_history`), custom requirement add/delete.
- Prerequisite blocking with admin-only sequence override (minimum 5-character justification in code; older docs say 15 — see §5).
- Discipline progress and authority stages editable in the tracker, persisted to `projects.milestones`; dashboard versions are read-only.

### 3.7 Lifecycle and stage gates

- Four-stage stepper with gate readiness engine (`lib/project-lifecycle.ts`): milestone dates, specialist-study, authority-NOC, and document prerequisites.
- Custom stage-gate prerequisites with dynamic categories, mandatory flags, toggle/delete.
- Role-gated advancement with advisory override; `Completed` is terminal and excluded from expiry radars.

### 3.8 Dashboard

- Executive KPIs, portfolio financials (contractor vs confidential consultant), lifecycle progress, review backlog.
- Expiry radar: amber inside 14 days, red lapsed, permanent clearances and completed projects excluded. CEO view is fully read-only (no `project.view` capability).

### 3.9 Notifications and shell

- Email (Brevo SMTP): invite, password reset, NOC approved/rejected immediately, NOC expiry warning and lapsed via daily cron route with per-group dedupe ledger in `audit_log`; recipients split into staff / client / contractor groups (`lib/email/noc-notifications.ts`).
- PWA: service worker, offline page/status, web-push subscriptions (`app/api/push/subscribe`, `components/pwa/`).
- Shell: collapsible sidebar (`Ctrl+B`), command palette (`Ctrl+K`), theme toggle, notifications popover shell (see gap G2).

## 4. Not implemented and partial gaps

| #   | Gap                                         | Evidence                                                                                                                                                                                                                                                                                                                     | Impact                                                                                                                       |
| :-- | :------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| G1  | No database flip to `expired` status        | Cron route only sends email; no migration or job updates `project_nocs.status_code` to `expired`. UI derives lapsed state from `expiry_date` (`lib/noc-tracker.ts`).                                                                                                                                                         | Queries filtering `status_code = 'expired'` return zero rows. Reporting and any status-based automation miss lapsed permits. |
| G2  | In-app notification center is a placeholder | `components/layout/notifications-popover.tsx` renders "To build soon / Phase 2" with no alert list. Web-push toggle exists, but there is no in-app feed.                                                                                                                                                                     | Users get email/push only; bell/dots imply a feed that does not exist.                                                       |
| G3  | BIM / LOD metadata absent                   | No model-version or LOD fields in schema or UI; BIM files can be uploaded as documents only.                                                                                                                                                                                                                                 | Federated-model coordination and LOD sign-off from the business brief remain deferred.                                       |
| G4  | Storage bucket policies not in repo         | No migration creates `receipts` or `submissions` buckets or their policies; only the `documents` bucket is referenced in code.                                                                                                                                                                                               | Bucket hardening claimed in earlier docs is unverifiable from the repo; may be dashboard-configured or missing.              |
| G5  | Verification evidence lost                  | `scripts/verify-*.ts` and `scripts/seed-26002-mvp.ts` deleted (`d8a95c9`). All `TC-*` acceptance boxes in `docs/specs/roles/` are unchecked. Remaining tests: `lib/project-status.test.ts`, `lib/email/noc-email-logic.test.ts` — 15/15 passing (`pnpm test`).                                                               | Role/security behaviour has no executable regression suite. Claims of "100% pass" in old docs no longer reproduce.           |
| G6  | Broken references in companion docs         | `CVTEC_EDMS.md` (cited as baseline) does not exist. `docs/mvp-presentation-workflow.md` reset/verify commands point at deleted scripts. `docs/screenshots/` and `docs/superpowers/` are empty. Workflow docs disagree on 3 vs 4 stages. `docs/activity-log.md` stops before the Nov 7–8 push/PWA/authorities/hardening work. | Demo cannot be reproduced from the repo alone; readers hit dead links.                                                       |
| G7  | Spec drift in minor rules                   | Sequence override minimum is 5 characters in code, 15 in older docs. `recordNocFeePayment` accepts only `client`/`contractor` payers, while the tracker action and UI also accept `consultant_advance`. `noc.matrix.view` is admin/AE/DC in code, all-roles in `00-foundation.md` §3.1.                                      | Two fee actions behave differently; spec readers get wrong limits.                                                           |
| G8  | Live-environment readiness unproven         | Cron depends on GitHub secrets (`APP_URL`, `CRON_SECRET`), SMTP env, and applied migrations. None are checkable from the repo.                                                                                                                                                                                               | Expiry emails may silently not fire in production until secrets/env are confirmed.                                           |

## 5. Role alignment summary

Detail lives in `docs/role-guides.md` and `docs/specs/roles/`. Summary of what the code enforces:

| Capability                  | Admin |         CEO          | Area Mgr | Resident Eng | Authority Eng  |    Engineer    | Doc Controller |
| :-------------------------- | :---: | :------------------: | :------: | :----------: | :------------: | :------------: | :------------: |
| See all projects            |  Yes  | Yes (dashboard only) |   Yes    |   Assigned   |    Assigned    |    Assigned    |    Assigned    |
| Upload drawing              |  Yes  |          No          |    No    |      No      | Own discipline | Own discipline |      Yes       |
| Edit / archive document     |  Yes  |          No          |    No    |      No      | Own files only |       No       |      Yes       |
| Review Level-1 / Level-2    |  Any  |          No          | Level-2  |   Level-1    |       No       |       No       |       No       |
| NOC tracker update / fees   |  Yes  |          No          |    No    |      No      |      Yes       |       No       |      Yes       |
| NOC matrix edit             |  Yes  |          No          |    No    |      No      |      Yes       |       No       |      Yes       |
| Sequence override           |  Yes  |          No          |    No    |      No      |       No       |       No       |       No       |
| Advance lifecycle stage     |  Yes  |          No          |   Yes    |     Yes      |       No       |       No       |       No       |
| Consultant amount           |  Yes  |         Yes          |   Yes    |      No      |       No       |       No       |       No       |
| User administration / purge |  Yes  |          No          |    No    |      No      |       No       |       No       |       No       |

External parties (client, contractor) have no login; they receive email only (`EXTERNAL_*` in `lib/permissions.ts`).

## 6. Backlog in priority order

**P0 — correctness**

1. Flip `status_code` to `expired` in the cron route (or a migration view/job) when `expiry_date` passes, excluding permanent clearances and archived projects. Closes G1.
2. Confirm live environment: migrations applied, GitHub secrets set, SMTP working, one manual cron dispatch. Closes G8.

**P1 — trust and evidence**

3. Replace deleted verify scripts: convert the `TC-*` acceptance cases in `docs/specs/roles/` into automated tests (server-action and RLS level), then tick the boxes. Closes G5.
4. Fix companion docs: remove or restore `CVTEC_EDMS.md` references, update stage count to four everywhere, fix override minimum (5 chars), align fee-payer enums, refresh `activity-log.md`. Closes G6/G7. Add screenshots or delete the folders.
5. Audit storage buckets in Supabase and record policies as a migration. Closes G4.

**P2 — product**

6. Build the in-app notification center feed (or remove the bell placeholder until ready). Closes G2.
7. Add BIM metadata (model version, LOD level, sign-off status) to document revisions if the business brief still requires it. Closes G3.

Deferred by design (unchanged from business brief): deep CAD/BIM federation, external party logins (explicitly excluded).

## 7. Testing status

- Command: `pnpm test` (`node --test "lib/**/*.test.ts"`).
- Result at audit date: 15 tests, 15 pass, 0 fail.
- Covered: expiry email logic (14-day warning, lapsed, permanent, dedupe keys, recipient merge, subject escaping), specialist-upload role denial, lifecycle label round-trip, stage advance stopping at `Completed`.
- Not covered: server actions, RLS policies, matrix propagation RPC, email delivery, UI flows. These were covered by the deleted `verify-*.ts` scripts.

## 8. Assumptions

- Repository code is the source of truth where docs and code disagree.
- Deletion of verify/seed scripts in `d8a95c9` was intentional; they are treated as gone, not as a regression.
- Live Supabase state is out of scope for this audit and listed as gap G8.
- Companion-doc fixes in §6 item 4 are recommended follow-ups, not part of this rewrite.

## 9. Resolution addendum — G1, G3, G4, G5 (2027-01-01)

Fixes are in the working tree. **The migration has not been applied to any Supabase project, and nothing is committed.** Apply order matters: run the migration first, then deploy the code — the document insert now references the new BIM columns, so code-first deployment would fail uploads.

Migration: `supabase/migrations/20270101000000_gaps_g1_g3_g4.sql`

| Gap | Status in repo                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Remaining manual step                                                                                                                                                            |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Cron route flips lapsed `approved` NOCs to `expired` after expiry emails and writes `NOC_EXPIRED` audit rows. Migration recreates the status CHECK constraint including `expired` and backfills already-lapsed rows. Expired-permit resubmission fixed: server action now accepts `expired` (previously rejected-only, despite the UI offering revalidation), clears stale `expiry_date`, and the inspector drawer now surfaces server errors instead of always showing success. | Apply migration, deploy, run cron once, confirm rows flip and audit rows appear.                                                                                                 |
| G3  | `bim_model_version`, `lod_level`, `bim_signoff_status` columns (nullable, check-constrained) wired through upload, edit, and revision server actions and modals, audit metadata, generated types, and a table display line. Empty fields on revision leave current values unchanged; edit can clear them.                                                                                                                                                                        | Apply migration before deploying code.                                                                                                                                           |
| G4  | Migration creates private `documents`/`receipts`/`submissions` buckets and `edms_storage_*` policies: read by owner folder, project-scoped document/NOC files, or `specialists/<project_code>/` path; write by upload-capable roles into own folder.                                                                                                                                                                                                                             | Apply migration, then delete any pre-existing permissive storage policies in the dashboard (permissive policies OR together), and smoke-test upload/download as engineer and DC. |
| G5  | Partial. New unit suites: `lib/permissions.test.ts` (capability matrix from the `TC-*` negative cases), `lib/documents.test.ts` (BIM validators), `lib/noc-tracker.test.ts` (resubmittable statuses, lapsed logic). Total suite: 28 tests passing; `tsc --noEmit` and ESLint clean on touched files.                                                                                                                                                                             | Server-action and RLS integration cases from `docs/specs/roles/` are still not automated; `TC-*` boxes remain unchecked until DB-level tests exist.                              |

G2 (notification center), G6/G7 (companion-doc cleanup), and G8 (live-environment confirmation, partly covered by the G1/G4 steps above) remain open.

## 10. Resolution addendum — G2 and docs cleanup (2027-01-01, second batch)

| Gap | Status in repo                                                                                                                                                                                                                                                                                                                                                                                       | Remaining manual step                                                                                                                       |
| :-- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| G2  | Done. Header bell popover now renders a live feed (`lib/server/notifications.ts`): lapsed and expiring-within-14-days permits link to the NOC tracker, pending reviews link to `/review` for roles with `review.queue`. Sidebar review badge wired from the same data. No new table; empty state shows "All clear". Boundary logic in `lib/notifications.ts`, tested in `lib/notifications.test.ts`. | None for code. Feed refreshes on page load/navigation (server-rendered in layout), not real-time push.                                      |
| G6  | Done except empty folders. `CVTEC_EDMS.md` and deleted `verify-*`/`seed-26002` references removed from workflow guides (replaced with current commands); lifecycle stage count corrected to 4 incl. `Completed` in presentation and lifecycle docs; `docs/activity-log.md` refreshed with 2027-01-01 sessions.                                                                                       | `docs/screenshots/` and `docs/superpowers/` still empty — add screenshots or delete folders.                                                |
| G7  | Done. Override minimum aligned to 15 chars in both server actions; fee payer enum aligned (`consultant_advance` included) in both fee actions; `00-foundation.md` matrix aligned (`noc.matrix.view` restricted to admin/AE/DC, `noc.view`/`amount.*` key names, later keys noted).                                                                                                                   | None.                                                                                                                                       |
| G8  | Still open.                                                                                                                                                                                                                                                                                                                                                                                          | Apply migration, delete conflicting storage policies, confirm GitHub secrets/SMTP, dispatch cron once, smoke-test upload/download per role. |
| G5  | Still partial (see §9).                                                                                                                                                                                                                                                                                                                                                                              | DB-level tests for server actions/RLS.                                                                                                      |

Verification for this batch: `pnpm test` 29/29, `tsc --noEmit` clean, ESLint clean on touched files, `pnpm build` passes.

## 11. Resolution addendum — G5 harness and G8 local proof (2027-01-01)

| Item                    | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G8 local stack          | Up locally via Docker Engine in WSL (`supabase start`, CLI v3.8.0, `supabase/config.jsonc`). Production schema dumped with `supabase db dump --remote -s public,private` to local-only `supabase/baseline-schema.sql` (gitignored, schema only, zero data rows) and loaded with 0 errors, plus `seed.sql` authorities.                                                                                                                                                                                                                                                           |
| Migration chain finding | The migration folder is **not replayable from an empty database**: core tables (`projects`, `project_nocs`, `documents`, `profiles`, `project_members`) are created in no migration; prod predates the chain. `supabase start`/`db reset` from scratch fails at `20261001000000` (`relation "public.project_nocs" does not exist`). Local runs therefore start with migrations/seed moved aside, then load the baseline dump. Re-dump after the G1/G3/G4 migration is applied to prod so local matches prod. A future baseline-squash migration is the clean fix; not done here. |
| G8 live steps remaining | Apply `20270101000000_gaps_g1_g3_g4.sql` in Dashboard SQL Editor, delete conflicting permissive storage policies, set app/GitHub secrets at deploy time, run cron once, smoke-test upload/download per role. App is not deployed yet, so GitHub Actions dispatch proof waits for deploy; local cron proof via `curl` against `pnpm dev` is the interim step.                                                                                                                                                                                                                     |
| G5 automated RLS layer  | New `tests/rls.test.ts` (`pnpm test:integration`), 10/10 pass against the local stack. Refuses `supabase.co` URLs. Fixtures: 7 seeded role users, projects 99001 (assigned) / 99002 (unassigned), confidential row, documents.                                                                                                                                                                                                                                                                                                                                                   |
| G5 ticked TC boxes (24) | DC-02, DC-07, DC-08, DC-09, DC-10, DC-11; AE-08, AE-09, AE-10, AE-11; ENG-05, ENG-06, ENG-07, ENG-08, ENG-09; RE-08, RE-09; AM-08, AM-10; CEO-02, CEO-06, CEO-07, CEO-09, CEO-10. Several are RLS-layer coverage of action/UI cases (noted per case in §10 intent): the Postgres policy layer is proven, the server-action layer is covered by unit capability tests plus manual G8 smoke.                                                                                                                                                                                       |
| G5 partial              | CEO-03, AM-05: confidential-amount visibility automated; contractor-amount-across-projects display not asserted. Unchecked.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| G5 remaining manual     | Happy-path server-action cases (invites, project registration, upload/revision flows, review transitions, NOC submit/fee/decision, matrix RPC propagation, purge) stay unchecked until G8 smoke runs them in the UI. Storage-policy cases wait for the prod policy list from G8 Stage 1 queries.                                                                                                                                                                                                                                                                                 |

Run integration tests: keep the WSL terminal with Docker running, get the first `hostname -I` address in WSL, then from PowerShell: `$env:TEST_SUPABASE_URL='http://<wsl-ip>:54321'; pnpm test:integration`. Windows `127.0.0.1` forwarding to WSL2 was broken on this machine; direct WSL IP works.

Verification for this addendum: `pnpm test` 29/29, `pnpm test:integration` 10/10, `tsc --noEmit` clean.
