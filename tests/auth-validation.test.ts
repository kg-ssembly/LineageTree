import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLoginPassword, validateSignUpPassword } from '../app/screens/auth/shared/auth-validation';
import { I18N_KEYS as K } from '../i18n/keys';

const translate = (value: string) => value;

test('sign-in only requires a password, so older short passwords still work', () => {
  assert.equal(validateLoginPassword('', translate), K.auth.passwordRequired);
  for (const password of ['short', 'abc', 'lowercase1', 'UPPERCASE1', 'Safe-password1']) {
    assert.equal(validateLoginPassword(password, translate), null);
  }
});

test('sign-up keeps the length and character rules for new passwords', () => {
  assert.equal(validateSignUpPassword('', translate), K.auth.passwordRequired);
  assert.equal(validateSignUpPassword('Ab1', translate), K.auth.useAtLeastEightCharacters);
  assert.equal(validateSignUpPassword('lowercase1', translate), K.auth.useUpperLowerNumber);
  assert.equal(validateSignUpPassword('Safe-password1', translate), null);
});
