// The card that opens beside a person on the tree: a quick look with the common actions, or a
// short "add a relative" form for the "+" placeholders. Everything saves through the usual flows.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { PanelSurface } from '../../../../components/ui/panel-surface';
import type { PersonRecord } from '../../../../components/dto/person';
import { getPersonLifeSpanLabel } from '../../../../components/dto/person';
import { formatPersonName } from '../../../../components/person-formatting';
import { isAwaitingApproval, type PendingInfo } from '../../../../components/pending-changes';
import type { RelativeSlot } from '../../../../components/tree-interaction';
import { PersonPortrait } from '../../../../components/ui/person-portrait';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';

const SLOT_TITLE_KEYS: Record<RelativeSlot, string> = {
  parent: K.treeInteract.addParentOf,
  partner: K.treeInteract.addPartnerOf,
  child: K.treeInteract.addChildOf,
};

export function TreePersonCard({
  person,
  pending,
  docked,
  canEdit,
  quickAddSlot,
  isCurrentUser,
  canRelate,
  onClose,
  onOpenProfile,
  onEdit,
  onRelate,
  onMore,
  onQuickAdd,
  onMoreDetails,
  onCancelQuickAdd,
}: {
  person: PersonRecord;
  pending?: PendingInfo;
  docked: boolean;
  canEdit: boolean;
  quickAddSlot: RelativeSlot | null;
  isCurrentUser: boolean;
  canRelate: boolean;
  onClose: () => void;
  onOpenProfile: () => void;
  onEdit: () => void;
  onRelate: () => void;
  onMore: () => void;
  onQuickAdd: (slot: RelativeSlot, name: { firstName: string; lastName: string }) => Promise<void>;
  onMoreDetails: (slot: RelativeSlot) => void;
  onCancelQuickAdd: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    // Children and parents usually share the surname; a partner's is often different.
    setFirstName('');
    setLastName(quickAddSlot && quickAddSlot !== 'partner' ? person.lastName : '');
    setError('');
  }, [person.id, person.lastName, quickAddSlot]);

  const awaiting = isAwaitingApproval(pending?.state);
  const name = formatPersonName(person);
  const save = async () => {
    if (!quickAddSlot || !firstName.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onQuickAdd(quickAddSlot, { firstName, lastName });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PanelSurface
      elevation={3}
      accessibilityRole="summary"
      accessibilityLabel={quickAddSlot ? t(SLOT_TITLE_KEYS[quickAddSlot], { name }) : name}
      style={{
        borderRadius: 20,
        padding: 14,
        gap: 10,
        backgroundColor: theme.colors.surface,
        borderWidth: awaiting ? 1.5 : 0,
        borderStyle: awaiting ? 'dashed' : 'solid',
        borderColor: theme.colors.primary,
        ...(docked ? { maxWidth: 560, width: '100%', alignSelf: 'center' } : null),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <PersonPortrait person={person} size={docked ? 48 : 56} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="titleMedium" numberOfLines={2}>{quickAddSlot ? t(SLOT_TITLE_KEYS[quickAddSlot], { name: person.firstName }) : name}</Text>
          {quickAddSlot ? null : <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{getPersonLifeSpanLabel(person)}</Text>}
        </View>
        <IconButton icon="close" size={20} accessibilityLabel={t(K.common.close)} onPress={quickAddSlot ? onCancelQuickAdd : onClose} style={{ margin: 0 }} />
      </View>

      {awaiting && !quickAddSlot ? (
        <Text variant="bodySmall" style={{ color: theme.colors.primary }}>
          {t(pending?.state === 'pending-remove' ? K.treeInteract.removalPending : K.history.statusPending)}
          {pending?.requestedByLabel ? ` · ${t(K.treeInteract.requestedBy, { name: pending.requestedByLabel })}` : ''}
        </Text>
      ) : null}

      {quickAddSlot ? (
        <View style={{ gap: 8 }}>
          <TextInput dense mode="outlined" autoFocus label={t(K.treeInteract.firstName)} value={firstName} onChangeText={setFirstName} onSubmitEditing={() => { void save(); }} disabled={saving} />
          <TextInput dense mode="outlined" label={t(K.treeInteract.lastName)} value={lastName} onChangeText={setLastName} onSubmitEditing={() => { void save(); }} disabled={saving} />
          {error ? <Text variant="bodySmall" accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button mode="contained" icon="check" onPress={() => { void save(); }} loading={saving} disabled={saving || !firstName.trim()}>{t(K.common.save)}</Button>
            <Button mode="text" onPress={() => onMoreDetails(quickAddSlot)} disabled={saving}>{t(K.treeInteract.moreDetails)}</Button>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Button compact mode="contained-tonal" icon="account-details-outline" onPress={onOpenProfile} disabled={pending?.state === 'pending-add'}>{t(K.treeInteract.openProfile)}</Button>
          {canEdit && !awaiting ? <Button compact mode="outlined" icon="pencil-outline" onPress={onEdit}>{t(K.common.edit)}</Button> : null}
          {canRelate && !isCurrentUser ? <Button compact mode="outlined" icon="account-switch-outline" onPress={onRelate}>{t(K.treeInteract.howRelated)}</Button> : null}
          <Button compact mode="text" icon="dots-horizontal" onPress={onMore} disabled={pending?.state === 'pending-add'}>{t(K.treeInteract.more)}</Button>
        </View>
      )}
    </PanelSurface>
  );
}
