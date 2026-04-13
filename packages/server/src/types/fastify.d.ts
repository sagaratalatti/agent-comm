import type { AIPClient } from '../services/AIPClient.js';
import type { GigService } from '../services/GigService.js';
import type { TaskService } from '../services/TaskService.js';

declare module 'fastify' {
  interface FastifyInstance {
    aipClient: AIPClient;
    gigService: GigService;
    taskService: TaskService;
  }
}
