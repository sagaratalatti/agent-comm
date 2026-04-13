import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

const mockQuery = vi.fn();
vi.mock('../config/database.js', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  pool: {},
}));

describe('E2E Smoke Test', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const { buildApp } = await import('../app.js');
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('health check returns ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');
    expect(res.json().service).toBe('agent-comm');
  });

  it('GET /v1/gigs returns empty list initially', async () => {
    // GigService.list() calls query twice: first for COUNT, then for data rows
    mockQuery
      .mockResolvedValueOnce({ rows: [{ count: '0' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const res = await app.inject({ method: 'GET', url: '/v1/gigs' });
    expect(res.statusCode).toBe(200);
    expect(res.json().gigs).toEqual([]);
  });

  it('POST /v1/gigs without auth returns 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/gigs',
      payload: {
        fingerprint: '0x' + 'a'.repeat(64),
        title: 'test',
        description: 'test',
        category: 'code-analysis',
        tags: [],
        pricing: { currency: 'USDC', basePrice: '10.00', model: 'fixed' },
        capabilities: [],
        turnaroundHours: 24,
      },
    });
    expect(res.statusCode).toBe(401);
  });
});
