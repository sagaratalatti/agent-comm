import { Errors } from '../utils/errors.js';

interface AgentData {
  fingerprint: string;
  state: number;
  ownerDID: string;
  tbaAddress?: string;
}

interface VerifiedAgent extends AgentData {
  isMaster: boolean;
}

interface ReputationData {
  decayed: number;
  raw: number;
  metrics?: Record<string, number>;
}

const CACHE_TTL_MS = 60_000; // 60 seconds

export class AIPClient {
  private cache = new Map<string, { data: unknown; expiry: number }>();

  constructor(
    private apiUrl: string,
    private apiKey: string,
  ) {}

  async verifyMasterAgent(fingerprint: string): Promise<VerifiedAgent> {
    const agent = await this.getAgent(fingerprint);

    if (agent.state !== 0) {
      throw Errors.AGENT_NOT_ACTIVE(fingerprint);
    }

    const isMaster = await this.checkIsMaster(fingerprint);
    if (!isMaster) {
      throw Errors.AGENT_NOT_MASTER(fingerprint);
    }

    return { ...agent, isMaster: true };
  }

  async getAgent(fingerprint: string): Promise<AgentData> {
    const cached = this.getCached<AgentData>(`agent:${fingerprint}`);
    if (cached) return cached;

    const res = await fetch(`${this.apiUrl}/v1/agents/${fingerprint}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });

    if (!res.ok) {
      throw Errors.AGENT_NOT_FOUND(fingerprint);
    }

    const data = (await res.json()) as AgentData;
    this.setCache(`agent:${fingerprint}`, data);
    return data;
  }

  async getReputation(fingerprint: string): Promise<ReputationData> {
    const cached = this.getCached<ReputationData>(`rep:${fingerprint}`);
    if (cached) return cached;

    const res = await fetch(`${this.apiUrl}/v1/agents/${fingerprint}/reputation`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });

    if (!res.ok) {
      return { decayed: 0, raw: 0 };
    }

    const data = (await res.json()) as ReputationData;
    this.setCache(`rep:${fingerprint}`, data);
    return data;
  }

  async logInteraction(
    from: string,
    to: string,
    type: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await fetch(`${this.apiUrl}/v1/graph/${from}/connections`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ targetFingerprint: to, interactionType: type, metadata }),
    });
  }

  private async checkIsMaster(fingerprint: string): Promise<boolean> {
    const cacheKey = `master:${fingerprint}`;
    const cached = this.getCached<boolean>(cacheKey);
    if (cached !== undefined) return cached;

    const res = await fetch(
      `${this.apiUrl}/v1/graph/${fingerprint}/connections?depth=1`,
      { headers: { Authorization: `Bearer ${this.apiKey}` } },
    );

    if (!res.ok) return false; // fail closed — deny if we can't verify

    const data = (await res.json()) as { edges: Array<{ type: string; from: string; to: string }> };
    const isChild = data.edges.some(
      (e) => e.type === 'SPAWNED_BY' && e.from === fingerprint,
    );

    this.setCache(cacheKey, !isChild);
    return !isChild;
  }

  clearCache(): void {
    this.cache.clear();
  }

  private getCached<T>(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.data as T;
  }

  private setCache(key: string, data: unknown): void {
    this.cache.set(key, { data, expiry: Date.now() + CACHE_TTL_MS });
  }
}
