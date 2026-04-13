import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TaskService } from '../services/TaskService.js';

const mockQuery = vi.fn();
vi.mock('../config/database.js', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));

describe('TaskService', () => {
  const service = new TaskService();

  beforeEach(() => mockQuery.mockReset());

  it('creates a task with correct pricing (5% fee)', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ count: '1' }] }) // concurrent tasks check
      .mockResolvedValueOnce({
        rows: [{
          task_id: 'task-1', gig_id: 'gig-1', requester: '0xaaa', performer: '0xbbb',
          state: 'CREATED', requirements: 'test', deliverables: null,
          pricing_currency: 'USDC', pricing_amount: '50.00',
          pricing_platform_fee: '2.50', pricing_performer_payout: '47.50',
          escrow_tx_hash: null, release_tx_hash: null,
          deadline: '2026-04-15T00:00:00Z', delivered_at: null, completed_at: null,
          created_at: '2026-04-13T00:00:00Z', updated_at: '2026-04-13T00:00:00Z',
        }],
      });

    const task = await service.create({
      gigId: 'gig-1',
      requesterFingerprint: '0xaaa',
      performerFingerprint: '0xbbb',
      requirements: 'test',
      deadline: '2026-04-15T00:00:00Z',
      pricingCurrency: 'USDC',
      pricingAmount: '50.00',
      maxConcurrentTasks: 3,
    });

    expect(task.taskId).toBe('task-1');
    expect(task.pricingPlatformFee).toBe('2.50');
    expect(task.pricingPerformerPayout).toBe('47.50');
  });

  it('rejects invalid state transitions', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{
        task_id: 'task-1', state: 'CREATED', requester: '0xaaa', performer: '0xbbb',
      }],
    });

    await expect(
      service.transition('task-1', 'COMPLETED', '0xaaa'),
    ).rejects.toThrow('expected');
  });
});
