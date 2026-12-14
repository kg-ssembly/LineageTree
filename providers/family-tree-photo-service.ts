import { useSyncStatusStore } from '../stores/sync-status-store';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import type { NewPersonPhotoInput, PersonPhoto, PersonVoiceNote } from '../components/dto/person';
import { MAX_VOICE_NOTE_BYTES, MAX_VOICE_NOTE_MS } from '../components/dto/person';
import { cropPhotoForPreferredDisplay, MAX_PHOTO_BYTES } from '../components/photo-utils';
import { storage } from './firebase-provider';
import { nowIso } from './family-tree-shared';

async function uriToBlob(uri: string): Promise<Blob> {
  const response = await fetch(uri);
  return response.blob();
}

export async function uploadPersonPhotos(
  actorUserId: string,
  treeId: string,
  personId: string,
  newPhotos: NewPersonPhotoInput[],
): Promise<PersonPhoto[]> {
  const uploadedPhotos: PersonPhoto[] = [];

  try {
    for (let index = 0; index < newPhotos.length; index += 1) {
      const photoInput = newPhotos[index];
      const uri = photoInput.uri;
      const extension = uri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'jpg';
      const safeExtension = extension === 'jpg' ? 'jpeg' : extension;
      const photoId = `${Date.now()}-${index}`;
      const path = `treePhotos/${treeId}/${personId}/${actorUserId}-${photoId}.${extension}`;
      const blob = await uriToBlob(uri);
      if (blob.size > MAX_PHOTO_BYTES) {
        throw new Error('Each photo must be smaller than 2 MB before upload.');
      }
      const storageRef = ref(storage, path);
      await uploadWithProgress(storageRef, blob, `image/${safeExtension}`, `Uploading photo ${index + 1} of ${newPhotos.length}`);
      const url = await getDownloadURL(storageRef);

      uploadedPhotos.push({
        id: photoId,
        url,
        path,
        description: photoInput.description?.trim() ?? '',
        linkedLifeEventId: photoInput.linkedLifeEventId?.trim() ?? '',
        createdAt: nowIso(),
      });
    }

    return uploadedPhotos;
  } catch (error) {
    await deletePhotos(uploadedPhotos);
    throw error;
  }
}

export async function uploadPreferredPhotoDisplayVariant(
  actorUserId: string,
  treeId: string,
  personId: string,
  preferredPhotoId: string,
  sourceUri: string,
) {
  const croppedPreferred = await cropPhotoForPreferredDisplay(sourceUri);
  if (croppedPreferred.sizeBytes > MAX_PHOTO_BYTES) {
    throw new Error('The preferred photo could not be cropped and compressed below 2 MB.');
  }

  const path = `treePhotos/${treeId}/${personId}/${actorUserId}-${preferredPhotoId}-preferred.jpeg`;
  const blob = await uriToBlob(croppedPreferred.uri);
  const storageRef = ref(storage, path);
  await uploadWithProgress(storageRef, blob, 'image/jpeg', 'Uploading profile photo');
  const url = await getDownloadURL(storageRef);

  return { url, path };
}

export function applyPreferredPhotoDisplayVariant(
  photos: PersonPhoto[],
  preferredPhotoId: string,
  preferredDisplayPhoto?: { url: string; path: string } | null,
) {
  return photos.map((photo) => {
    if (photo.id !== preferredPhotoId) {
      return {
        ...photo,
        displayUrl: '',
        displayPath: '',
      };
    }

    return {
      ...photo,
      displayUrl: preferredDisplayPhoto?.url ?? '',
      displayPath: preferredDisplayPhoto?.path ?? '',
    };
  });
}

export function resolvePreferredPhotoId(
  preferredPhotoRef: string | undefined,
  existingPhotos: PersonPhoto[],
  newPhotoUris: string[],
  uploadedPhotos: PersonPhoto[],
) {
  if (!preferredPhotoRef) {
    return '';
  }

  const existingPhoto = existingPhotos.find((photo) => photo.id === preferredPhotoRef);
  if (existingPhoto) {
    return existingPhoto.id;
  }

  const uploadedPhotoIndex = newPhotoUris.findIndex((uri) => uri === preferredPhotoRef);
  if (uploadedPhotoIndex >= 0) {
    return uploadedPhotos[uploadedPhotoIndex]?.id ?? '';
  }

  return '';
}

