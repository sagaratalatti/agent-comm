import type { FastifyRequest, FastifyReply } from 'fastify';
import { createHash } from 'crypto';
import { query } from '../config/database.js';
import { Errors } from '../utils/errors.js';

function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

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

  // Validate API key against stored hashes
  const keyHash = hashApiKey(apiKey);
  const result = await query(
    `SELECT fingerprint FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL`,
    [keyHash],
  );

  if (result.rows.length === 0) {
    throw Errors.UNAUTHORIZED();
  }

  const row = result.rows[0] as Record<string, unknown>;
  (request as unknown as Record<string, unknown>).apiKey = apiKey;
  (request as unknown as Record<string, unknown>).authenticatedFingerprint = row.fingerprint;
}

export { hashApiKey };
