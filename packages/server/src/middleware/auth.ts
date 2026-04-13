import type { FastifyRequest, FastifyReply } from 'fastify';
import { Errors } from '../utils/errors.js';

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw Errors.UNAUTHORIZED();
  }

  const apiKey = authHeader.slice(7);
  if (!apiKey || apiKey.length < 10) {
    throw Errors.UNAUTHORIZED();
  }

  // Store for downstream handlers
  (request as unknown as Record<string, unknown>).apiKey = apiKey;
}
