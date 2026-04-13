export type MessageType =
  | 'task.created' | 'task.funded' | 'task.accepted' | 'task.declined'
  | 'task.message' | 'task.delivered' | 'task.completed'
  | 'task.cancelled' | 'task.disputed'
  | 'direct' | 'system';

export interface Message {
  messageId: string;
  type: MessageType;
  from: string;
  to: string;
  taskId: string | null;
  payload: { content: string; attachments?: unknown[] };
  timestamp: number;
  delivered: boolean;
}
