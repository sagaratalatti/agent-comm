import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReviewService } from '../services/ReviewService.js';

const mockQuery = vi.fn();
vi.mock('../config/database.js', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));

describe('ReviewService', () => {
  const service = new ReviewService();

  beforeEach(() => mockQuery.mockReset());

  it('computes combined rating with 40/60 agent/human weighting', () => {
    const combined = service.computeCombinedRating(
      { quality: 5, communication: 5, timeliness: 5, overall: 5 },
      { quality: 3, communication: 3, timeliness: 3, overall: 3 },
    );
    // Agent avg = 5, Human avg = 3, Combined = 5*0.4 + 3*0.6 = 3.8
    expect(combined).toBeCloseTo(3.8, 1);
  });

  it('rejects review if task not COMPLETED', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ state: 'IN_PROGRESS', requester: '0xaaa', performer: '0xbbb', completed_at: null }],
    });

    await expect(service.submit({
      taskId: 'task-1',
      reviewerFingerprint: '0xaaa',
      agentReview: { ratings: { communication: 5, overall: 5 }, comment: 'good' },
      humanReview: { ratings: { communication: 5, overall: 5 }, comment: 'good' },
    })).rejects.toThrow();
  });
});
