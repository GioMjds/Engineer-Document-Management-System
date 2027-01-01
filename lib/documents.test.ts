import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIM_SIGNOFF_LABELS,
  BIM_SIGNOFF_STATUSES,
  isBimSignoffStatus,
  isLodLevel,
  sanitizeFileName,
} from './documents.ts';

test('LOD validation accepts known levels case-sensitively', () => {
  assert.equal(isLodLevel('LOD300'), true);
  assert.equal(isLodLevel('LOD400'), true);
  assert.equal(isLodLevel('LOD999'), false);
  assert.equal(isLodLevel('lod300'), false);
  assert.equal(isLodLevel(''), false);
});

test('BIM sign-off validation and labels', () => {
  for (const status of BIM_SIGNOFF_STATUSES) {
    assert.equal(isBimSignoffStatus(status), true, status);
    assert.ok(BIM_SIGNOFF_LABELS[status].length > 0, status);
  }
  assert.equal(isBimSignoffStatus('approved'), false);
  assert.equal(isBimSignoffStatus(''), false);
});

test('sanitizeFileName replaces unsafe characters', () => {
  assert.equal(sanitizeFileName('a b/c:d.pdf'), 'a_b_c_d.pdf');
  assert.equal(sanitizeFileName('DWG-001.pdf'), 'DWG-001.pdf');
});
