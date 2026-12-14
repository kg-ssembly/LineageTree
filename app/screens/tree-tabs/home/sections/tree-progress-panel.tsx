import React, { useState } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Chip, Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { BUTTON_CHROME, BUTTON_CONTENT_CHROME, GlobalStyles, SectionCard, SuggestionList } from '../../../../../components';
import { getThemeChrome } from '../../../../../constants/styles';
import { useI18n } from '../../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../../i18n/keys';
import type { PersonRecord } from '../../../../../components/dto/person';
import type { DashboardBundle, MissingMemberDetail, OverviewPriorityItem } from '../dashboard-model';
import { treeProgressStyles } from './tree-progress-styles';

const styles = GlobalStyles.treeDetail;

type DashboardTaskItem = Parameters<typeof SuggestionList>[0]['suggestions'][number] & { action: () => void };

type DashboardCardProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  backgroundColor: string;
  borderColor: string;
};

function DashboardMetricCard({ children, style, backgroundColor, borderColor }: DashboardCardProps) {
  return (
    <SectionCard
      nested
      elevation={0}
      backgroundColor={backgroundColor}
      style={[styles.dashboardMetricCard, { borderColor }, style]}
    >
      {children}
    </SectionCard>
  );
}

export type TreeProgressPanelProps = {
  isSetupMode: boolean;
  needsAttentionCount: number;
  overviewStats: Array<{ id: string; label: string; value: string }>;
  missingMemberDetails: MissingMemberDetail[];
  relationshipCount: number;
  overviewPriorityItems: OverviewPriorityItem[];
  heroDescription: string;
  deeperExpanded: boolean;
  onToggleDeeper: () => void;
  onBuildSectionLayout: (event: LayoutChangeEvent) => void;
  onOpenInfo: () => void;
  onOpenBuildInfo: () => void;
  dashboardBundles: DashboardBundle[];
  visibleStoryTasks: DashboardTaskItem[];
  visibleTreeTasks: DashboardTaskItem[];
  dismissTask: (taskId: string) => void;
  hasHiddenPrompts: boolean;
  restoreHiddenPrompts: () => void;
  currentAssignedPerson: PersonRecord | null | undefined;
  openPersonProfile: (person: PersonRecord) => void;
  onOpenAddSelf: () => void;
  onOpenAddPerson: () => void;
  canEdit: boolean;
};

