import { onCall, type CallableFunction, type CallableOptions, type CallableRequest } from 'firebase-functions/v2/https';

/**
 * App Check enforcement for callable functions.
 *
 * Controlled by the ENFORCE_APP_CHECK environment value (functions/.env or
 * functions/.env.<projectId>). It defaults to false so a deploy never locks out
 * clients that are not yet sending App Check tokens. See docs/app-check.md.
 */
export function isAppCheckEnforced(env: NodeJS.ProcessEnv = process.env) {
  return String(env.ENFORCE_APP_CHECK ?? '').trim().toLowerCase() === 'true';
}

type Handler<T, R> = (request: CallableRequest<T>) => R;

/** onCall with App Check enforcement applied from ENFORCE_APP_CHECK. */
export function callable<T = any, R = any>(options: CallableOptions, handler: Handler<T, R>): CallableFunction<T, Awaited<R>> {
  return onCall<T, R>({ enforceAppCheck: isAppCheckEnforced(), ...options }, handler) as CallableFunction<T, Awaited<R>>;
}
