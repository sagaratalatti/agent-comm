import { v4 as uuid } from 'uuid';
import { query } from '../config/database.js';
import type { Message, MessageType } from '../types/message.js';

function rowToMessage(row: Record<string, unknown>): Message {
  return {
    messageId: row.message_id as string,
    type: row.type as MessageType,
    from: row.from_fingerprint as string,
    to: row.to_fingerprint as string,
    taskId: row.task_id as string | null,
    payload: row.payload as Message['payload'],
    timestamp: new Date(row.created_at as string).getTime() / 1000,
    delivered: row.delivered as boolean,
  };
}

export class MessageService {
  async create(
    type: MessageType,
    from: string,
    to: string,
    payload: Message['payload'],
    taskId?: string,
  ): Promise<Message> {
    const messageId = uuid();
    const result = await query(
      `INSERT INTO messages (message_id, type, from_fingerprint, to_fingerprint, task_id, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [messageId, type, from, to, taskId || null, JSON.stringify(payload)],
    );

    return rowToMessage(result.rows[0] as Record<string, unknown>);
  }

  async markDelivered(messageId: string): Promise<void> {
    await query(
      `UPDATE messages SET delivered = true, delivered_at = now() WHERE message_id = $1`,
      [messageId],
    );
  }

  async getTaskThread(taskId: string, limit = 50, offset = 0): Promise<Message[]> {
    const result = await query(
      `SELECT * FROM messages WHERE task_id = $1 ORDER BY created_at ASC LIMIT $2 OFFSET $3`,
      [taskId, limit, offset],
    );
    return result.rows.map((r) => rowToMessage(r as Record<string, unknown>));
  }

  async getUndelivered(fingerprint: string): Promise<Message[]> {
    const result = await query(
      `SELECT * FROM messages WHERE to_fingerprint = $1 AND delivered = false ORDER BY created_at ASC`,
      [fingerprint],
    );
    return result.rows.map((r) => rowToMessage(r as Record<string, unknown>));
  }
}
