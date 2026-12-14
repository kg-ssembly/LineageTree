import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useIsFocused } from '@react-navigation/native';
import { useTreeStore } from '../stores/tree-store';
import { loadCompleteTreeGraph } from '../providers/tree-graph-service';
import { useI18n } from '../hooks/use-i18n';
import { ListSkeleton, SkeletonBlock, SkeletonGroup } from './skeleton';
import { I18N_KEYS as K } from '../i18n/keys';

/** Directory/statistical screens must not mistake the loaded branch for the entire family. */
export function CompleteFamilyData({ treeId, children, loadingLabel = 'Loading family records…', loadingDescription }: { treeId: string; children: React.ReactNode; loadingLabel?: string; loadingDescription?: string }) {
  const focused = useIsFocused();
  const complete = useTreeStore(state => state.graphComplete && state.treeDataTreeId === treeId);
  const ready = useTreeStore(state => !state.loadingTreeData && state.treeDataTreeId === treeId);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { t } = useI18n();
  useEffect(() => {
    if (!focused || !ready || complete) return;
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    setError('');

    const load = async () => {
      try {
        await loadCompleteTreeGraph(treeId);
        const state = useTreeStore.getState();
        if (active && !(state.graphComplete && state.treeDataTreeId === treeId)) {
          // A reload can render from persisted tree data before the new
          // GraphSession exists, or replace that session while subscriptions
          // settle. The service safely deduplicates concurrent full loads.
          retryTimer = setTimeout(() => { void load(); }, 250);
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      }
    };

    void load();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [focused, ready, complete, treeId, attempt]);
  if (complete) return <>{children}</>;
  return <View style={{ padding: 24, gap: 12 }}>
    {error ? <><Text accessibilityRole="alert">{error}</Text><Button onPress={() => setAttempt(n => n + 1)}>{t(K.ui.retry)}</Button></> : <View style={{ width: '100%', maxWidth: 1080, alignSelf: 'center', gap: 12 }}>
      <SkeletonGroup label={loadingDescription ? `${t(loadingLabel)} ${t(loadingDescription)}` : t(loadingLabel)} style={{ gap: 12 }}>
        <SkeletonBlock width="30%" height={22} />
        <SkeletonBlock height={48} radius={24} />
      </SkeletonGroup>
      <ListSkeleton label={t(loadingLabel)} rows={6} />
    </View>}
  </View>;
}
