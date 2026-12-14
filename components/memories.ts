import type { PersonPhoto, PersonRecord, PersonVoiceNote } from './dto/person';

/** Hearts and comments on a photo or voice memory. Written only by the memory reaction Cloud Function. */
export type MemoryKind = 'photo' | 'voice';
export type MemoryReactionKind = 'heart' | 'comment';

export interface MemoryReaction {
  id: string;
  treeId: string;
  personId: string;
  memoryKind: MemoryKind;
  memoryId: string;
  kind: MemoryReactionKind;
  text: string;
  userId: string;
  userLabel: string;
  /** The name of the person the memory belongs to, when the reaction was made. */
  personLabel?: string;
  createdAt: string;
}

export const MAX_TAGS_PER_PHOTO = 20;
export const MAX_COMMENT_LENGTH = 280;
const ID_PATTERN = /^[\w-]{1,200}$/;

/** Clean a photo's tagged people: valid ids only, no repeats, never the owner of the photo. */
export function normaliseTaggedIds(raw: unknown, ownerPersonId?: string): string[] {
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  raw.forEach((value) => {
    if (typeof value !== 'string' || !ID_PATTERN.test(value) || value === ownerPersonId || ids.includes(value)) return;
    if (ids.length < MAX_TAGS_PER_PHOTO) ids.push(value);
  });
  return ids;
}

export type OwnedPhoto = { owner: PersonRecord; photo: PersonPhoto };

/** Photos on other people's profiles that this person is tagged in, newest first. */
export function taggedPhotosFor(personId: string, people: PersonRecord[]): OwnedPhoto[] {
  return people
    .filter((owner) => owner.id !== personId)
    .flatMap((owner) => owner.photos
      .filter((photo) => photo.taggedPersonIds?.includes(personId))
      .map((photo) => ({ owner, photo })))
    .sort((a, b) => b.photo.createdAt.localeCompare(a.photo.createdAt));
}

/** Toggle a person in or out of a photo's tags. */
export function toggleTag(photo: PersonPhoto, personId: string, ownerPersonId: string): PersonPhoto {
  const current = photo.taggedPersonIds ?? [];
  const next = current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId];
  return { ...photo, taggedPersonIds: normaliseTaggedIds(next, ownerPersonId) };
}

export type ReelItem =
  | { kind: 'photo'; key: string; owner: PersonRecord; photo: PersonPhoto; createdAt: string }
  | { kind: 'voice'; key: string; owner: PersonRecord; note: PersonVoiceNote; createdAt: string };

/** A person's photos, tagged photos and voice memories, oldest first, for the full-screen family reel. */
export function reelItems(person: PersonRecord, people: PersonRecord[]): ReelItem[] {
  const own: ReelItem[] = person.photos.map((photo) => ({ kind: 'photo', key: `photo:${person.id}:${photo.id}`, owner: person, photo, createdAt: photo.createdAt }));
  const tagged: ReelItem[] = taggedPhotosFor(person.id, people).map(({ owner, photo }) => ({ kind: 'photo', key: `photo:${owner.id}:${photo.id}`, owner, photo, createdAt: photo.createdAt }));
  const voices: ReelItem[] = (person.voiceNotes ?? []).map((note) => ({ kind: 'voice', key: `voice:${person.id}:${note.id}`, owner: person, note, createdAt: note.createdAt }));
  return [...own, ...tagged, ...voices].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key));
}

/** How long each reel slide stays: photos a few seconds, voice memories as long as the recording. */
export function reelSlideDuration(item: ReelItem, photoMs = 5000): number {
  if (item.kind === 'photo') return photoMs;
  return Math.min(5 * 60_000, Math.max(3000, item.note.durationMs + 800));
}

export type ReactionSummary = { hearts: number; heartedByMe: boolean; comments: MemoryReaction[] };

/** Hearts and comments for one memory. Comments oldest first so a conversation reads down. */
export function summariseReactions(reactions: MemoryReaction[], memoryKind: MemoryKind, memoryId: string, userId: string | null | undefined): ReactionSummary {
  const mine = reactions.filter((reaction) => reaction.memoryKind === memoryKind && reaction.memoryId === memoryId);
  const hearts = mine.filter((reaction) => reaction.kind === 'heart');
  return {
    hearts: hearts.length,
    heartedByMe: !!userId && hearts.some((reaction) => reaction.userId === userId),
    comments: mine.filter((reaction) => reaction.kind === 'comment').sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

/** Clean comment text: trimmed, at most one blank line in a row. Empty means "nothing to post". */
export function cleanComment(text: string): string {
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_COMMENT_LENGTH);
}

/** Hearts and comments from the last two weeks show in Notifications. */
export const MEMORY_NOTICE_WINDOW_MS = 14 * 86_400_000;

/** Reactions by other family members, newest first, for the notifications feed. */
export function reactionNotifications(reactions: MemoryReaction[], userId: string | null | undefined, sinceIso: string, limit = 30): MemoryReaction[] {
  return reactions
    .filter((reaction) => reaction.userId !== userId && reaction.createdAt >= sinceIso)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

/** Step through memory prompts by swiping; wraps around at both ends. */
export function nextPromptIndex(index: number, length: number, direction: 1 | -1): number {
  if (length <= 0) return 0;
  return (((index + direction) % length) + length) % length;
}

/** A horizontal swipe is a page turn when it travels far enough or fast enough and mostly sideways. */
export function swipeDirection(dx: number, dy: number, vx: number): 1 | -1 | 0 {
  if (Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  if (dx <= -48 || vx <= -0.5) return 1;
  if (dx >= 48 || vx >= 0.5) return -1;
  return 0;
}
