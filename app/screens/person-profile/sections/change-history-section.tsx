import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text, useTheme } from 'react-native-paper';
import { SectionCard } from '../../../../components';
import type { ApprovalOperation, ApprovalRequest, ApprovalRequestStatus } from '../../../../components/dto/approval';
import type { PersonRecord } from '../../../../components/dto/person';
import { buildPersonChangeHistory, type PersonHistoryField } from '../../../../components/person-change-history';
import { formatPersonName } from '../../../../components/person-formatting';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { loadPersonApprovalHistory } from '../../../../providers';
import { useTreeStore } from '../../../../stores/tree-store';

const COLLAPSED_COUNT = 5;

const OPERATION_LABELS: Record<ApprovalOperation, string> = {
  'create-person': K.history.added,
  'update-person': K.history.edited,
  'delete-person': K.history.removed,
  'create-relationship': K.history.relationshipAdded,
  'update-relationship': K.history.relationshipEdited,
  'delete-relationship': K.history.relationshipRemoved,
};

const OPERATION_ICONS: Record<ApprovalOperation, string> = {
  'create-person': 'account-plus-outline',
  'update-person': 'pencil-outline',
  'delete-person': 'account-remove-outline',
  'create-relationship': 'link-variant',
  'update-relationship': 'link-variant',
  'delete-relationship': 'link-variant-off',
};

const STATUS_LABELS: Record<ApprovalRequestStatus, string> = {
  pending: K.history.statusPending,
  approved: K.history.statusApproved,
  applied: K.history.statusApplied,
  rejected: K.history.statusRejected,
};

const FIELD_LABELS: Record<PersonHistoryField, string> = {
  firstName: K.history.fieldFirstName,
  middleNames: K.history.fieldMiddleNames,
  lastName: K.history.fieldSurname,
  maidenName: K.history.fieldMaidenName,
  nicknames: K.history.fieldNicknames,
  gender: K.history.fieldGender,
  birthDate: K.history.fieldBirthDate,
  birthPlace: K.history.fieldBirthPlace,
  deathDate: K.history.fieldDeathDate,
  hometown: K.history.fieldHometown,
  clanName: K.history.fieldClan,
  familyBranch: K.history.fieldBranch,
  notes: K.history.fieldNotes,
  lifeEvents: K.history.fieldLifeEvents,
  photos: K.history.fieldPhotos,
  preferredPhotoId: K.history.fieldProfilePhoto,
};

/** Who changed this person, when, and what: built from the tree's approval requests. */
export function ChangeHistorySection({ person, people }: { person: PersonRecord; people: PersonRecord[] }) {
  const { t, language } = useI18n();
  const theme = useTheme();
  const treeRequests = useTreeStore((state) => state.approvalRequests);
  const [personRequests, setPersonRequests] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    loadPersonApprovalHistory(person.treeId, person.id)
      .then((requests) => { if (active) setPersonRequests(requests); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [person.id, person.treeId]);

  const entries = useMemo(
    () => buildPersonChangeHistory(person.id, [...personRequests, ...treeRequests.filter((request) => request.treeId === person.treeId)]),
    [person.id, person.treeId, personRequests, treeRequests],
  );
  const peopleById = useMemo(() => new Map(people.map((entry) => [entry.id, entry])), [people]);
  const visibleEntries = expanded ? entries : entries.slice(0, COLLAPSED_COUNT);

  return (
    <SectionCard style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon source="history" size={22} color={theme.colors.primary} />
        <Text variant="titleMedium" accessibilityRole="header">{t(K.history.title)}</Text>
      </View>
      {loading && entries.length === 0 ? <ActivityIndicator accessibilityLabel={t(K.history.loading)} /> : null}
      {failed && entries.length === 0 ? <Text variant="bodySmall" style={{ color: theme.colors.error }}>{t(K.history.loadFailed)}</Text> : null}
      {!loading && !failed && entries.length === 0 ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.history.empty)}</Text>
      ) : null}
      {visibleEntries.map((entry) => {
        const otherPerson = entry.otherPersonId ? peopleById.get(entry.otherPersonId) : null;
        const fields = entry.changedFields.map((field) => t(FIELD_LABELS[field])).join(', ');
        const when = entry.at ? new Date(entry.at).toLocaleDateString(language, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
        return (
          <View key={entry.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }} accessible>
            <Icon source={OPERATION_ICONS[entry.operation]} size={20} color={theme.colors.onSurfaceVariant} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyMedium">
                {t(OPERATION_LABELS[entry.operation])}
                {otherPerson ? ` · ${formatPersonName(otherPerson)}` : ''}
              </Text>
              {fields ? <Text variant="bodySmall">{t(K.history.changedFields, { fields })}</Text> : null}
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {[when, t(K.history.byPerson, { name: entry.requestedBy || t(K.common.unknown) }), t(STATUS_LABELS[entry.status])].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        );
      })}
      {entries.length > COLLAPSED_COUNT ? (
        <Button compact onPress={() => setExpanded((value) => !value)} style={{ alignSelf: 'flex-start' }}>
          {expanded ? t(K.history.showFewer) : t(K.history.showAll, { count: entries.length })}
        </Button>
      ) : null}
    </SectionCard>
  );
}
