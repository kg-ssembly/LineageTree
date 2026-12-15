const test = require('node:test');
const assert = require('node:assert/strict');
const { assertVerifiedAccount, isVerifiedAccount } = require('../lib/functions/src/shared/verified-account');

test('verified email, Google and phone accounts may make sensitive changes', () => {
  assert.equal(isVerifiedAccount({ email: 'a@x.test', email_verified: true, firebase: { sign_in_provider: 'password' } }), true);
  assert.equal(isVerifiedAccount({ email: 'a@x.test', email_verified: false, firebase: { sign_in_provider: 'google.com' } }), true);
  assert.equal(isVerifiedAccount({ email: 'a@x.test', firebase: { sign_in_provider: 'password', identities: { phone: ['+27'] } } }), true);
  assert.equal(isVerifiedAccount({ firebase: { sign_in_provider: 'phone' } }), true);
});

test('unverified email and password accounts are stopped with a clear reason', () => {
  const token = { email: 'a@x.test', email_verified: false, firebase: { sign_in_provider: 'password', identities: { email: ['a@x.test'] } } };
  assert.equal(isVerifiedAccount(token), false);
  assert.throws(() => assertVerifiedAccount(token), (error) => error.code === 'failed-precondition' && /Verify your email/.test(error.message) && error.details.reason === 'email-not-verified');
  assert.equal(isVerifiedAccount(undefined), false);
  assert.equal(isVerifiedAccount({ firebase: { sign_in_provider: 'anonymous' } }), false);
});
