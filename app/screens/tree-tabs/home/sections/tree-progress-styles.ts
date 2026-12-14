import { StyleSheet } from 'react-native';

export const treeProgressStyles = StyleSheet.create({
  strengthCard: {
    marginTop: 6,
    borderRadius: 28,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  strengthEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  strengthIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  strengthTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 16,
  },
  strengthCopy: {
    flex: 1,
    minWidth: 220,
  },
  strengthMetricWrap: {
    minWidth: 84,
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
  },
  strengthProgressTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 14,
  },
  strengthProgressFill: {
    height: '100%',
    borderRadius: 999,
  },
  strengthChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  strengthStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  strengthStatCard: {
    minWidth: 110,
    flexGrow: 1,
    flexBasis: 110,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  strengthSummaryCard: {
    marginTop: 14,
    borderRadius: 22,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionPanel: {
    marginTop: 14,
    borderRadius: 22,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionPanelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  actionPanelBody: {
    marginTop: 10,
    gap: 10,
  },
  actionItem: {
    borderRadius: 18,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  actionItemCopy: {
    flex: 1,
  },
});
