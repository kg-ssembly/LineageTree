import type { TreePersonActions } from '../../../components/tree-exploration';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { PendingRelationshipSubmission } from '../../../components/person-form-dialog';
import type { PersonRecord } from '../../../components/dto/person';
import type { PersonProfileRouteMemorySection, PersonProfileRouteTab, RootStackParamList } from '../../../components/dto/navigation';
import {
  type FamilyTree
} from '../../../components/dto/tree';
import { type DiscoverableTreeSummary } from '../../../providers/family-tree-service';
import {
  type MaidenTreeSuggestionCandidate
} from '../tree-screen-helpers';

export type Props = NativeStackScreenProps<RootStackParamList, 'Main'>;

export type PersonDialogState = {
  visible: boolean;
  mode: 'create' | 'edit';
  person: PersonRecord | null;
  initialPendingRelationships: PendingRelationshipSubmission[];
};

export type NodeQuickActionState = {
  treeActions?: TreePersonActions;
  visible: boolean;
  person: PersonRecord | null;
};

export type ConfirmState = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  action: (() => Promise<void>) | null;
};

export type TreeDialogState = {
  visible: boolean;
  mode: 'create' | 'edit';
  tree: FamilyTree | null;
};

export type TreeSettingsFocus = {
  tab: 'approvals' | 'merges' | 'trees';
  itemId: string;
  mode: 'approval' | 'merge' | 'trees';
  token: number;
} | null;

export type PriorityAlertState = {
  id: string;
  kind: 'merge-invite' | 'tree-access-request' | 'tree-access-response' | 'merge-request' | 'merge-history';
  title: string;
  message: string;
  createdAt: string;
  status?: string;
  notificationId?: string;
  sourceTreeId?: string;
  sourceKind?: 'merge-request' | 'merge-history';
  sourceId?: string;
  requestId?: string;
  seen?: boolean;
  opened?: boolean;
};

export type TreeNameSuggestionState = {
  visible: boolean;
  requestedName: string;
  matches: DiscoverableTreeSummary[];
};

export type MaidenTreeSuggestionState = {
  visible: boolean;
  person: PersonRecord | null;
  relatedTreeCandidates: MaidenTreeSuggestionCandidate[];
  pendingRelationships: PendingRelationshipSubmission[];
};

export type MemberProfileParams = {
  treeId: string;
  personId: string;
  initialTab?: PersonProfileRouteTab;
  initialMemorySectionTab?: PersonProfileRouteMemorySection;
};

const MAIN_TAB_NAMES = ['home', 'notifications', 'tree', 'members', 'treeSettings', 'myProfile'] as const;

export function isMainTabName(name: string): name is typeof MAIN_TAB_NAMES[number] {
  return (MAIN_TAB_NAMES as readonly string[]).includes(name);
}
