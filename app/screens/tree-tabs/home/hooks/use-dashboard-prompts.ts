import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

const DASHBOARD_PROMPTS_STORAGE_KEY = 'lineagetree-dashboard-hidden-prompts';

type DashboardTask = { id: string; title: string; done: boolean };

/** Hidden ("Not now") dashboard prompts per tree/profile, persisted on the device, plus the completion snackbar. */
export function useDashboardPrompts(
  tasks: DashboardTask[],
  promptStorageId: string,
  showFollowUpTreePrompts: boolean,
  t: (key: string, params?: Record<string, string | number | null | undefined>) => string,
) {
  const [dismissedTaskIds, setDismissedTaskIds] = useState<string[]>([]);
  const [promptsHydrated, setPromptsHydrated] = useState(false);
  const [celebrationMessage, setCelebrationMessage] = useState<string | null>(null);
  const previousTaskDoneByIdRef = useRef<Map<string, boolean> | null>(null);

  useEffect(() => {
    setDismissedTaskIds((current) => {
      const next = current.filter((taskId) => tasks.some((task) => task.id === taskId && !task.done));
      return next.length === current.length && next.every((taskId, index) => taskId === current[index]) ? current : next;
    });
  }, [tasks]);

  useEffect(() => {
    let cancelled = false;

    const hydrateHiddenPrompts = async () => {
      try {
        const stored = await AsyncStorage.getItem(DASHBOARD_PROMPTS_STORAGE_KEY);
        if (!stored) {
          if (!cancelled) {
            setDismissedTaskIds([]);
          }
          return;
        }

        const parsed = JSON.parse(stored) as Record<string, string[]>;
        const next = Array.isArray(parsed[promptStorageId]) ? parsed[promptStorageId] : [];
        if (!cancelled) {
          setDismissedTaskIds((current) => (
            current.length === next.length && current.every((taskId, index) => taskId === next[index])
              ? current
              : next
          ));
        }
      } catch {
        if (!cancelled) {
          setDismissedTaskIds([]);
        }
      } finally {
        if (!cancelled) {
          setPromptsHydrated(true);
        }
      }
    };

    setPromptsHydrated(false);
    void hydrateHiddenPrompts();

    return () => {
      cancelled = true;
    };
  }, [promptStorageId]);

  useEffect(() => {
    if (!promptsHydrated) {
      return;
    }

    void (async () => {
      try {
        const stored = await AsyncStorage.getItem(DASHBOARD_PROMPTS_STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) as Record<string, string[]> : {};
        const nextValue = dismissedTaskIds.length > 0
          ? { ...parsed, [promptStorageId]: dismissedTaskIds }
          : Object.fromEntries(Object.entries(parsed).filter(([key]) => key !== promptStorageId));
        await AsyncStorage.setItem(DASHBOARD_PROMPTS_STORAGE_KEY, JSON.stringify(nextValue));
      } catch {
        // Ignore storage failures so the dashboard still works in-memory.
      }
    })();
  }, [dismissedTaskIds, promptStorageId, promptsHydrated]);

  useEffect(() => {
    setCelebrationMessage(null);
    previousTaskDoneByIdRef.current = null;
  }, [promptStorageId, showFollowUpTreePrompts]);

  useEffect(() => {
    if (!showFollowUpTreePrompts) {
      previousTaskDoneByIdRef.current = null;
      return;
    }

    if (!promptsHydrated) {
      return;
    }

    if (!previousTaskDoneByIdRef.current) {
      previousTaskDoneByIdRef.current = new Map(tasks.map((task) => [task.id, task.done]));
      return;
    }

    const previousTaskDoneById = previousTaskDoneByIdRef.current;
    const newlyCompletedTask = tasks.find((task) => previousTaskDoneById.get(task.id) === false && task.done);
    previousTaskDoneByIdRef.current = new Map(tasks.map((task) => [task.id, task.done]));

    if (!newlyCompletedTask) {
      return;
    }

    setCelebrationMessage(t(K.home.taskCompleted, { title: newlyCompletedTask.title }));
  }, [promptsHydrated, showFollowUpTreePrompts, tasks, t]);

  const dismissTask = useCallback((taskId: string) => {
    setDismissedTaskIds((current) => (current.includes(taskId) ? current : [...current, taskId]));
  }, []);

  const restoreHiddenPrompts = useCallback(() => {
    setDismissedTaskIds([]);
  }, []);

  return { dismissedTaskIds, dismissTask, restoreHiddenPrompts, celebrationMessage, setCelebrationMessage };
}
