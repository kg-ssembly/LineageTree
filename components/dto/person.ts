import { isExactPersonDate } from '../person-date';
import { translate } from '../../i18n';
import { I18N_KEYS as K } from '../../i18n/keys';

export type PersonLifeStatus = 'living' | 'deceased' | 'unknown';

export type PersonGender = 'unspecified' | 'female' | 'male' | 'non-binary' | 'other';

export type PersonLifeEventType = 'married' | 'divorced' | 'moved' | 'graduated' | 'retired' | 'milestone' | 'death' | 'child-born' | 'custom';

export interface PersonLifeEvent {
  id: string;
  type: PersonLifeEventType;
  title: string;
  date: string;
  description: string;
}

export interface PersonPhoto {
  id: string;
  url: string;
  path: string;
  displayUrl?: string;
  displayPath?: string;
  description?: string;
  linkedLifeEventId?: string;
  /** Other people in this photo. It also shows on their profiles. */
  taggedPersonIds?: string[];
  createdAt: string;
}

/** A recorded voice memory, stored at treeAudio/{treeId}/{personId}/{userId}-{time}.m4a. */
export interface PersonVoiceNote {
  id: string;
  url: string;
  path: string;
  title: string;
  durationMs: number;
  recordedByUserId: string;
  recordedByLabel?: string;
  createdAt: string;
}

export const MAX_VOICE_NOTE_MS = 3 * 60_000;
export const MAX_VOICE_NOTE_BYTES = 5 * 1024 * 1024;
export const MAX_VOICE_NOTES_PER_PERSON = 30;

/** Keeps only well-formed voice notes stored under this person's audio folder. */
export function normaliseVoiceNotes(raw: unknown, scope?: { treeId: string; personId: string }): PersonVoiceNote[] {
  if (!Array.isArray(raw)) return [];
  const prefix = scope ? `treeAudio/${scope.treeId}/${scope.personId}/` : 'treeAudio/';
  const seen = new Set<string>();
  return raw.flatMap((entry): PersonVoiceNote[] => {
    const note = entry as Partial<PersonVoiceNote> | null;
    if (!note || typeof note.path !== 'string' || typeof note.url !== 'string' || !note.path.startsWith(prefix) || note.path.includes('..')) return [];
    const id = typeof note.id === 'string' && note.id ? note.id.slice(0, 120) : note.path;
    if (seen.has(id)) return [];
    seen.add(id);
    return [{
      id,
      path: note.path,
      url: note.url,
      title: typeof note.title === 'string' ? note.title.trim().slice(0, 120) : '',
      durationMs: Math.max(0, Math.min(MAX_VOICE_NOTE_MS, Number(note.durationMs) || 0)),
      recordedByUserId: typeof note.recordedByUserId === 'string' ? note.recordedByUserId : '',
      ...(typeof note.recordedByLabel === 'string' ? { recordedByLabel: note.recordedByLabel.slice(0, 120) } : {}),
      createdAt: typeof note.createdAt === 'string' ? note.createdAt : '',
    }];
  }).slice(0, MAX_VOICE_NOTES_PER_PERSON);
}

export interface NewPersonPhotoInput {
  uri: string;
  description?: string;
  linkedLifeEventId?: string;
}

export interface PersonTreeMembership {
  treeId: string;
  role: 'member' | 'subject' | 'branch-member' | 'canonical';
  joinedAt: string;
  addedByUserId?: string;
  source?: 'manual' | 'merge' | 'invite' | 'import';
}

