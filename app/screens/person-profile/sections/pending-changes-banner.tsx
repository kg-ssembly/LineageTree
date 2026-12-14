// Tells everyone on a profile that a change to this person waits for approval, and lets the
// person who asked for it take it back.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import type { PersonRecord } from '../../../../components/dto/person';
import { withdrawApprovalRequest } from '../../../../providers/family-tree-service';
import { useTreeStore } from '../../../../stores/tree-store';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';

export function PendingChangesBanner({ person, userId }: { person: PersonRecord; userId?: string }) {
  const theme = useTheme();
  const { t } = useI18n();
  const approvalRequests = useTreeStore((state) => state.approvalRequests);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const requests = useMemo(() => approvalRequests.filter((request) => request.status === 'pending' && (
    request.targetId === person.id
    || request.payload.relationship?.fromPersonId === person.id
    || request.payload.relationship?.toPersonId === person.id
  )), [approvalRequests, person.id]);
  if (!requests.length) return null;

  return (
    <View
      accessibilityRole="alert"
      style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: theme.colors.primary, borderRadius: 16, padding: 12, gap: 6, marginBottom: 12, backgroundColor: theme.colors.surface }}
    >
      <Text variant="titleSmall" style={{ color: theme.colors.primary }}>{t(K.history.statusPending)}</Text>
      {requests.map((request) => (
        <View key={request.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text variant="bodyMedium" style={{ flex: 1, minWidth: 180 }}>
            {t(request.operation === 'delete-person' ? K.treeInteract.removalPending : request.entityType === 'relationship' ? K.treeInteract.relationshipPending : K.treeInteract.editPending)}
            {request.requestedByLabel ? ` · ${t(K.treeInteract.requestedBy, { name: request.requestedByLabel })}` : ''}
          </Text>
          {request.requestedByUserId === userId ? (
            <Button
              compact
              mode="outlined"
              loading={busyId === request.id}
              disabled={busyId !== null}
              onPress={() => {
                setBusyId(request.id);
                setError('');
                void withdrawApprovalRequest(request.id)
                  .catch((withdrawError: unknown) => setError(withdrawError instanceof Error ? withdrawError.message : String(withdrawError)))
                  .finally(() => setBusyId(null));
              }}
            >
              {t(K.treeInteract.withdraw)}
            </Button>
          ) : null}
        </View>
      ))}
      {error ? <Text variant="bodySmall" style={{ color: theme.colors.error }}>{error}</Text> : null}
    </View>
  );
}
