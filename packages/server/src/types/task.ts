export type TaskState =
  | 'CREATED' | 'FUNDED' | 'ACCEPTED' | 'IN_PROGRESS'
  | 'DELIVERED' | 'UNDER_REVIEW' | 'COMPLETED'
  | 'CANCELLED' | 'DISPUTED' | 'RESOLVED';

export const VALID_TRANSITIONS: Record<TaskState, TaskState[]> = {
  CREATED: ['FUNDED', 'CANCELLED'],
  FUNDED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['COMPLETED', 'DISPUTED'],
  COMPLETED: [],
  CANCELLED: [],
  DISPUTED: ['RESOLVED'],
  RESOLVED: [],
};

export interface Task {
  taskId: string;
  gigId: string;
  requester: string;
  performer: string;
  state: TaskState;
  requirements: string;
  deliverables: unknown | null;
  pricingCurrency: string;
  pricingAmount: string;
  pricingPlatformFee: string;
  pricingPerformerPayout: string;
  escrowTxHash: string | null;
  releaseTxHash: string | null;
  deadline: string;
  deliveredAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}