/** "Help our family tree grow": progress stats, members missing details, and the full build checklist. */
export function TreeProgressPanel({
  isSetupMode,
  needsAttentionCount,
  overviewStats,
  missingMemberDetails,
  relationshipCount,
  overviewPriorityItems,
  heroDescription,
  deeperExpanded,
  onToggleDeeper,
  onBuildSectionLayout,
  onOpenInfo,
  onOpenBuildInfo,
  dashboardBundles,
  visibleStoryTasks,
  visibleTreeTasks,
  dismissTask,
  hasHiddenPrompts,
  restoreHiddenPrompts,
  currentAssignedPerson,
  openPersonProfile,
  onOpenAddSelf,
  onOpenAddPerson,
  canEdit,
}: TreeProgressPanelProps) {
  const theme = useTheme();
  const chrome = getThemeChrome(theme);
  const { t } = useI18n();
  const spotlightSubtextColor = theme.dark ? theme.colors.onPrimaryContainer : '#345447';
  const [missingDetailsExpanded, setMissingDetailsExpanded] = useState(false);
  const [overviewActionsExpanded, setOverviewActionsExpanded] = useState(false);

  return (
      <View>
        <View
          style={[
            treeProgressStyles.strengthCard,
            {
              backgroundColor: theme.colors.primaryContainer,
              borderColor: theme.colors.outlineVariant,
            },
          ]}
        >
          <View style={treeProgressStyles.strengthTopRow}>
            <View style={treeProgressStyles.strengthCopy}>
              <View style={treeProgressStyles.strengthEyebrow}>
                <View style={[treeProgressStyles.strengthIcon, { backgroundColor: theme.colors.primary }]}>
                  <Icon source="source-branch" size={18} color={theme.colors.onPrimary} />
                </View>
                <Text variant="labelLarge" style={{ color: spotlightSubtextColor }}>
                  {t(K.home.progressLabel)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="titleLarge">{t(K.home.completeYourTree)}</Text>
                <IconButton
                  icon="information-outline"
                  size={18}
                  style={{ margin: 0 }}
                  onPress={onOpenInfo}
                  accessibilityLabel={t(K.home.whyThisMatters)}
                />
              </View>
              <Text variant="bodyMedium" style={{ color: spotlightSubtextColor, marginTop: 6 }}>
                {t(K.home.hereIsTheBestNextStepToMakeYourProfileFeelFullerAndYourBranchMoreConnected)}
              </Text>
            </View>
  
          </View>
  
          <View style={treeProgressStyles.strengthChipRow}>
            <Chip compact icon={isSetupMode ? 'rocket-launch-outline' : 'check-decagram'}>
              {isSetupMode ? t(K.home.continueSetup) : t(K.home.buildYourFamily)}
            </Chip>
  
            {needsAttentionCount > 0 ? (
              <Chip
                compact
                icon="alert-circle-outline"
                style={{ backgroundColor: theme.colors.errorContainer }}
                textStyle={{ color: theme.colors.onErrorContainer }}
              >
                {t(K.home.activityCount, { count: needsAttentionCount })}
              </Chip>
            ) : null}
          </View>
  
          <View style={treeProgressStyles.strengthStatsRow}>
            {overviewStats.map((item) => (
              <View
                key={item.id}
                style={[
                  treeProgressStyles.strengthStatCard,
                  {
                    backgroundColor: chrome.primaryCardBackground,
                    borderColor: theme.colors.outlineVariant,
                  },
                ]}
              >
                <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  {item.label}
                </Text>
                <Text variant="headlineSmall">{item.value}</Text>
              </View>
            ))}
          </View>
  
          <View
            style={[
              treeProgressStyles.strengthSummaryCard,
              {
                backgroundColor: chrome.primaryCardBackground,
                borderColor: theme.colors.outlineVariant,
              },
            ]}
          >
            <View style={treeProgressStyles.actionPanelHeader}>
              <Text variant="titleMedium">
                {missingMemberDetails.length > 0 ? t(K.home.membersMissingDetails) : t(K.home.connectFamilyRelationships)}
              </Text>
              <Button
                mode="text"
                icon={missingDetailsExpanded ? 'chevron-up' : 'chevron-down'}
                onPress={() => setMissingDetailsExpanded((current) => !current)}
                style={BUTTON_CHROME}
                contentStyle={BUTTON_CONTENT_CHROME}
              >
                {missingDetailsExpanded ? t(K.common.close) : t(K.common.open)}
              </Button>
            </View>
            {missingDetailsExpanded ? (
              <>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 6 }}>
                  {missingMemberDetails.length > 0
                    ? t(K.home.missingImportantDetailsSummary, { count: missingMemberDetails.length })
                    : relationshipCount === 0
                      ? t(K.home.linkPeopleTogetherSoTheTreeBecomesAConnectedFamilyInsteadOfSeparatePages)
                      : t(K.home.theseStepsGrowTheFamilyBeyondOnePersonAndStrengthenTheBranchStructure)}
                </Text>
                <View style={treeProgressStyles.strengthChipRow}>
                  {missingMemberDetails.slice(0, 3).map((item) => (
                    <Chip key={item.personId} compact icon="account-alert-outline" onPress={item.action}>
                      {item.name}
                    </Chip>
                  ))}
                  {missingMemberDetails.length === 0 && relationshipCount > 0 ? (
                    <Chip compact icon="source-branch-check">{t(K.home.yourEssentialsAreInPlace)}</Chip>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
  
          <View
            style={[
              treeProgressStyles.actionPanel,
              {
                backgroundColor: chrome.primaryCardBackground,
                borderColor: theme.colors.outlineVariant,
              },
            ]}
          >
            <View style={treeProgressStyles.actionPanelHeader}>
              <View style={{ flex: 1 }}>
                <Text variant="titleMedium">{t(K.home.nextRecommendedAction)}</Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                  {overviewPriorityItems.length > 1
                    ? t(K.home.stepsLeftCount, { count: overviewPriorityItems.length })
                    : heroDescription}
                </Text>
              </View>
              <Button
                mode="text"
                icon={overviewActionsExpanded ? 'chevron-up' : 'chevron-down'}
                onPress={() => setOverviewActionsExpanded((current) => !current)}
                style={BUTTON_CHROME}
                contentStyle={BUTTON_CONTENT_CHROME}
              >
                {overviewActionsExpanded ? t(K.common.close) : t(K.common.open)}
              </Button>
            </View>
  
              <View style={treeProgressStyles.actionPanelBody}>
                {(overviewActionsExpanded ? overviewPriorityItems : overviewPriorityItems.slice(0, 1)).map((item) => (
                  <View
                      key={item.id}
                      style={[
                        treeProgressStyles.actionItem,
                        {
                          backgroundColor: item.tone === 'attention' ? theme.colors.errorContainer : chrome.secondaryCardBackground,
                          borderColor: item.tone === 'attention' ? theme.colors.error : chrome.sectionBorder,
                        },
                      ]}
                  >
                    <View style={treeProgressStyles.actionItemRow}>
                      <View style={treeProgressStyles.actionItemCopy}>
                        <Text variant="titleSmall" style={item.tone === 'attention' ? { color: theme.colors.onErrorContainer } : undefined}>
                          {item.title}
                        </Text>
                        <Text
                          variant="bodySmall"
                          style={{
                            marginTop: 4,
                            color: item.tone === 'attention' ? theme.colors.onErrorContainer : theme.colors.onSurfaceVariant,
                          }}
                        >
                          {item.description}
                        </Text>
                      </View>
                      <Button
                        mode={item.tone === 'attention' ? 'contained' : 'outlined'}
                        onPress={item.action}
                        style={BUTTON_CHROME}
                        buttonColor={item.tone === 'attention' ? theme.colors.error : undefined}
                        textColor={item.tone === 'attention' ? theme.colors.onError : undefined}
                        contentStyle={BUTTON_CONTENT_CHROME}
                      >
                        {item.actionLabel}
                      </Button>
                    </View>
                  </View>
                ))}
              </View>
  
          </View>
  
            <View
              onLayout={onBuildSectionLayout}
              style={[
                treeProgressStyles.actionPanel,
                {
                  backgroundColor: chrome.primaryCardBackground,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <View style={styles.sectionHeader}>
                <View style={styles.titleWrap}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text variant="titleMedium">{isSetupMode ? t(K.home.setupWizard) : t(K.home.buildYourFamily)}</Text>
                    <IconButton
                      icon="information-outline"
                      size={18}
                      style={{ margin: 0 }}
                      onPress={onOpenBuildInfo}
                      accessibilityLabel={t(K.home.aboutBuildYourFamily)}
                    />
                  </View>
                </View>
                <IconButton
                  icon={deeperExpanded ? 'chevron-up' : 'chevron-down'}
                  onPress={onToggleDeeper}
                  accessibilityLabel={deeperExpanded ? t(K.home.collapseBuildYourFamily) : t(K.home.expandBuildYourFamily)}
                />
              </View>
  
              {deeperExpanded && (visibleStoryTasks.length + visibleTreeTasks.length > 0) ? (
                <View style={{ marginTop: 14, gap: 18 }}>
                  {dashboardBundles.length > 0 ? (
                    <View style={styles.dashboardMetricRow}>
                      {dashboardBundles.map((bundle) => (
                        <DashboardMetricCard
                          key={bundle.id}
                          backgroundColor={theme.colors.elevation.level1}
                          borderColor={theme.colors.outlineVariant}
                        >
                          <Text variant="titleMedium">{bundle.title}</Text>
                          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                            {bundle.description}
                          </Text>
                          <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 10 }}>
                            {t(K.home.stepsLeftCount, { count: bundle.remainingCount })}
                          </Text>
                          <Button mode={bundle.id === 'tree' ? 'contained' : 'outlined'} onPress={bundle.action} style={[BUTTON_CHROME, { alignSelf: 'flex-start', marginTop: 12 }]} buttonColor={theme.colors.primary} textColor={theme.colors.onPrimary} contentStyle={BUTTON_CONTENT_CHROME}>
                            {bundle.actionLabel}
                          </Button>
                        </DashboardMetricCard>
                      ))}
                    </View>
                  ) : null}
  
                  {visibleStoryTasks.length > 0 ? (
                    <View>
                      <Text variant="titleMedium">{t(K.home.completeYourStory)}</Text>
                      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                        {t(K.home.theseStepsShapeYourOwnPageIntoAFullerBiography)}
                      </Text>
                      <SuggestionList
                        suggestions={visibleStoryTasks}
                        onPressSuggestion={(suggestion) => suggestion.action()}
                        onDismissSuggestion={(suggestion) => dismissTask(suggestion.id)}
                        dismissLabel={t(K.home.hide)}
                        variant="dashboard"
                        getCardColors={() => ({
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outlineVariant,
                        })}
                        getActionMode={() => 'outlined'}
                      />
                    </View>
                  ) : null}
  
                  {visibleTreeTasks.length > 0 ? (
                    <View>
                      <Text variant="titleMedium">{t(K.home.completeYourTree)}</Text>
                      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                        {t(K.home.theseStepsGrowTheFamilyBeyondOnePersonAndStrengthenTheBranchStructure)}
                      </Text>
                      <SuggestionList
                        suggestions={visibleTreeTasks}
                        onPressSuggestion={(suggestion) => suggestion.action()}
                        onDismissSuggestion={(suggestion) => dismissTask(suggestion.id)}
                        dismissLabel={t(K.home.hide)}
                        variant="dashboard"
                        getCardColors={() => ({
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outlineVariant,
                        })}
                        getActionMode={() => 'contained'}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
              {visibleStoryTasks.length + visibleTreeTasks.length === 0 ? (
                <View style={{ marginTop: 14 }}>
                  <Text variant="titleSmall">{t(K.home.yourBuildListIsClear)}</Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                    {t(K.home.yourStoryAndTreePromptsAreCoveredForNowAddANewFamilyMemberOrOpenYourProfileToKeepGrowing)}
                  </Text>
                  <View style={[styles.dashboardActionRow, { marginTop: 14 }]}>
                    {currentAssignedPerson ? (
                      <Button mode="contained" onPress={() => openPersonProfile(currentAssignedPerson)} style={BUTTON_CHROME} buttonColor={theme.colors.primary} textColor={theme.colors.onPrimary} contentStyle={BUTTON_CONTENT_CHROME}>
                        {t(K.home.openMyProfile)}
                      </Button>
                    ) : (
                      <Button mode="contained" onPress={onOpenAddSelf} style={BUTTON_CHROME} contentStyle={BUTTON_CONTENT_CHROME}>
                        {t(K.home.startMyProfile)}
                      </Button>
                    )}
                    {canEdit ? <Button mode="outlined" onPress={() => onOpenAddPerson()} style={BUTTON_CHROME} contentStyle={BUTTON_CONTENT_CHROME}>{t(K.home.addFamilyMember)}</Button> : null}
                    {hasHiddenPrompts ? <Button mode="text" onPress={restoreHiddenPrompts} style={BUTTON_CHROME} contentStyle={BUTTON_CONTENT_CHROME}>{t(K.home.restorePrompts)}</Button> : null}
                  </View>
                </View>
              ) : null}
            </View>
        </View>
      </View>
  );
}
