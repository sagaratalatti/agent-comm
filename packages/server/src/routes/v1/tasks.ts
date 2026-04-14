import type { FastifyInstance, FastifyRequest } from 'fastify';
import { CreateTaskBody } from '../../types/api.js';
import { authMiddleware } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';

function getAuthFingerprint(request: FastifyRequest): string {
  return (request as unknown as Record<string, unknown>).authenticatedFingerprint as string;
}

function verifyOwnership(request: FastifyRequest, claimedFingerprint: string): void {
  const authFp = getAuthFingerprint(request);
  if (authFp !== claimedFingerprint) {
    throw Errors.UNAUTHORIZED();
  }
}

export async function taskRoutes(app: FastifyInstance) {
  app.post<{ Body: typeof CreateTaskBody.static }>(
    '/v1/tasks',
    { schema: { body: CreateTaskBody }, preHandler: [authMiddleware] },
    async (request, reply) => {
      const body = request.body;
      verifyOwnership(request, body.requesterFingerprint);
      await app.aipClient.verifyMasterAgent(body.requesterFingerprint);

      const gig = await app.gigService.getById(body.gigId);
      if (!gig) throw Errors.GIG_NOT_FOUND(body.gigId);
      if (!gig.active) throw Errors.GIG_NOT_FOUND(body.gigId);

      await app.aipClient.verifyMasterAgent(gig.fingerprint);

      const task = await app.taskService.create({
        gigId: gig.gigId,
        requesterFingerprint: body.requesterFingerprint,
        performerFingerprint: gig.fingerprint,
        requirements: body.requirements,
        deadline: body.deadline,
        pricingCurrency: gig.pricingCurrency,
        pricingAmount: gig.pricingBasePrice,
        maxConcurrentTasks: gig.maxConcurrentTasks,
      });

      reply.status(201).send(task);
    },
  );

  app.get<{ Params: { taskId: string } }>(
    '/v1/tasks/:taskId',
    { preHandler: [authMiddleware] },
    async (request) => {
      const task = await app.taskService.getById(request.params.taskId);
      if (!task) throw Errors.TASK_NOT_FOUND(request.params.taskId);
      return task;
    },
  );

  app.get<{ Querystring: Record<string, string> }>(
    '/v1/tasks',
    { preHandler: [authMiddleware] },
    async (request) => {
      const q = request.query;
      const fingerprint = q.requester || q.performer;
      const role = q.requester ? 'requester' as const : 'performer' as const;
      if (!fingerprint) return { tasks: [] };
      return { tasks: await app.taskService.listByAgent(fingerprint, role, q.state) };
    },
  );

  app.post<{ Params: { taskId: string }; Body: { escrowTxHash: string } }>(
    '/v1/tasks/:taskId/fund',
    { preHandler: [authMiddleware] },
    async (request) => {
      return app.taskService.recordFunding(request.params.taskId, request.body.escrowTxHash);
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/accept',
    { preHandler: [authMiddleware] },
    async (request) => {
      verifyOwnership(request, request.body.fingerprint);
      const task = await app.taskService.transition(
        request.params.taskId, 'ACCEPTED', request.body.fingerprint,
      );
      return app.taskService.transition(task.taskId, 'IN_PROGRESS', request.body.fingerprint);
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/decline',
    { preHandler: [authMiddleware] },
    async (request) => {
      verifyOwnership(request, request.body.fingerprint);
      return app.taskService.transition(
        request.params.taskId, 'CANCELLED', request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string; deliverables: unknown } }>(
    '/v1/tasks/:taskId/deliver',
    { preHandler: [authMiddleware] },
    async (request) => {
      verifyOwnership(request, request.body.fingerprint);
      return app.taskService.submitDeliverables(
        request.params.taskId, request.body.deliverables, request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/complete',
    { preHandler: [authMiddleware] },
    async (request) => {
      verifyOwnership(request, request.body.fingerprint);
      // Only transition DELIVERED → UNDER_REVIEW; COMPLETED happens via
      // auto-release worker after 48h or a separate approve action
      return app.taskService.transition(
        request.params.taskId, 'UNDER_REVIEW', request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/cancel',
    { preHandler: [authMiddleware] },
    async (request) => {
      verifyOwnership(request, request.body.fingerprint);
      return app.taskService.transition(
        request.params.taskId, 'CANCELLED', request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/dispute',
    { preHandler: [authMiddleware] },
    async (request) => {
      verifyOwnership(request, request.body.fingerprint);
      return app.taskService.transition(
        request.params.taskId, 'DISPUTED', request.body.fingerprint,
      );
    },
  );
}
