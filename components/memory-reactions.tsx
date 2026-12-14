import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { useI18n } from '../hooks/use-i18n';
import { I18N_KEYS as K } from '../i18n/keys';
import { useTreeStore } from '../stores/tree-store';
import { useMemoryReactions } from '../stores/memory-reaction-store';
import { addMemoryComment, deleteMemoryComment, setMemoryHeart, type MemoryTarget } from '../providers/memory-reaction-service';
import { cleanComment, MAX_COMMENT_LENGTH, summariseReactions, type MemoryKind } from './memories';
import { hapticSuccess } from './haptics';

type Props = {
  personId: string;
  memoryKind: MemoryKind;
  memoryId: string;
  /** Light text on the dark full-screen viewer. */
  onDark?: boolean;
  /** Start with the comments open (e.g. when opened from a notification). */
  initiallyExpanded?: boolean;
};

/** Hearts and short comments on one photo or voice memory. Every member of the tree can react. */
export function MemoryReactions({ personId, memoryKind, memoryId, onDark, initiallyExpanded = false }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const treeId = useTreeStore((state) => state.selectedTreeId);
  const userId = useTreeStore((state) => state.currentUserId);
  const isOwner = useTreeStore((state) => state.trees.find((tree) => tree.id === state.selectedTreeId)?.ownerId === state.currentUserId);
  const reactions = useMemoryReactions(treeId);
  const summary = useMemo(() => summariseReactions(reactions, memoryKind, memoryId, userId), [reactions, memoryKind, memoryId, userId]);
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A heart shows at once; the live listener confirms it a moment later.
  const [optimisticHeart, setOptimisticHeart] = useState<boolean | null>(null);
  const operationId = useRef(newOperationId());
  if (!treeId || !userId) return null;
  const target: MemoryTarget = { treeId, personId, memoryKind, memoryId };
  const hearted = optimisticHeart ?? summary.heartedByMe;
  const heartCount = summary.hearts + (optimisticHeart === null || optimisticHeart === summary.heartedByMe ? 0 : optimisticHeart ? 1 : -1);
  const color = onDark ? '#FFFFFF' : theme.colors.onSurface;
  const muted = onDark ? 'rgba(255,255,255,0.75)' : theme.colors.onSurfaceVariant;

  const toggleHeart = async () => {
    const next = !hearted;
    setOptimisticHeart(next); setError('');
    if (next) hapticSuccess();
    try { await setMemoryHeart(target, next); }
    catch { setError(t(K.memoryReact.failed)); }
    finally { setOptimisticHeart(null); }
  };
  const send = async () => {
    const text = cleanComment(draft);
    if (!text || busy) return;
    setBusy(true); setError('');
    try {
      await addMemoryComment(target, text, operationId.current);
      operationId.current = newOperationId();
      setDraft('');
    } catch { setError(t(K.memoryReact.failed)); }
    finally { setBusy(false); }
  };
  const remove = async (reactionId: string) => {
    setError('');
    try { await deleteMemoryComment(target, reactionId); } catch { setError(t(K.memoryReact.failed)); }
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <IconButton
          icon={hearted ? 'heart' : 'heart-outline'}
          iconColor={hearted ? '#E5484D' : color}
          size={22}
          style={{ margin: 0 }} containerColor="transparent"
          accessibilityLabel={t(hearted ? K.memoryReact.unheart : K.memoryReact.heart)}
          accessibilityState={{ selected: hearted }}
          onPress={() => void toggleHeart()}
        />
        <Text variant="labelLarge" style={{ color, minWidth: 16 }} accessibilityLabel={t(K.memoryReact.heartCount, { count: heartCount })}>{heartCount}</Text>
        <IconButton
          icon={expanded ? 'comment' : 'comment-outline'}
          iconColor={color}
          size={22}
          style={{ margin: 0, marginLeft: 8 }} containerColor="transparent"
          accessibilityLabel={t(K.memoryReact.comments)}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
        />
        <Text variant="labelLarge" style={{ color }} accessibilityLabel={t(K.memoryReact.commentCount, { count: summary.comments.length })}>{summary.comments.length}</Text>
      </View>
      {expanded ? (
        <View style={{ gap: 6 }}>
          {summary.comments.length ? summary.comments.map((comment) => (
            <View key={comment.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
              <Text variant="bodyMedium" style={{ color, flex: 1 }}>
                <Text variant="labelLarge" style={{ color }}>{comment.userLabel} </Text>
                {comment.text}
              </Text>
              {comment.userId === userId || isOwner ? (
                <IconButton icon="close" size={16} iconColor={muted} style={{ margin: 0 }} containerColor="transparent" accessibilityLabel={t(K.memoryReact.deleteComment)} onPress={() => void remove(comment.id)} />
              ) : null}
            </View>
          )) : <Text variant="bodySmall" style={{ color: muted }}>{t(K.memoryReact.noComments)}</Text>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TextInput
              dense
              mode="outlined"
              value={draft}
              maxLength={MAX_COMMENT_LENGTH}
              onChangeText={setDraft}
              placeholder={t(K.memoryReact.writeComment)}
              accessibilityLabel={t(K.memoryReact.writeComment)}
              onSubmitEditing={() => void send()}
              style={{ flex: 1, backgroundColor: onDark ? 'rgba(255,255,255,0.92)' : theme.colors.surface }}
            />
            <Button mode="contained" compact loading={busy} disabled={busy || !cleanComment(draft)} onPress={() => void send()}>{t(K.memoryReact.send)}</Button>
          </View>
        </View>
      ) : null}
      {error ? <Text variant="bodySmall" accessibilityLiveRegion="polite" style={{ color: onDark ? '#FFB4AB' : theme.colors.error }}>{error}</Text> : null}
    </View>
  );
}

function newOperationId() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
