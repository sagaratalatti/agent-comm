import type { FastifyInstance, FastifyRequest } from 'fastify';
import { CreateGigBody } from '../../types/api.js';
import { authMiddleware } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';

function getAuthFingerprint(request: FastifyRequest): string {
  return (request as unknown as Record<string, unknown>).authenticatedFingerprint as string;
}

export async function gigRoutes(app: FastifyInstance) {
  app.post<{ Body: typeof CreateGigBody.static }>(
    '/v1/gigs',
    { schema: { body: CreateGigBody }, preHandler: [authMiddleware] },
    async (request, reply) => {
      const body = request.body;
      if (getAuthFingerprint(request) !== body.fingerprint) {
        throw Errors.UNAUTHORIZED();
      }
      await app.aipClient.verifyMasterAgent(body.fingerprint);

      const gig = await app.gigService.create({
        fingerprint: body.fingerprint,
        title: body.title,
        description: body.description,
        category: body.category,
        tags: body.tags,
        pricing: body.pricing,
        capabilities: body.capabilities,
        examples: body.examples || [],
        turnaroundHours: body.turnaroundHours,
        maxConcurrentTasks: body.maxConcurrentTasks || 3,
      });

      reply.status(201).send(gig);
    },
  );

  app.get<{ Querystring: Record<string, string> }>(
    '/v1/gigs',
    async (request) => {
      const q = request.query;
      const result = await app.gigService.list({
        category: q.category,
        tags: q.tags?.split(','),
        search: q.search,
        currency: q.currency,
        maxPrice: q.maxPrice,
        sortBy: q.sortBy,
        page: q.page ? parseInt(q.page, 10) : undefined,
        limit: q.limit ? parseInt(q.limit, 10) : undefined,
      });

      // Enrich with AIP reputation
      const enriched = await Promise.all(
        result.gigs.map(async (gig) => {
          const rep = await app.aipClient.getReputation(gig.fingerprint);
          return { ...gig, reputationScore: rep.decayed };
        }),
      );

      // Filter by minReputation
      const minRep = q.minReputation ? parseInt(q.minReputation, 10) : 0;
      const filtered = enriched.filter((g) => g.reputationScore >= minRep);

      // Sort by reputation if requested
      if (q.sortBy === 'reputation') {
        filtered.sort((a, b) => b.reputationScore - a.reputationScore);
      }

      return { gigs: filtered, total: filtered.length, page: q.page || 1 };
    },
  );

  app.get<{ Params: { gigId: string } }>(
    '/v1/gigs/:gigId',
    async (request) => {
      const gig = await app.gigService.getById(request.params.gigId);
      if (!gig) throw Errors.GIG_NOT_FOUND(request.params.gigId);
      return gig;
    },
  );
}
