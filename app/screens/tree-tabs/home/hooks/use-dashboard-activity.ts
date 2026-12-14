import { useMemo } from 'react';
import { canEditTreeContent } from '../../../../../components/dto/tree';
import { canUserReviewApprovalRequest } from '../../../../../components/dto/approval';
import { I18N_KEYS as K } from '../../../../../i18n/keys';
import type { SharedTabProps } from '../../shared';
import type { ActivityAttentionItem } from '../dashboard-model';

type ActivityInputs = Pick<SharedTabProps, 'approvalRequests' | 'mergeRequests' | 'notifications' | 'selectedTree' | 'trees' | 'userId'>;

/** Counts and first items of everything waiting for this user's decision. */
export function useDashboardActivity(
  { approvalRequests, mergeRequests, notifications, selectedTree, trees, userId }: ActivityInputs,
  t: (key: string, params?: Record<string, string | number | null | undefined>) => string,
) {
  return useMemo(() => {
    const activityAttentionItems: ActivityAttentionItem[] = [];
    let pendingApprovals = 0;
    let pendingInvites = 0;
    let activeMergeReviews = 0;
    let firstPendingApproval: typeof approvalRequests[number] | null = null;
    let firstPendingMergeReview: typeof mergeRequests[number] | null = null;

    for (const notification of notifications) {
      if (notification.status !== 'pending') {
        continue;
      }

      if (notification.type === 'merge-invite') {
        pendingInvites += 1;
      }

      activityAttentionItems.push({
        id: `notification-${notification.id}`,
        title: t(K.notifications.mergeInvitation),
        description: notification.message,
        createdAt: notification.createdAt,
        actionKey: 'activity-feed',
      });
    }

    for (const request of approvalRequests) {
      if (!canUserReviewApprovalRequest(request, userId)) {
        continue;
      }

      pendingApprovals += 1;
      if (!firstPendingApproval) {
        firstPendingApproval = request;
      }
      activityAttentionItems.push({
        id: `approval-${request.id}`,
        title: t(K.notifications.approvalRequest),
        description: `${request.title} · ${request.description}`,
        createdAt: request.updatedAt,
        actionKey: 'approvals',
      });
    }

    for (const request of mergeRequests) {
      if (request.status !== 'pending' && request.status !== 'changes-requested') {
        continue;
      }

      if (!(trees ?? [selectedTree]).some(tree => request.involvedTreeIds.includes(tree.id) && canEditTreeContent(tree, userId))) continue;
      activeMergeReviews += 1;
      if (!firstPendingMergeReview) {
        firstPendingMergeReview = request;
      }
      activityAttentionItems.push({
        id: `merge-${request.id}`,
        title: t(K.notifications.mergeActivity),
        description: `${request.preview.sourceTree.treeName} ↔ ${request.preview.targetTree.treeName}`,
        createdAt: request.updatedAt,
        actionKey: 'merge-reviews',
      });
    }

    activityAttentionItems.sort((left, right) => right.createdAt.localeCompare(left.createdAt));

    return {
      pendingApprovals,
      pendingInvites,
      activeMergeReviews,
      firstPendingApproval,
      firstPendingMergeReview,
      needsAttentionCount: pendingApprovals + pendingInvites + activeMergeReviews,
      latestActivityAttentionItem: activityAttentionItems[0] ?? null,
    };
  }, [approvalRequests, mergeRequests, notifications, selectedTree, t, trees, userId]);
}
