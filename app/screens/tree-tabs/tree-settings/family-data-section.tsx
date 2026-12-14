import { useState } from 'react';
import { View } from 'react-native';
import { Button, HelperText, Icon, Text, useTheme } from 'react-native-paper';
import type { PersonRecord } from '../../../../components/dto/person';
import type { RelationshipRecord } from '../../../../components/dto/relationship';
import type { FamilyTree } from '../../../../components/dto/tree';
import { exportGedcom } from '../../../../components/gedcom';
import { buildPrintableTreeHtml } from '../../../../components/printable-tree';
import { pickTextFile, printHtml, saveTextFile } from '../../../../components/tree-file-io';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { importGedcomFile } from '../../../../providers';
import { getTreeSettingsFamilyMemberCardStyle } from './tree-settings-shared';

function fileSafeName(name: string) {
  return (name.trim() || 'family-tree').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'family-tree';
}

/** Export to GEDCOM, import from GEDCOM (editors) and print a family book. */
export function FamilyDataSection({ tree, people, relationships, canEdit }: {
  tree: FamilyTree;
  people: PersonRecord[];
  relationships: RelationshipRecord[];
  canEdit: boolean;
}) {
  const { t, language } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState<'export' | 'export-private' | 'import' | 'print' | null>(null);
  const [message, setMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const run = async (kind: NonNullable<typeof busy>, action: () => Promise<string | null>) => {
    setBusy(kind);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ type: 'info', text });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t(K.familyData.failed) });
    } finally {
      setBusy(null);
    }
  };

  const onExport = (privacy: 'full' | 'hide-living-details') => run(privacy === 'full' ? 'export' : 'export-private', async () => {
    const text = exportGedcom({ treeName: tree.name, people, relationships, privacy });
    await saveTextFile(`${fileSafeName(tree.name)}${privacy === 'full' ? '' : '-shareable'}.ged`, text, 'text/plain');
    return t(K.familyData.exported, { count: people.length });
  });

  const onImport = () => run('import', async () => {
    const file = await pickTextFile('.ged,.gedcom,text/plain');
    if (!file) return null;
    const result = await importGedcomFile(tree.id, file.text);
    return t(K.familyData.imported, { people: result.peopleAdded, relationships: result.relationshipsAdded });
  });

  const onPrint = () => run('print', async () => {
    await printHtml(buildPrintableTreeHtml({
      treeName: tree.name,
      people,
      relationships,
      locale: language,
      labels: {
        title: t(K.familyData.familyBook),
        generation: t(K.tree.generationLabel),
        parents: t(K.familyData.parents),
        partners: t(K.familyData.partners),
        children: t(K.familyData.children),
        generatedOn: t(K.familyData.printedOn),
        peopleCount: t(K.familyData.peopleCount),
        nee: t(K.tree.nee),
      },
    }));
    return null;
  });

  return (
    <View style={[getTreeSettingsFamilyMemberCardStyle(theme), { gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon source="database-export-outline" size={22} color={theme.colors.primary} />
        <Text variant="titleMedium" accessibilityRole="header">{t(K.familyData.title)}</Text>
      </View>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.familyData.summary)}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button mode="contained-tonal" icon="printer-outline" loading={busy === 'print'} disabled={!!busy || people.length === 0} onPress={() => { void onPrint(); }}>
          {t(K.familyData.print)}
        </Button>
        <Button mode="outlined" icon="file-download-outline" loading={busy === 'export'} disabled={!!busy || people.length === 0} onPress={() => { void onExport('full'); }}>
          {t(K.familyData.exportGedcom)}
        </Button>
        <Button mode="outlined" icon="shield-account-outline" loading={busy === 'export-private'} disabled={!!busy || people.length === 0} onPress={() => { void onExport('hide-living-details'); }}>
          {t(K.familyData.exportShareable)}
        </Button>
        {canEdit ? (
          <Button mode="outlined" icon="file-upload-outline" loading={busy === 'import'} disabled={!!busy} onPress={() => { void onImport(); }}>
            {t(K.familyData.importGedcom)}
          </Button>
        ) : null}
      </View>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.familyData.shareableHint)}</Text>
      {canEdit ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.familyData.importHint)}</Text> : null}
      {message ? (
        <HelperText type={message.type} visible accessibilityLiveRegion="polite">{message.text}</HelperText>
      ) : null}
    </View>
  );
}
