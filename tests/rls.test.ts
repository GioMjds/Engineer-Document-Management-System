import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

// RLS integration tests against a disposable local Supabase stack only.
// ponytail: refuses supabase.co URLs, so this can never run against production.
// Mirror of SEED_USERS in scripts/seed-users.ts (that module exits on import).
const SEED_USERS = [
  { email: 'admin@test.com', role: 'admin' },
  { email: 'ceo@test.com', role: 'ceo' },
  { email: 'am@test.com', role: 'area_manager' },
  { email: 're@test.com', role: 'resident_engineer' },
  { email: 'authority.eng@test.com', role: 'authority_engineer' },
  { email: 'dc@test.com', role: 'dc' },
  { email: 'engineer@test.com', role: 'engineer' },
] as const;

const URL = process.env.TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.TEST_SUPABASE_ANON_KEY ??
  'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const SERVICE_KEY =
  process.env.TEST_SUPABASE_SERVICE_KEY ??
  'sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz';
const PASSWORD = process.env.TEST_ACCOUNTS_PASSWORD ?? 'cvtec123';
const CODE_A = '99001';
const CODE_B = '99002';

if (URL.includes('supabase.co')) {
  throw new Error('Refusing to run integration tests against a hosted Supabase project');
}

type Client = SupabaseClient<Database>;
const admin: Client = createClient<Database>(URL, SERVICE_KEY);
const ids = new Map<string, string>();
const clients = new Map<string, Client>();
let projectA = '';
let projectB = '';
let docA = '';

async function roleClient(email: string) {
  const client = createClient<Database>(URL, ANON_KEY);
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  assert.ifError(error);
  return client;
}

before(async () => {
  const { data: existing } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const user of existing?.users ?? []) {
    if (SEED_USERS.some((s) => s.email === user.email)) {
      await admin.auth.admin.deleteUser(user.id);
    }
  }
  await admin.from('projects').delete().in('code', [CODE_A, CODE_B]);

  for (const seed of SEED_USERS) {
    const { data, error } = await admin.auth.admin.createUser({
      email: seed.email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: seed.email },
    });
    assert.ifError(error);
    const id = data.user.id;
    ids.set(seed.role, id);
    // Local stack has no handle_new_user trigger (auth schema not in dump), so insert profile directly.
    const { error: profileError } = await admin
      .from('profiles')
      .upsert({ id, email: seed.email, full_name: seed.email, role: seed.role });
    assert.ifError(profileError);
    clients.set(seed.role, await roleClient(seed.email));
  }

  const { data: authority } = await admin
    .from('master_authorities')
    .select('id')
    .limit(1)
    .single();
  assert.ok(authority, 'seed.sql authorities missing, run supabase seed first');

  const { data: projects, error: projectError } = await admin
    .from('projects')
    .insert([
      { code: CODE_A, description: 'RLS test project A', master_authority_id: authority.id },
      { code: CODE_B, description: 'RLS test project B', master_authority_id: authority.id },
    ])
    .select('id, code');
  assert.ifError(projectError);
  projectA = projects!.find((p) => p.code === CODE_A)!.id;
  projectB = projects!.find((p) => p.code === CODE_B)!.id;

  const memberRoles = ['engineer', 'dc', 'authority_engineer', 'resident_engineer'];
  const { error: memberError } = await admin.from('project_members').insert(
    memberRoles.map((role) => ({
      project_id: projectA,
      user_id: ids.get(role)!,
      discipline: role === 'engineer' ? 'mep' : null,
    })),
  );
  assert.ifError(memberError);

  const { error: confidentialError } = await admin
    .from('project_confidential')
    .insert({ project_id: projectA, client_consultant_amount: 123456 });
  assert.ifError(confidentialError);

  const { data: doc, error: docError } = await admin
    .from('documents')
    .insert({
      doc_number: 'RLS-001',
      title: 'RLS fixture',
      file_name: 'fixture.pdf',
      file_path: 'fixture.pdf',
      uploaded_by: ids.get('engineer')!,
      project_id: projectA,
      discipline: 'mep',
    })
    .select('id')
    .single();
  assert.ifError(docError);
  docA = doc.id;
});

after(async () => {
  await admin.from('documents').delete().eq('id', docA);
  await admin.from('projects').delete().in('code', [CODE_A, CODE_B]);
  for (const id of ids.values()) {
    await admin.auth.admin.deleteUser(id);
  }
});

// TC-ENG-09, TC-DC-10, TC-RE-09, TC-AE-11: confidential amount invisible below admin/ceo/am.
test('confidential rows hidden from engineer, dc, re, ae', async () => {
  for (const role of ['engineer', 'dc', 'resident_engineer', 'authority_engineer']) {
    const { data, error } = await clients.get(role)!.from('project_confidential')
      .select('project_id')
      .eq('project_id', projectA);
    assert.ifError(error);
    assert.equal(data.length, 0, role);
  }
});

// TC-CEO-03 (partial), TC-AM-05 (partial): ceo and am see the confidential amount.
test('confidential row visible to ceo and area manager', async () => {
  for (const role of ['ceo', 'area_manager']) {
    const { data, error } = await clients.get(role)!.from('project_confidential')
      .select('client_consultant_amount')
      .eq('project_id', projectA);
    assert.ifError(error);
    assert.equal(Number(data[0]?.client_consultant_amount), 123456, role);
  }
});

