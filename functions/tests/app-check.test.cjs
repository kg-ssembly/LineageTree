const test = require('node:test');
const assert = require('node:assert/strict');
const { isAppCheckEnforced } = require('../lib/functions/src/shared/app-check');

test('App Check enforcement defaults to off', () => {
  assert.equal(isAppCheckEnforced({}), false);
  assert.equal(isAppCheckEnforced({ ENFORCE_APP_CHECK: '' }), false);
  assert.equal(isAppCheckEnforced({ ENFORCE_APP_CHECK: 'false' }), false);
  assert.equal(isAppCheckEnforced({ ENFORCE_APP_CHECK: 'yes' }), false);
});

test('App Check enforcement turns on only for an explicit true', () => {
  assert.equal(isAppCheckEnforced({ ENFORCE_APP_CHECK: 'true' }), true);
  assert.equal(isAppCheckEnforced({ ENFORCE_APP_CHECK: ' TRUE ' }), true);
});
