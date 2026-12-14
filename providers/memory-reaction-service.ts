import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functionsApi } from './firebase-provider';
import type { MemoryKind, MemoryReaction } from '../components/memories';

const REACTION_LIMIT = 500;

function mapReaction(id: string, data: Record<string, any>): MemoryReaction {
  return {
    id,
    treeId: String(data.treeId ?? ''),
    personId: String(data.personId ?? ''),
    memoryKind: data.memoryKind === 'voice' ? 'voice' : 'photo',
    memoryId: String(data.memoryId ?? ''),
    kind: data.kind === 'comment' ? 'comment' : 'heart',
    text: String(data.text ?? ''),
    userId: String(data.userId ?? ''),
    userLabel: String(data.userLabel ?? ''),
    personLabel: String(data.personLabel ?? ''),
    createdAt: String(data.createdAt ?? ''),
  };
}

/** Live hearts and comments for a tree, newest first. */
export function subscribeToMemoryReactions(treeId: string, onChange: (reactions: MemoryReaction[]) => void, onError: (error: Error) => void) {
  return onSnapshot(
    query(collection(db, 'memoryReactions'), where('treeId', '==', treeId), orderBy('createdAt', 'desc'), limit(REACTION_LIMIT)),
    (snapshot) => onChange(snapshot.docs.map((entry) => mapReaction(entry.id, entry.data()))),
    onError,
  );
}

export type MemoryTarget = { treeId: string; personId: string; memoryKind: MemoryKind; memoryId: string };

const react = (input: MemoryTarget & { action: 'heart' | 'unheart' | 'comment' | 'delete-comment'; text?: string; reactionId?: string; operationId?: string }) =>
  httpsCallable<typeof input, { ok: boolean; reactionId: string }>(functionsApi, 'reactToMemoryServer')(input).then((result) => result.data);

export const setMemoryHeart = (target: MemoryTarget, hearted: boolean) => react({ ...target, action: hearted ? 'heart' : 'unheart' });
export const addMemoryComment = (target: MemoryTarget, text: string, operationId: string) => react({ ...target, action: 'comment', text, operationId });
export const deleteMemoryComment = (target: MemoryTarget, reactionId: string) => react({ ...target, action: 'delete-comment', reactionId });
