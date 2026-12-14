/**
 * Stores that keep account data on the device register a cleanup here; the auth store runs
 * them on sign-out and account deletion so the next person on a shared device sees nothing
 * of the previous account. Kept dependency-free to avoid an auth-store <-> tree-store cycle.
 */
type SessionCleanup = () => void | Promise<void>;

const cleanups = new Set<SessionCleanup>();

export function registerSessionCleanup(cleanup: SessionCleanup) {
  cleanups.add(cleanup);
  return () => { cleanups.delete(cleanup); };
}

export async function runSessionCleanups() {
  await Promise.all([...cleanups].map(async (cleanup) => {
    try {
      await cleanup();
    } catch (error) {
      console.warn('[Session] Local data cleanup failed.', error);
    }
  }));
}
