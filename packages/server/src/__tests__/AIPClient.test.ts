import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIPClient } from '../services/AIPClient.js';

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('AIPClient', () => {
  const client = new AIPClient('http://localhost:3001', 'test-key');

  beforeEach(() => {
    mockFetch.mockReset();
    client.clearCache();
  });

  it('verifyMasterAgent returns agent data for master agents', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ fingerprint: '0xabc', state: 0, ownerDID: 'did:ethr:0x123' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          edges: [{ type: 'OWNED_BY', from: '0xabc', to: 'did:device:123' }],
        }),
      });

    const result = await client.verifyMasterAgent('0xabc');
    expect(result.fingerprint).toBe('0xabc');
    expect(result.isMaster).toBe(true);
  });

  it('verifyMasterAgent throws for sub-agents', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ fingerprint: '0xchild', state: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          edges: [{ type: 'SPAWNED_BY', from: '0xchild', to: '0xparent' }],
        }),
      });

    await expect(client.verifyMasterAgent('0xchild')).rejects.toThrow('sub-agent');
  });

  it('getReputation returns score', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ decayed: 750, raw: 800 }),
    });

    const rep = await client.getReputation('0xabc');
    expect(rep.decayed).toBe(750);
  });

  it('caches agent lookups', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ fingerprint: '0xabc', state: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ edges: [] }),
      });

    await client.verifyMasterAgent('0xabc');
    await client.verifyMasterAgent('0xabc');
    // Only 2 fetch calls (agent + graph), not 4
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
