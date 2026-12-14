import { I18N_KEYS as K } from '../../../../i18n/keys';

export function validateEmail(email: string, t: (message: string) => string): string | null {
  if (!email.trim()) {
    return t(K.auth.emailRequired);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return t(K.auth.enterValidEmail);
  }

  return null;
}

export function validatePassword(password: string, t: (message: string) => string): string | null {
  if (!password) {
    return t(K.auth.passwordRequired);
  }

  if (password.length < 8) {
    return t(K.auth.useAtLeastEightCharacters);
  }

  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return t(K.auth.useUpperLowerNumber);
  }

  return null;
}

/** Sign-in only needs a password: older accounts may predate the current rules. */
export function validateLoginPassword(password: string, t: (message: string) => string): string | null {
  return password ? null : t(K.auth.passwordRequired);
}

/** New passwords (sign-up) must meet the length and character rules. */
export const validateSignUpPassword = validatePassword;

export function validateDisplayName(name: string, t: (message: string) => string): string | null {
  if (!name.trim()) {
    return t(K.auth.nameRequired);
  }

  if (name.trim().length < 2) {
    return t(K.auth.nameMinLength);
  }

  return null;
}
