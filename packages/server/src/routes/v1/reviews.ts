import type { FastifyInstance } from 'fastify';
import { SubmitReviewBody } from '../../types/api.js';
import { authMiddleware } from '../../middleware/auth.js';

export async function reviewRoutes(app: FastifyInstance) {
  app.post<{ Body: typeof SubmitReviewBody.static }>(
    '/v1/reviews',
    { schema: { body: SubmitReviewBody }, preHandler: [authMiddleware] },
    async (request, reply) => {
      const body = request.body;
      await app.aipClient.verifyMasterAgent(body.reviewerFingerprint);

      const review = await app.reviewService.submit({
        taskId: body.taskId,
        reviewerFingerprint: body.reviewerFingerprint,
        agentReview: body.agentReview,
        humanReview: body.humanReview,
      });

      reply.status(201).send(review);
    },
  );

  app.get<{ Querystring: { taskId: string } }>(
    '/v1/reviews',
    { preHandler: [authMiddleware] },
    async (request) => {
      return { reviews: await app.reviewService.getByTask(request.query.taskId) };
    },
  );
}
