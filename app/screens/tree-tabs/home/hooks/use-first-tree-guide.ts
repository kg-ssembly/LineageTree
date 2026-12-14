import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'lineagetree-first-tree-guide';
type Saved = { skipped: string[]; hidden: boolean };

/** Remembers, per user and tree on this device, which guide steps were skipped and whether it was put away. */
export function useFirstTreeGuideState(storageId: string) {
  const [state, setState] = useState<Saved & { ready: boolean }>({ skipped: [], hidden: false, ready: false });

  useEffect(() => {
    let cancelled = false;
    setState({ skipped: [], hidden: false, ready: false });
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        const all = stored ? JSON.parse(stored) as Record<string, Saved> : {};
        if (!cancelled) setState({ skipped: all[storageId]?.skipped ?? [], hidden: Boolean(all[storageId]?.hidden), ready: true });
      })
      .catch(() => { if (!cancelled) setState({ skipped: [], hidden: false, ready: true }); });
    return () => { cancelled = true; };
  }, [storageId]);

  const save = useCallback((next: Saved) => {
    setState({ ...next, ready: true });
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        const all = stored ? JSON.parse(stored) as Record<string, Saved> : {};
        return AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all, [storageId]: { skipped: next.skipped.slice(-50), hidden: next.hidden } }));
      })
      .catch(() => undefined);
  }, [storageId]);

  const skip = useCallback((key: string) => save({ skipped: [...state.skipped, key], hidden: state.hidden }), [save, state.hidden, state.skipped]);
  const hide = useCallback(() => save({ skipped: state.skipped, hidden: true }), [save, state.skipped]);

  return { ...state, skip, hide };
}
