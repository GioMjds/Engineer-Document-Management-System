import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  can,
  canEditDocument,
  matrixRows,
  navFor,
  normalizeRole,
  reviewStageFor,
} from './permissions.ts';

// Capability-level replacements for the deleted TC-* role suites in
// docs/specs/roles/. Server-action and RLS behaviour still needs DB tests.

test('CEO is read-only: no upload, edit, archive, review, fee, matrix, user, or purge rights', () => {
  for (const capability of [
    'document.upload',
    'document.edit',
    'document.archive',
    'archive.purge',
    'review.decide',
    'noc.tracker.update',
    'noc.matrix.edit',
    'noc.sequence.override',
    'users.manage',
    'project.create',
    'project.delete',
  ] as const) {
    assert.equal(can('ceo', capability), false, capability);
  }
  assert.equal(can('ceo', 'amount.consultant.view'), true);
  assert.equal(can('ceo', 'dashboard.view'), true);
});

test('engineer can upload own-discipline drawings but cannot edit, review, or see consultant amounts', () => {
  assert.equal(can('engineer', 'document.upload'), true);
  assert.equal(can('engineer', 'document.edit'), false);
  assert.equal(can('engineer', 'document.edit.own'), false);
  assert.equal(can('engineer', 'document.archive'), false);
  assert.equal(can('engineer', 'review.queue'), false);
  assert.equal(can('engineer', 'noc.tracker.update'), false);
  assert.equal(can('engineer', 'noc.matrix.view'), false);
  assert.equal(can('engineer', 'amount.consultant.view'), false);
  assert.equal(can('engineer', 'amount.contractor.view'), true);
});

test('RE reviews Level-1 only; AM reviews Level-2 only and cannot record fees', () => {
  assert.equal(reviewStageFor('resident_engineer'), 'first');
  assert.equal(reviewStageFor('area_manager'), 'second');
  assert.equal(reviewStageFor('admin'), 'any');
  assert.equal(reviewStageFor('engineer'), null);
  assert.equal(can('resident_engineer', 'document.upload'), false);
  assert.equal(can('resident_engineer', 'amount.consultant.view'), false);
  assert.equal(can('area_manager', 'document.upload'), false);
  assert.equal(can('area_manager', 'noc.tracker.update'), false);
  assert.equal(can('area_manager', 'amount.consultant.view'), true);
  assert.equal(can('area_manager', 'archive.purge'), false);
});

test('authority engineer updates NOCs and edits own files only; DC edits and archives but never purges or reviews', () => {
  assert.equal(can('authority_engineer', 'noc.tracker.update'), true);
  assert.equal(can('authority_engineer', 'noc.matrix.edit'), true);
  assert.equal(can('authority_engineer', 'review.decide'), false);
  assert.equal(can('authority_engineer', 'document.archive'), false);
  assert.equal(can('authority_engineer', 'amount.consultant.view'), false);
  assert.equal(
    canEditDocument('authority_engineer', 'u1', { uploadedBy: 'u1' }),
    true,
  );
  assert.equal(
    canEditDocument('authority_engineer', 'u1', { uploadedBy: 'u2' }),
    false,
  );
  assert.equal(can('dc', 'document.edit'), true);
  assert.equal(can('dc', 'document.archive'), true);
  assert.equal(can('dc', 'archive.purge'), false);
  assert.equal(can('dc', 'review.decide'), false);
  assert.equal(can('dc', 'users.manage'), false);
});

test('admin holds every spot-checked capability', () => {
  for (const capability of [
    'project.create',
    'project.delete',
    'document.upload',
    'document.edit',
    'archive.purge',
    'review.decide',
    'noc.tracker.update',
    'noc.matrix.edit',
    'noc.sequence.override',
    'users.manage',
    'audit.view',
    'amount.consultant.view',
  ] as const) {
    assert.equal(can('admin', capability), true, capability);
  }
});

test('legacy role values normalize, unknown roles are denied', () => {
  assert.equal(normalizeRole('doc_controller'), 'dc');
  assert.equal(normalizeRole('manager'), 'area_manager');
  assert.equal(normalizeRole('intruder'), null);
  assert.equal(normalizeRole(''), null);
  assert.equal(normalizeRole(undefined), null);
  assert.equal(can('intruder', 'document.upload'), false);
});

test('navigation hides admin and review surfaces from CEO and engineer', () => {
  const ceoHrefs = navFor('ceo').map((i) => i.href);
  assert.ok(ceoHrefs.includes('/dashboard'));
  assert.ok(ceoHrefs.includes('/noc-tracker'));
  assert.ok(ceoHrefs.includes('/documents'));
  for (const href of ['/projects', '/review', '/archive', '/noc-matrix', '/users']) {
    assert.ok(!ceoHrefs.includes(href), href);
  }

  const engineerHrefs = navFor('engineer').map((i) => i.href);
  for (const href of ['/review', '/archive', '/users', '/noc-matrix', '/authorities', '/audit-logs']) {
    assert.ok(!engineerHrefs.includes(href), href);
  }
});

test('consultant amount row is admin, CEO, and area manager only', () => {
  const row = matrixRows().find((r) => r.capability === 'amount.consultant.view');
  assert.ok(row);
  assert.deepEqual(
    Object.entries(row)
      .filter(([key, value]) => key !== 'capability' && value === true)
      .map(([key]) => key)
      .sort(),
    ['admin', 'area_manager', 'ceo'],
  );
});
