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

export function callable<T = any, R = any>(handler: Handler<T, R>): CallableFunction<T, Awaited<R>>;
export function callable<T = any, R = any>(options: CallableOptions, handler: Handler<T, R>): CallableFunction<T, Awaited<R>>;
export function callable<T = any, R = any>(
  optionsOrHandler: CallableOptions | Handler<T, R>,
  maybeHandler?: Handler<T, R>,
): CallableFunction<T, Awaited<R>> {
  const options = typeof optionsOrHandler === 'function' ? {} : optionsOrHandler;
  const handler = (typeof optionsOrHandler === 'function' ? optionsOrHandler : maybeHandler) as Handler<T, R>;
  return onCall<T, R>({ enforceAppCheck: isAppCheckEnforced(), ...options }, handler) as CallableFunction<T, Awaited<R>>;
}
