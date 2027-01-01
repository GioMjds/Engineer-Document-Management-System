import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDaysRemaining,
  isLapsed,
  isResubmittableStatusCode,
} from './noc-tracker.ts';

test('only rejected and expired NOCs are resubmittable', () => {
  assert.equal(isResubmittableStatusCode('rejected'), true);
  assert.equal(isResubmittableStatusCode('expired'), true);
  for (const status of ['approved', 'applied', 'submitted', 'not_started', '', null, undefined]) {
    assert.equal(isResubmittableStatusCode(status), false, String(status));
  }
});

test('lapsed detection handles permanent and past/future dates', () => {
  assert.equal(isLapsed(null), false);
  assert.equal(isLapsed('2020-01-01'), true);
  assert.equal(isLapsed('2999-01-01'), false);
  assert.equal(calculateDaysRemaining(null), null);
});