// TC-CEO-02: ceo sees projects without explicit assignment.
test('ceo sees unassigned project B', async () => {
  const { data, error } = await clients.get('ceo')!.from('projects')
    .select('code')
    .in('code', [CODE_A, CODE_B]);
  assert.ifError(error);
  assert.equal(data.length, 2);
});

// TC-ENG-06, TC-DC-07: unassigned project documents invisible.
test('engineer and dc cannot see project B documents', async () => {
  const { data: inserted, error: insertError } = await admin
    .from('documents')
    .insert({
      doc_number: 'RLS-002',
      title: 'Project B fixture',
      file_name: 'b.pdf',
      file_path: 'b.pdf',
      uploaded_by: ids.get('admin')!,
      project_id: projectB,
    })
    .select('id')
    .single();
  assert.ifError(insertError);
  try {
    for (const role of ['engineer', 'dc']) {
      const { data, error } = await clients.get(role)!.from('documents')
        .select('id')
        .eq('project_id', projectB);
      assert.ifError(error);
      assert.equal(data.length, 0, role);
    }
  } finally {
    await admin.from('documents').delete().eq('id', inserted.id);
  }
});

// TC-CEO-06: ceo direct document insert rejected by RLS. RE/AM upload denial at RLS layer too.
test('ceo, re, am document inserts rejected by RLS', async () => {
  for (const role of ['ceo', 'resident_engineer', 'area_manager']) {
    const { error } = await clients.get(role)!.from('documents').insert({
      doc_number: 'RLS-DENIED',
      title: 'Denied',
      file_name: 'denied.pdf',
      file_path: 'denied.pdf',
      uploaded_by: ids.get(role)!,
      project_id: projectA,
    });
    assert.ok(error, role);
  }
});

// TC-AE-09: ae cannot edit a document uploaded by another user.
test('ae cannot edit engineer document', async () => {
  const { data, error } = await clients.get('authority_engineer')!.from('documents')
    .update({ title: 'Tampered' })
    .eq('id', docA)
    .select('id');
  assert.ifError(error);
  assert.equal(data.length, 0);
  const { data: check } = await admin.from('documents')
    .select('title')
    .eq('id', docA)
    .single();
  assert.equal(check?.title, 'RLS fixture');
});

// TC-DC-08, TC-ENG-08, TC-RE-08, TC-AE-10, TC-CEO-10: document delete denied below admin.
test('document delete denied for non-admin roles', async () => {
  for (const role of ['engineer', 'dc', 'authority_engineer', 'resident_engineer', 'area_manager', 'ceo']) {
    const { data, error } = await clients.get(role)!.from('documents')
      .delete()
      .eq('id', docA)
      .select('id');
    assert.ifError(error);
    assert.equal(data.length, 0, role);
  }
});

// TC-ENG-05 (RLS layer): engineer cannot edit own upload. TC-DC-02: dc can edit metadata.
test('engineer edit denied, dc edit allowed', async () => {
  const { data: engData, error: engError } = await clients.get('engineer')!.from('documents')
    .update({ title: 'Engineer edit' })
    .eq('id', docA)
    .select('id');
  assert.ifError(engError);
  assert.equal(engData.length, 0);

  const { data: dcData, error: dcError } = await clients.get('dc')!.from('documents')
    .update({ title: 'DC edit' })
    .eq('id', docA)
    .select('id');
  assert.ifError(dcError);
  assert.equal(dcData.length, 1);
  await clients.get('dc')!.from('documents').update({ title: 'RLS fixture' }).eq('id', docA);
});

// TC-CEO-09, TC-AM-10, TC-DC-11 (RLS layer): non-admin cannot change profile roles.
test('profile role escalation denied for non-admin roles', async () => {
  for (const role of ['ceo', 'area_manager', 'dc', 'engineer']) {
    const { data, error } = await clients.get(role)!.from('profiles')
      .update({ role: 'admin' })
      .eq('id', ids.get('engineer')!)
      .select('id');
    assert.ifError(error);
    assert.equal(data.length, 0, role);
  }
  const { data: profile } = await admin.from('profiles')
    .select('role')
    .eq('id', ids.get('engineer')!)
    .single();
  assert.equal(profile?.role, 'engineer');
});

// TC-ENG-07, TC-DC-09, TC-AE-08, TC-CEO-07 (RLS layer): review rows only from re/am/admin.
test('review insert denied for engineer, dc, ae, ceo; allowed for re and am', async () => {
  for (const role of ['engineer', 'dc', 'authority_engineer', 'ceo']) {
    const { error } = await clients.get(role)!.from('document_reviews').insert({
      document_id: docA,
      reviewer_id: ids.get(role)!,
      level: 're',
      decision: 'approve',
    });
    assert.ok(error, role);
  }
  for (const [role, level] of [['resident_engineer', 're'], ['area_manager', 'am']] as const) {
    const { data, error } = await clients.get(role)!.from('document_reviews')
      .insert({ document_id: docA, reviewer_id: ids.get(role)!, level, decision: 'approve' })
      .select('id')
      .single();
    assert.ifError(error);
    await admin.from('document_reviews').delete().eq('id', data.id);
  }
});
