import type { AIPClient } from '../services/AIPClient.js';
import type { GigService } from '../services/GigService.js';

declare module 'fastify' {
  interface FastifyInstance {
    aipClient: AIPClient;
    gigService: GigService;
  }
}