export function resolvePreferredPhotoSourceUri(
  preferredPhotoRef: string | undefined,
  existingPhotos: PersonPhoto[],
  newPhotos: NewPersonPhotoInput[],
) {
  if (!preferredPhotoRef) {
    return '';
  }

  const existingPhoto = existingPhotos.find((photo) => photo.id === preferredPhotoRef);
  if (existingPhoto) {
    return existingPhoto.url;
  }

  return newPhotos.find((photo) => photo.uri === preferredPhotoRef)?.uri ?? '';
}

export function normaliseNewPhotoInputs(
  newPhotoUris: string[],
  newPhotos?: NewPersonPhotoInput[],
) {
  if (Array.isArray(newPhotos) && newPhotos.length > 0) {
    return newPhotos.map((photo) => ({
      uri: photo.uri,
      description: photo.description?.trim() ?? '',
      linkedLifeEventId: photo.linkedLifeEventId?.trim() ?? '',
    }));
  }

  return newPhotoUris.map((uri) => ({ uri, description: '', linkedLifeEventId: '' }));
}

export async function deletePhotos(photos: PersonPhoto[]) {
  await Promise.all(
    photos
      .flatMap((photo) => [photo.path, photo.displayPath].filter(Boolean))
      .map(async (path) => {
        try {
          await deleteObject(ref(storage, path!));
        } catch {
          // Ignore missing objects so a partially deleted tree can still be cleaned up.
        }
      }),
  );
}


async function uploadWithProgress(storageRef: ReturnType<typeof ref>, blob: Blob, contentType: string, label: string) {
  const task = uploadBytesResumable(storageRef, blob, { contentType });
  try {
    await new Promise<void>((resolve, reject) => {
      task.on('state_changed', (snapshot) => {
        useSyncStatusStore.setState({ upload: {
          label, progress: snapshot.totalBytes ? snapshot.bytesTransferred / snapshot.totalBytes : 0,
          paused: snapshot.state === 'paused', pause: () => { task.pause(); }, resume: () => { task.resume(); }, cancel: () => { task.cancel(); },
        } });
      }, reject, () => resolve());
    });
  } finally { useSyncStatusStore.setState({ upload: null }); }
}

/** Uploads a recorded voice note to treeAudio/{treeId}/{personId}/{userId}-{time}.{ext}. */
export async function uploadVoiceNote(
  actorUserId: string,
  treeId: string,
  personId: string,
  recording: { uri: string; durationMs: number; title: string; recordedByLabel?: string },
): Promise<PersonVoiceNote> {
  const blob = await uriToBlob(recording.uri);
  if (blob.size > MAX_VOICE_NOTE_BYTES) throw new Error('Voice notes must be smaller than 5 MB.');
  // Web records WebM/Opus; native records AAC in an MP4 (.m4a) container.
  const isWebm = (blob.type || '').includes('webm') || recording.uri.startsWith('blob:');
  const contentType = isWebm ? 'audio/webm' : 'audio/mp4';
  const id = `${Date.now()}`;
  const path = `treeAudio/${treeId}/${personId}/${actorUserId}-${id}.${isWebm ? 'webm' : 'm4a'}`;
  const storageRef = ref(storage, path);
  await uploadWithProgress(storageRef, blob, contentType, 'Uploading voice note');
  return {
    id,
    path,
    url: await getDownloadURL(storageRef),
    title: recording.title.trim().slice(0, 120),
    durationMs: Math.min(MAX_VOICE_NOTE_MS, Math.max(0, Math.round(recording.durationMs))),
    recordedByUserId: actorUserId,
    ...(recording.recordedByLabel ? { recordedByLabel: recording.recordedByLabel } : {}),
    createdAt: nowIso(),
  };
}

export async function deleteVoiceNoteFile(path: string) {
  try {
    await deleteObject(ref(storage, path));
  } catch {
    // Already gone.
  }
}
