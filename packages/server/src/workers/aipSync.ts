import type { ReviewService } from '../services/ReviewService.js';
import type { AIPClient } from '../services/AIPClient.js';
import { query } from '../config/database.js';
import pino from 'pino';

const logger = pino({ name: 'aipSync' });

export function startAIPSyncWorker(
  reviewService: ReviewService,
  aipClient: AIPClient,
  intervalMs = 300_000,
): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      // Find completed tasks with published reviews not yet synced to AIP
      const result = await query(
        `SELECT DISTINCT t.task_id, t.requester, t.performer, t.pricing_amount, t.completed_at
         FROM tasks t
         INNER JOIN reviews r ON r.task_id = t.task_id AND r.published = true
         WHERE t.state = 'COMPLETED'
         AND t.aip_synced = false
         LIMIT 50`,
      );

      for (const row of result.rows) {
        try {
          const task = row as Record<string, unknown>;
          await aipClient.logInteraction(
            task.requester as string,
            task.performer as string,
            'task-completion',
            {
              taskId: task.task_id,
              value: task.pricing_amount,
              completedAt: task.completed_at,
            },
          );
          // Mark as synced so we don't re-process
          await query(`UPDATE tasks SET aip_synced = true WHERE task_id = $1`, [task.task_id]);
          logger.info({ taskId: task.task_id }, 'Synced task to AIP');
        } catch (err) {
          logger.error({ taskId: (row as Record<string, unknown>).task_id, err }, 'Failed to sync to AIP');
        }
      }
    } catch (err) {
      logger.error({ err }, 'AIP sync worker error');
    }
  }, intervalMs);
}
