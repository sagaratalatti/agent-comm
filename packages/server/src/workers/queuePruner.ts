import { pruneExpired } from '../ws/queue.js';
import pino from 'pino';

const logger = pino({ name: 'queuePruner' });

export function startQueuePruner(intervalMs = 21600_000): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const pruned = await pruneExpired();
      if (pruned > 0) {
        logger.info({ pruned }, 'Pruned expired messages from queues');
      }
    } catch (err) {
      logger.error({ err }, 'Queue pruner error');
    }
  }, intervalMs);
}
