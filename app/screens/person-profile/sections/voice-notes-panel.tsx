import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, HelperText, Icon, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import type { PersonRecord, PersonVoiceNote } from '../../../../components/dto/person';
import { MAX_VOICE_NOTE_MS, MAX_VOICE_NOTES_PER_PERSON } from '../../../../components/dto/person';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { uploadVoiceNote } from '../../../../providers';
import { MemoryReactions } from '../../../../components/memory-reactions';

export function formatVoiceNoteDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

function VoiceNoteRow({ note, personId, canEdit, busy, onDelete }: { note: PersonVoiceNote; personId: string; canEdit: boolean; busy: boolean; onDelete: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const player = useAudioPlayer(note.url);
  const status = useAudioPlayerStatus(player);
  const title = note.title || t(K.voiceNotes.untitled);
  const toggle = () => {
    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.1)) void player.seekTo(0);
    player.play();
  };
  const position = status.playing || status.currentTime > 0 ? `${formatVoiceNoteDuration(status.currentTime * 1000)} / ` : '';
  return (
    <View style={{ paddingVertical: 4 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <IconButton
        icon={status.playing ? 'pause-circle' : 'play-circle'}
        size={32}
        iconColor={theme.colors.primary}
        onPress={toggle}
        accessibilityLabel={t(status.playing ? K.voiceNotes.pauseNamed : K.voiceNotes.playNamed, { title })}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyLarge" numberOfLines={1}>{title}</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {position}{formatVoiceNoteDuration(note.durationMs)}{note.recordedByLabel ? ` · ${note.recordedByLabel}` : ''}
        </Text>
      </View>
      {canEdit ? (
        <IconButton icon="delete-outline" disabled={busy} onPress={onDelete} accessibilityLabel={t(K.voiceNotes.deleteNamed, { title })} />
      ) : null}
    </View>
    <View style={{ paddingLeft: 52 }}>
      <MemoryReactions personId={personId} memoryKind="voice" memoryId={note.id} />
    </View>
    </View>
  );
}

/** Voice-note memories: record (up to 3 minutes), name and save; everyone in the tree can play them. */
export function VoiceNotesPanel({ person, canEdit, userId, userLabel, onSave, defaultTitle = '', recorderOnly = false, onSaved }: {
  person: PersonRecord;
  /** Prefills the recording's name, e.g. with the story prompt being answered. */
  defaultTitle?: string;
  /** Only the recorder, without the list of saved voice memories. */
  recorderOnly?: boolean;
  onSaved?: () => void;
  canEdit: boolean;
  userId?: string;
  userLabel?: string;
  /** Submits the full new list through the normal approval flow. */
  onSave?: (voiceNotes: PersonVoiceNote[]) => Promise<void>;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [draft, setDraft] = useState<{ uri: string; durationMs: number } | null>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stopping = useRef(false);
  const notes = person.voiceNotes ?? [];
  const editable = canEdit && !!onSave && !!userId;
  const full = notes.length >= MAX_VOICE_NOTES_PER_PERSON;

  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const durationMs = recorderState.durationMillis;
      await recorder.stop();
      if (recorder.uri) setDraft({ uri: recorder.uri, durationMs: Math.min(durationMs, MAX_VOICE_NOTE_MS) });
    } catch {
      setError(t(K.voiceNotes.recordingFailed));
    } finally {
      stopping.current = false;
    }
  };

  // Recordings stop on their own at the time limit.
  useEffect(() => {
    if (recorderState.isRecording && recorderState.durationMillis >= MAX_VOICE_NOTE_MS) void stop();
  });

  const start = async () => {
    setError('');
    setDraft(null);
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setError(t(K.voiceNotes.microphoneDenied));
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setError(t(K.voiceNotes.recordingFailed));
    }
  };

  const save = async () => {
    if (!draft || !onSave || !userId) return;
    setBusy(true);
    setError('');
    try {
      const note = await uploadVoiceNote(userId, person.treeId, person.id, { ...draft, title, recordedByLabel: userLabel });
      await onSave([...notes, note]);
      setDraft(null);
      setTitle(defaultTitle);
      onSaved?.();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t(K.voiceNotes.saveFailed));
    } finally {
      setBusy(false);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    }
  };

  const remove = async (note: PersonVoiceNote) => {
    if (!onSave) return;
    setBusy(true);
    setError('');
    try {
      // The file is deleted on the server once the change is applied.
      await onSave(notes.filter((entry) => entry.id !== note.id));
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t(K.voiceNotes.saveFailed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={recorderOnly ? { gap: 6 } : { marginTop: 16, gap: 6, padding: 14, borderRadius: 16, backgroundColor: theme.colors.surfaceVariant }}>
      {recorderOnly ? null : <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon source="microphone-outline" size={20} color={theme.colors.primary} />
        <Text variant="titleSmall" accessibilityRole="header">{t(K.voiceNotes.title)}</Text>
      </View>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {notes.length ? t(K.voiceNotes.summary) : t(editable ? K.voiceNotes.emptyEditable : K.voiceNotes.empty)}
      </Text>
      {notes.map((note) => (
        <VoiceNoteRow key={note.id} note={note} personId={person.id} canEdit={editable} busy={busy} onDelete={() => { void remove(note); }} />
      ))}
      </>}
      {editable ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          {recorderState.isRecording ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Button mode="contained" icon="stop" buttonColor={theme.colors.error} textColor={theme.colors.onError} onPress={() => { void stop(); }}>
                {t(K.voiceNotes.stop)}
              </Button>
              <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.error }}>
                {t(K.voiceNotes.recording, { time: formatVoiceNoteDuration(recorderState.durationMillis), limit: formatVoiceNoteDuration(MAX_VOICE_NOTE_MS) })}
              </Text>
            </View>
          ) : draft ? (
            <View style={{ gap: 8 }}>
              <TextInput mode="outlined" dense label={t(K.voiceNotes.nameLabel)} placeholder={t(K.voiceNotes.namePlaceholder)} value={title} onChangeText={setTitle} maxLength={120} />
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.voiceNotes.recorded, { time: formatVoiceNoteDuration(draft.durationMs) })}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button mode="contained" icon="content-save-outline" loading={busy} disabled={busy} onPress={() => { void save(); }}>{t(K.voiceNotes.save)}</Button>
                <Button mode="text" disabled={busy} onPress={() => setDraft(null)}>{t(K.voiceNotes.discard)}</Button>
              </View>
            </View>
          ) : (
            <Button mode="outlined" icon="microphone" style={{ alignSelf: 'flex-start' }} disabled={busy || full} onPress={() => { void start(); }}>
              {t(full ? K.voiceNotes.limitReached : K.voiceNotes.record)}
            </Button>
          )}
        </View>
      ) : null}
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}
    </View>
  );
}
