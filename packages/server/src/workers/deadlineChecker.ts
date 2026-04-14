import type { TaskService } from '../services/TaskService.js';
import type { MessageService } from '../services/MessageService.js';
import { sendToAgent } from '../ws/handler.js';
import pino from 'pino';

const logger = pino({ name: 'deadlineChecker' });

// Track already-notified tasks to avoid repeated notifications
const notifiedTasks = new Set<string>();

export function startDeadlineChecker(
  taskService: TaskService,
  messageService: MessageService,
  intervalMs = 1800_000,
): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const overdue = await taskService.getOverdueTasks();
      for (const task of overdue) {
        if (notifiedTasks.has(task.taskId)) continue;

        await sendToAgent(task.requester, {
          type: 'system',
          from: 'system',
          to: task.requester,
          taskId: task.taskId,
          payload: { content: `Task ${task.taskId} is past its deadline.` },
        }, messageService);
        notifiedTasks.add(task.taskId);
        logger.info({ taskId: task.taskId }, 'Deadline notification sent');
      }

      // Clean up entries for tasks no longer overdue (completed/cancelled)
      const overdueIds = new Set(overdue.map((t) => t.taskId));
      for (const id of notifiedTasks) {
        if (!overdueIds.has(id)) notifiedTasks.delete(id);
      }
    } catch (err) {
      logger.error({ err }, 'Deadline checker error');
    }
  }, intervalMs);
}
