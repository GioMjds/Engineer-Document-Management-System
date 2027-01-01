import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getExpiryNotificationKind } from './notifications.ts';

test('expiry notification boundaries', () => {
  assert.equal(getExpiryNotificationKind(-1), 'permit_lapsed');
  assert.equal(getExpiryNotificationKind(-30), 'permit_lapsed');
  assert.equal(getExpiryNotificationKind(0), 'permit_expiring');
  assert.equal(getExpiryNotificationKind(14), 'permit_expiring');
  assert.equal(getExpiryNotificationKind(15), null);
  assert.equal(getExpiryNotificationKind(null), null);
});