export interface PersonRecord {
  id: string;
  treeId: string;
  treeMembershipIds: string[];
  treeMemberships: PersonTreeMembership[];
  ownerId: string;
  firstName: string;
  middleNames?: string;
  lastName: string;
  /** Maiden name (birth surname before marriage). Optional. */
  maidenName?: string;
  birthSurnameStatus?: 'same' | 'different' | 'unknown';
  nicknames?: string[];
  clanName?: string;
  familyBranch?: string;
  hometown?: string;
  birthPlace?: string;
  surnameVariantHints?: string[];
  canonicalPersonId?: string;
  duplicatePersonIds?: string[];
  birthDate: string;
  deathDate: string;
  lifeStatus?: PersonLifeStatus;
  gender: PersonGender;
  notes: string;
  lifeEvents: PersonLifeEvent[];
  photos: PersonPhoto[];
  voiceNotes?: PersonVoiceNote[];
  /** Google profile image used as a fallback until the family adds a photo. */
  profilePhotoUrl?: string;
  preferredPhotoId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonInput {
  firstName: string;
  middleNames?: string;
  lastName: string;
  /** Maiden name (birth surname before marriage). Optional. */
  maidenName?: string;
  birthSurnameStatus?: 'same' | 'different' | 'unknown';
  hometown?: string;
  birthPlace?: string;
  surnameVariantHints?: string[];
  birthDate: string;
  deathDate: string;
  lifeStatus?: PersonLifeStatus;
  gender: PersonGender;
  notes: string;
  lifeEvents: PersonLifeEvent[];
  preferredPhotoRef?: string;
  cropPreferredPhotoRef?: string;
}

export interface PersonMutationPayload extends PersonInput {
  existingPhotos: PersonPhoto[];
  removedPhotos: PersonPhoto[];
  newPhotoUris: string[];
  newPhotos?: NewPersonPhotoInput[];
  /** Replaces the voice notes when given (already uploaded to Storage). */
  voiceNotes?: PersonVoiceNote[];
  surnameVariantHints?: string[];
}

export function getPreferredPersonPhoto(person?: PersonRecord | null) {
  if (!person?.preferredPhotoId) {
    return null;
  }

  return person.photos.find((photo) => photo.id === person.preferredPhotoId) ?? null;
}

export function getPersonTreeMembershipIds(person?: PersonRecord | null) {
  if (!person) {
    return [];
  }

  if (Array.isArray(person.treeMembershipIds) && person.treeMembershipIds.length > 0) {
    return [...new Set(person.treeMembershipIds)];
  }

  return person.treeId ? [person.treeId] : [];
}

export function getDisplayPersonPhoto(person?: PersonRecord | null) {
  const preferredPhoto = getPreferredPersonPhoto(person);
  if (preferredPhoto) {
    return preferredPhoto.displayUrl
      ? {
          ...preferredPhoto,
          url: preferredPhoto.displayUrl,
          path: preferredPhoto.displayPath ?? preferredPhoto.path,
        }
      : preferredPhoto;
  }

  const firstPhoto = person?.photos[0];
  if (firstPhoto) {
    return firstPhoto;
  }

  if (person?.profilePhotoUrl) {
    return {
      id: 'profile-photo',
      url: person.profilePhotoUrl,
      path: '',
      createdAt: person.updatedAt || person.createdAt,
    } satisfies PersonPhoto;
  }

  return null;
}

function getPersonAgeInYears(person?: PersonRecord | null) {
  if (!person?.birthDate) {
    return null;
  }

  const birthDate = parsePersonDate(person.birthDate);
  if (!birthDate) {
    return null;
  }

  if (getPersonLifeStatus(person) !== 'living' && !parsePersonDate(person.deathDate)) return null;
  const endDate = parsePersonDate(person.deathDate) ?? new Date();
  let age = endDate.getFullYear() - birthDate.getFullYear();
  const monthDelta = endDate.getMonth() - birthDate.getMonth();

  if (monthDelta < 0 || (monthDelta === 0 && endDate.getDate() < birthDate.getDate())) {
    age -= 1;
  }

  return age;
}

export function getPersonFallbackAvatarIcon(person?: PersonRecord | null) {
  const ageInYears = getPersonAgeInYears(person);
  if (typeof ageInYears === 'number' && ageInYears >= 0 && ageInYears <= 2) {
    return 'baby-face-outline';
  }

  if (person?.gender === 'female') {
    return 'human-female';
  }

  if (person?.gender === 'male') {
    return 'human-male';
  }

  return 'account';
}

export function parsePersonDate(value: string) {
  if (!isExactPersonDate(value)) {
    return null;
  }

  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatPersonDate(value: string) {
  if (/^~\d{4}$/.test(value)) return `About ${value.slice(1)}`;
  const parsed = parsePersonDate(value);
  if (!parsed) {
    return value || translate(K.common.unknown);
  }

  return formatDate(parsed);
}

export function formatDate(date: Date) {
  const day = date.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  return `${day} ${month} ${year}`;
}

export function getPersonLifeStatus(person?: Pick<PersonRecord, 'deathDate' | 'lifeStatus'> | null): PersonLifeStatus {
  return person?.lifeStatus ?? (person?.deathDate?.trim() ? 'deceased' : 'living');
}

export function isPersonDeceased(person?: PersonRecord | null) {
  return getPersonLifeStatus(person) === 'deceased';
}

export function getPersonPresenceLabel(person?: PersonRecord | null) {
  if (getPersonLifeStatus(person) === 'unknown') return translate(K.common.unknown);
  if (isPersonDeceased(person) && !person?.deathDate) return translate(K.personProfile.inMemory);
  if (person?.deathDate) {
    return `${translate(K.personProfile.inMemory)} • ${formatPersonDate(person.deathDate)}`;
  }

  return translate(K.common.present);
}

export function getPersonLifeSpanLabel(person?: PersonRecord | null) {
  if (!person) {
    return translate(K.personProfile.unknownLifespan);
  }

  const birthLabel = person.birthDate ? formatPersonDate(person.birthDate) : translate(K.personProfile.birthDateUnknown);
  const deathLabel = person.deathDate ? formatPersonDate(person.deathDate) : getPersonPresenceLabel(person);
  return `${birthLabel} - ${deathLabel}`;
}

export function getLifeEventTypeLabel(type: PersonLifeEventType) {
  switch (type) {
    case 'married':
      return translate(K.memories.eventTypeMarried);
    case 'divorced':
      return translate(K.memories.eventTypeDivorced);
    case 'moved':
      return translate(K.memories.eventTypeMoved);
    case 'graduated':
      return translate(K.memories.eventTypeGraduated);
    case 'retired':
      return translate(K.memories.eventTypeRetired);
    case 'milestone':
      return translate(K.memories.eventTypeMilestone);
    case 'death':
      return translate(K.memories.eventTypeDeath);
    case 'child-born':
      return translate(K.memories.eventTypeChildBorn);
    default:
      return translate(K.memories.eventTypeCustom);
  }
}
