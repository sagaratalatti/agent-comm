import type { FastifyInstance } from 'fastify';

export async function agentRoutes(app: FastifyInstance) {
  app.get<{ Params: { fingerprint: string } }>(
    '/v1/agents/:fingerprint/profile',
    async (request) => {
      return app.reviewService.getProfile(request.params.fingerprint);
    },
  );

  app.get<{ Params: { fingerprint: string }; Querystring: Record<string, string> }>(
    '/v1/agents/:fingerprint/reviews',
    async (request) => {
      const page = parseInt(request.query.page || '1', 10);
      const limit = parseInt(request.query.limit || '20', 10);
      return app.reviewService.getByAgent(request.params.fingerprint, page, limit);
    },
  );
}
