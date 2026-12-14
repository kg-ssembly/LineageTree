import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { cleanComment, type MemoryKind } from '../../../components/memories';
import { consumeLimit } from './request-limits';

export type MemoryReactionAction = 'heart' | 'unheart' | 'comment' | 'delete-comment';

export interface MemoryReactionInput {
  treeId: string;
  personId: string;
  memoryKind: MemoryKind;
  memoryId: string;
  action: MemoryReactionAction;
  text?: string;
  reactionId?: string;
  operationId?: string;
}

const ID = /^[\w-]{1,200}$/;
/** One heart per person per memory. Memory ids can hold path characters, so the id is hashed. */
export function heartId(memoryKind: MemoryKind, memoryId: string, userId: string) {
  return createHash('sha256').update(`heart:${memoryKind}:${memoryId}:${userId}`).digest('hex');
}

const ACTIONS: MemoryReactionAction[] = ['heart', 'unheart', 'comment', 'delete-comment'];

/**
 * Hearts and comments on photos and voice memories. Any member of the tree may react, viewers
 * included: reacting changes no family record. Comments can be removed by their author or the owner.
 */
export async function reactToMemory(db: Firestore, actorId: string, input: MemoryReactionInput) {
  if (!input || !ID.test(input.treeId ?? '') || !ID.test(input.personId ?? '') || typeof input.memoryId !== 'string' || !input.memoryId || input.memoryId.length > 300 || !['photo', 'voice'].includes(input.memoryKind) || !ACTIONS.includes(input.action)) {
    throw new HttpsError('invalid-argument', 'Choose a memory.');
  }
  await consumeLimit(db, 'memory-reaction', actorId, 30);
  const treeRef = db.doc(`trees/${input.treeId}`);
  const personRef = db.doc(`persons/${input.personId}`);
  return db.runTransaction(async (tx) => {
    const [tree, person, user] = await Promise.all([tx.get(treeRef), tx.get(personRef), tx.get(db.doc(`users/${actorId}`))]);
    const treeData = tree.data();
    if (!tree.exists || !treeData?.memberIds?.includes(actorId) || treeData.deleting) throw new HttpsError('permission-denied', 'You cannot react in this tree.');
    const personData = person.data();
    if (!person.exists || personData?.treeId !== input.treeId) throw new HttpsError('not-found', 'This memory is no longer here.');
    const memories = input.memoryKind === 'photo' ? personData?.photos : personData?.voiceNotes;
    if (!Array.isArray(memories) || !memories.some((memory: any) => memory?.id === input.memoryId)) throw new HttpsError('not-found', 'This memory is no longer here.');

    const timestamp = new Date().toISOString();
    const userLabel = String(treeData.collaborators?.find((entry: any) => entry?.userId === actorId)?.displayName || user.data()?.displayName || 'A family member').slice(0, 120);
    const personLabel = [personData?.firstName, personData?.lastName].filter((part) => typeof part === 'string' && part.trim()).join(' ').slice(0, 160);
    const common = { personLabel, treeId: input.treeId, personId: input.personId, memoryKind: input.memoryKind, memoryId: input.memoryId, userId: actorId, userLabel, createdAt: timestamp };

    if (input.action === 'heart' || input.action === 'unheart') {
      const ref = db.doc(`memoryReactions/${heartId(input.memoryKind, input.memoryId, actorId)}`);
      if (input.action === 'heart') tx.set(ref, { ...common, kind: 'heart', text: '' });
      else tx.delete(ref);
      return { ok: true, reactionId: ref.id };
    }

    if (input.action === 'comment') {
      const text = cleanComment(String(input.text ?? ''));
      if (!text) throw new HttpsError('invalid-argument', 'Write a comment first.');
      if (!/^[\w-]{1,128}$/.test(input.operationId ?? '')) throw new HttpsError('invalid-argument', 'Try sending the comment again.');
      // The same send retried after a dropped connection writes the same comment once.
      const id = createHash('sha256').update(`${actorId}:${input.operationId}`).digest('hex');
      const ref = db.doc(`memoryReactions/${id}`);
      const existing = await tx.get(ref);
      if (!existing.exists) tx.create(ref, { ...common, kind: 'comment', text });
      return { ok: true, reactionId: id };
    }

    if (!ID.test(input.reactionId ?? '')) throw new HttpsError('invalid-argument', 'Choose a comment.');
    const ref = db.doc(`memoryReactions/${input.reactionId}`);
    const comment = await tx.get(ref);
    const data = comment.data();
    if (!comment.exists) return { ok: true, reactionId: ref.id };
    if (data?.kind !== 'comment' || data.treeId !== input.treeId) throw new HttpsError('invalid-argument', 'Choose a comment.');
    if (data.userId !== actorId && treeData.ownerId !== actorId) throw new HttpsError('permission-denied', 'Only the writer or the tree owner can remove this comment.');
    tx.delete(ref);
    return { ok: true, reactionId: ref.id };
  });
}
