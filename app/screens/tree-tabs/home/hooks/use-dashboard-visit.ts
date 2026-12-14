import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DASHBOARD_LAST_VISIT_STORAGE_KEY = 'lineagetree-dashboard-last-visit';

/** Remembers when this user last looked at this tree's home, for the "Since your last visit" card. */
export function useDashboardVisit(dashboardVisitStorageId: string, isFocused: boolean) {
  const [lastVisitAt, setLastVisitAt] = useState<string | null>(null);
  const previousFocusRef = useRef(isFocused);

  useEffect(() => {
    let cancelled = false;

    setLastVisitAt(null);
    const hydrateLastVisit = async () => {
      try {
        const stored = await AsyncStorage.getItem(DASHBOARD_LAST_VISIT_STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) as Record<string, string> : {};
        if (cancelled) return;
        setLastVisitAt(parsed[dashboardVisitStorageId] ?? null);
        await AsyncStorage.setItem(DASHBOARD_LAST_VISIT_STORAGE_KEY, JSON.stringify({
          ...parsed, [dashboardVisitStorageId]: new Date().toISOString(),
        }));
      } catch {
        // A missing device history must not block the dashboard.
      }
    };

    void hydrateLastVisit();

    return () => {
      cancelled = true;
    };
  }, [dashboardVisitStorageId]);

  const persistDashboardVisit = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(DASHBOARD_LAST_VISIT_STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) as Record<string, string> : {};
      const nextVisitAt = new Date().toISOString();
      await AsyncStorage.setItem(DASHBOARD_LAST_VISIT_STORAGE_KEY, JSON.stringify({
        ...parsed,
        [dashboardVisitStorageId]: nextVisitAt,
      }));
      setLastVisitAt(nextVisitAt);
    } catch {
      // Ignore storage failures so the dashboard still works in-memory.
    }
  }, [dashboardVisitStorageId]);

  useEffect(() => {
    if (previousFocusRef.current && !isFocused) {
      void persistDashboardVisit();
    }

    previousFocusRef.current = isFocused;
  }, [isFocused, persistDashboardVisit]);

  useEffect(() => () => {
    if (previousFocusRef.current) {
      void persistDashboardVisit();
    }
  }, [persistDashboardVisit]);

  return lastVisitAt;
}
