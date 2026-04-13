import type { TaskService } from '../services/TaskService.js';
import pino from 'pino';

const logger = pino({ name: 'autoRelease' });

export function startAutoReleaseWorker(taskService: TaskService, intervalMs = 3600_000): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const tasks = await taskService.getTasksForAutoRelease();
      logger.info({ count: tasks.length }, 'Auto-release check');

      for (const task of tasks) {
        try {
          await taskService.transition(task.taskId, 'COMPLETED', task.requester);
          logger.info({ taskId: task.taskId }, 'Auto-released task');
        } catch (err) {
          logger.error({ taskId: task.taskId, err }, 'Failed to auto-release');
        }
      }
    } catch (err) {
      logger.error({ err }, 'Auto-release worker error');
    }
  }, intervalMs);
}
