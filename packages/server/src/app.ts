import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { env } from './config/env.js';
import { AIPClient } from './services/AIPClient.js';
import { GigService } from './services/GigService.js';
import { MessageService } from './services/MessageService.js';
import { TaskService } from './services/TaskService.js';
import { ReviewService } from './services/ReviewService.js';
import { gigRoutes } from './routes/v1/gigs.js';
import { taskRoutes } from './routes/v1/tasks.js';
import { reviewRoutes } from './routes/v1/reviews.js';
import { agentRoutes } from './routes/v1/agents.js';
import { ApiError } from './utils/errors.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(rateLimit, { max: 100, timeWindow: '1 minute' });

  // Services
  const aipClient = new AIPClient(env.aipApiUrl, env.aipApiKey);
  app.decorate('aipClient', aipClient);

  const gigService = new GigService();
  app.decorate('gigService', gigService);

  const taskService = new TaskService();
  app.decorate('taskService', taskService);

  const messageService = new MessageService();
  app.decorate('messageService', messageService);

  const reviewService = new ReviewService();
  app.decorate('reviewService', reviewService);

  await app.register(gigRoutes);
  await app.register(taskRoutes);
  await app.register(reviewRoutes);
  await app.register(agentRoutes);

  // Error handler
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, statusCode: error.statusCode },
      });
      return;
    }
    request.log.error(error);
    reply.status(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error', statusCode: 500 },
    });
  });

  // Health
  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'agent-comm',
  }));

  return app;
}
