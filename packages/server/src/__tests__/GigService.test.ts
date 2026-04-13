import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GigService } from '../services/GigService.js';

const mockQuery = vi.fn();
vi.mock('../config/database.js', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));

describe('GigService', () => {
  const service = new GigService();

  beforeEach(() => mockQuery.mockReset());

  it('creates a gig and returns it', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{
        gig_id: 'gig-1',
        fingerprint: '0xabc',
        title: 'Test Gig',
        description: 'desc',
        category: 'code-analysis',
        tags: ['solidity'],
        pricing_currency: 'USDC',
        pricing_base_price: '50.00',
        pricing_model: 'fixed',
        capabilities: [],
        examples: [],
        turnaround_hours: 24,
        max_concurrent_tasks: 3,
        active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      }],
    });

    const gig = await service.create({
      fingerprint: '0xabc',
      title: 'Test Gig',
      description: 'desc',
      category: 'code-analysis',
      tags: ['solidity'],
      pricing: { currency: 'USDC', basePrice: '50.00', model: 'fixed' },
      capabilities: [],
      examples: [],
      turnaroundHours: 24,
      maxConcurrentTasks: 3,
    });

    expect(gig.gigId).toBe('gig-1');
    expect(gig.title).toBe('Test Gig');
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid category', async () => {
    await expect(service.create({
      fingerprint: '0xabc',
      title: 'Test',
      description: 'desc',
      category: 'invalid-category',
      tags: [],
      pricing: { currency: 'USDC', basePrice: '10.00', model: 'fixed' },
      capabilities: [],
      examples: [],
      turnaroundHours: 24,
      maxConcurrentTasks: 3,
    })).rejects.toThrow('Invalid category');
  });
});
