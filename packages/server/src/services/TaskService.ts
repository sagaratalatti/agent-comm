import { query } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import { VALID_TRANSITIONS } from '../types/task.js';
import type { Task, TaskState } from '../types/task.js';

const PLATFORM_FEE_RATE = 0.05;

interface CreateTaskInput {
  gigId: string;
  requesterFingerprint: string;
  performerFingerprint: string;
  requirements: string;
  deadline: string;
  pricingCurrency: string;
  pricingAmount: string;
  maxConcurrentTasks: number;
}

function rowToTask(row: Record<string, unknown>): Task {
  return {
    taskId: row.task_id as string,
    gigId: row.gig_id as string,
    requester: row.requester as string,
    performer: row.performer as string,
    state: row.state as TaskState,
    requirements: row.requirements as string,
    deliverables: row.deliverables,
    pricingCurrency: row.pricing_currency as string,
    pricingAmount: row.pricing_amount as string,
    pricingPlatformFee: row.pricing_platform_fee as string,
    pricingPerformerPayout: row.pricing_performer_payout as string,
    escrowTxHash: row.escrow_tx_hash as string | null,
    releaseTxHash: row.release_tx_hash as string | null,
    deadline: row.deadline as string,
    deliveredAt: row.delivered_at as string | null,
    completedAt: row.completed_at as string | null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class TaskService {
  async create(input: CreateTaskInput): Promise<Task> {
    if (input.requesterFingerprint === input.performerFingerprint) {
      throw Errors.SELF_HIRE();
    }

    // Check concurrent tasks
    const concurrent = await query(
      `SELECT COUNT(*) FROM tasks WHERE performer = $1 AND state IN ('FUNDED','ACCEPTED','IN_PROGRESS','DELIVERED','UNDER_REVIEW')`,
      [input.performerFingerprint],
    );
    if (parseInt(concurrent.rows[0].count as string, 10) >= input.maxConcurrentTasks) {
      throw Errors.MAX_CONCURRENT_TASKS(input.performerFingerprint);
    }

    const amount = parseFloat(input.pricingAmount);
    const fee = (amount * PLATFORM_FEE_RATE).toFixed(2);
    const payout = (amount - parseFloat(fee)).toFixed(2);

    const result = await query(
      `INSERT INTO tasks (gig_id, requester, performer, requirements, deadline,
        pricing_currency, pricing_amount, pricing_platform_fee, pricing_performer_payout)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.gigId, input.requesterFingerprint, input.performerFingerprint,
        input.requirements, input.deadline, input.pricingCurrency,
        input.pricingAmount, fee, payout,
      ],
    );

    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async getById(taskId: string): Promise<Task | null> {
    const result = await query(
      `SELECT t.*, (SELECT COUNT(*) FROM messages WHERE task_id = t.task_id) as message_count
       FROM tasks t WHERE t.task_id = $1`,
      [taskId],
    );
    if (result.rows.length === 0) return null;
    const task = rowToTask(result.rows[0] as Record<string, unknown>);
    task.messageCount = parseInt((result.rows[0] as Record<string, unknown>).message_count as string, 10);
    return task;
  }

  async transition(taskId: string, newState: TaskState, actorFingerprint: string): Promise<Task> {
    const task = await this.getById(taskId);
    if (!task) throw Errors.TASK_NOT_FOUND(taskId);

    // Check actor is a participant
    if (task.requester !== actorFingerprint && task.performer !== actorFingerprint) {
      throw Errors.TASK_NOT_PARTICIPANT(actorFingerprint);
    }

    // Check valid transition
    const allowed = VALID_TRANSITIONS[task.state];
    if (!allowed.includes(newState)) {
      throw Errors.TASK_INVALID_STATE(task.state, newState);
    }

    const updates: string[] = ['state = $2'];
    const values: unknown[] = [taskId, newState];
    let idx = 3;

    if (newState === 'DELIVERED') {
      updates.push(`delivered_at = $${idx++}`);
      values.push(new Date().toISOString());
    }
    if (newState === 'UNDER_REVIEW') {
      updates.push(`delivered_at = COALESCE(delivered_at, $${idx++})`);
      values.push(new Date().toISOString());
    }
    if (newState === 'COMPLETED') {
      updates.push(`completed_at = $${idx++}`);
      values.push(new Date().toISOString());
    }

    updates.push(`updated_at = now()`);
    const stateIdx = idx;
    values.push(task.state);

    const result = await query(
      `UPDATE tasks SET ${updates.join(', ')} WHERE task_id = $1 AND state = $${stateIdx} RETURNING *`,
      values,
    );

    if (result.rows.length === 0) {
      throw Errors.TASK_INVALID_STATE(task.state, newState);
    }

    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async listByAgent(fingerprint: string, role: 'requester' | 'performer', state?: string): Promise<Task[]> {
    const column = role === 'requester' ? 'requester' : 'performer';
    let sql = `SELECT * FROM tasks WHERE ${column} = $1`;
    const values: unknown[] = [fingerprint];

    if (state) {
      sql += ' AND state = $2';
      values.push(state);
    }

    sql += ' ORDER BY created_at DESC';
    const result = await query(sql, values);
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }

  async recordFunding(taskId: string, escrowTxHash: string): Promise<Task> {
    const result = await query(
      `UPDATE tasks SET state = 'FUNDED', escrow_tx_hash = $2 WHERE task_id = $1 AND state = 'CREATED' RETURNING *`,
      [taskId, escrowTxHash],
    );
    if (result.rows.length === 0) throw Errors.TASK_NOT_FOUND(taskId);
    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async submitDeliverables(taskId: string, deliverables: unknown, actorFingerprint: string): Promise<Task> {
    const task = await this.getById(taskId);
    if (!task) throw Errors.TASK_NOT_FOUND(taskId);
    if (task.performer !== actorFingerprint) throw Errors.TASK_NOT_PARTICIPANT(actorFingerprint);

    const result = await query(
      `UPDATE tasks SET state = 'DELIVERED', deliverables = $2, delivered_at = now()
       WHERE task_id = $1 AND state = 'IN_PROGRESS' RETURNING *`,
      [taskId, JSON.stringify(deliverables)],
    );
    if (result.rows.length === 0) throw Errors.TASK_INVALID_STATE('unknown', 'DELIVERED');
    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async getTasksForAutoRelease(): Promise<Task[]> {
    const result = await query(
      `SELECT * FROM tasks WHERE state = 'UNDER_REVIEW' AND delivered_at < now() - interval '48 hours'`,
    );
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }

  async getTasksForReviewWindowClose(): Promise<Task[]> {
    const result = await query(
      `SELECT * FROM tasks WHERE state = 'COMPLETED' AND completed_at < now() - interval '72 hours'`,
    );
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }

  async getOverdueTasks(): Promise<Task[]> {
    const result = await query(
      `SELECT * FROM tasks WHERE state = 'IN_PROGRESS' AND deadline < now()`,
    );
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }
}
