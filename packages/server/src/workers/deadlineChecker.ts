import type { TaskService } from '../services/TaskService.js';
import type { MessageService } from '../services/MessageService.js';
import { sendToAgent } from '../ws/handler.js';
import pino from 'pino';

const logger = pino({ name: 'deadlineChecker' });

export function startDeadlineChecker(
  taskService: TaskService,
  messageService: MessageService,
  intervalMs = 1800_000,
): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const overdue = await taskService.getOverdueTasks();
      for (const task of overdue) {
        await sendToAgent(task.requester, {
          type: 'system',
          from: 'system',
          to: task.requester,
          taskId: task.taskId,
          payload: { content: `Task ${task.taskId} is past its deadline.` },
        }, messageService);
        logger.info({ taskId: task.taskId }, 'Deadline notification sent');
      }
    } catch (err) {
      logger.error({ err }, 'Deadline checker error');
    }
  }, intervalMs);
}
