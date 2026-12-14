import { useEffect } from 'react';
import { create } from 'zustand';
import type { MemoryReaction } from '../components/memories';
import { subscribeToMemoryReactions } from '../providers/memory-reaction-service';

type MemoryReactionState = {
  treeId: string | null;
  reactions: MemoryReaction[];
  error: string;
};

export const useMemoryReactionStore = create<MemoryReactionState>(() => ({ treeId: null, reactions: [], error: '' }));

// One live listener per tree, shared by every screen that shows hearts and comments.
let activeTreeId: string | null = null;
let listeners = 0;
let stop: (() => void) | null = null;

function retain(treeId: string) {
  if (activeTreeId !== treeId) {
    stop?.();
    activeTreeId = treeId;
    listeners = 0;
    useMemoryReactionStore.setState({ treeId, reactions: [], error: '' });
    stop = subscribeToMemoryReactions(
      treeId,
      (reactions) => { if (activeTreeId === treeId) useMemoryReactionStore.setState({ reactions, error: '' }); },
      (error) => { if (activeTreeId === treeId) useMemoryReactionStore.setState({ error: error.message }); },
    );
  }
  listeners += 1;
  return () => {
    if (activeTreeId !== treeId) return;
    listeners -= 1;
    if (listeners <= 0) {
      stop?.(); stop = null; activeTreeId = null; listeners = 0;
      useMemoryReactionStore.setState({ treeId: null, reactions: [] });
    }
  };
}

/** Hearts and comments for the tree, kept live while any caller is mounted. */
export function useMemoryReactions(treeId: string | null | undefined) {
  useEffect(() => (treeId ? retain(treeId) : undefined), [treeId]);
  return useMemoryReactionStore((state) => (state.treeId === treeId ? state.reactions : EMPTY));
}

const EMPTY: MemoryReaction[] = [];
