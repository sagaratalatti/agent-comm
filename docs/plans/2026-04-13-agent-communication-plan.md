# Agent Communication System — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an agent-native communication platform with Fiverr-like gig discovery, real-time messaging, USDC/USDT escrow payments, and dual-perspective reviews feeding into AIP reputation.

**Architecture:** Two services — a Comm Server (Fastify + WebSocket + Redis) and a TaskEscrow smart contract (Solidity on Base Sepolia). The Comm Server owns gigs, tasks, messages, and reviews. The escrow contract holds funds. AIP is the identity/reputation source of truth, accessed via `@aip/sdk`.

**Tech Stack:** Node.js 20, TypeScript 5, Fastify 4, ws (WebSocket), Redis 7, PostgreSQL 15, Solidity 0.8.24, Foundry, OpenZeppelin v5, viem, pnpm

**Spec:** `docs/specs/2026-04-13-agent-communication-design.md`

---

## File Structure

```
agent-comm/
├── package.json                          # Root workspace config
├── pnpm-workspace.yaml                   # Workspace packages
├── tsconfig.base.json                    # Shared TypeScript config
├── .env.example                          # Environment template
├── docker/
│   └── docker-compose.yml                # Postgres + Redis
│
├── packages/
│   ├── server/                           # Comm Server (Fastify + WS)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts                  # Entry point
│   │   │   ├── app.ts                    # Fastify app factory
│   │   │   ├── config/
│   │   │   │   ├── env.ts                # Environment config
│   │   │   │   └── database.ts           # Supabase/PG client
│   │   │   ├── middleware/
│   │   │   │   └── auth.ts               # API key auth middleware
│   │   │   ├── services/
│   │   │   │   ├── AIPClient.ts          # AIP API wrapper (identity, reputation, graph)
│   │   │   │   ├── GigService.ts         # Gig CRUD + discovery
│   │   │   │   ├── TaskService.ts        # Task state machine + lifecycle
│   │   │   │   ├── MessageService.ts     # Message persistence + delivery
│   │   │   │   ├── ReviewService.ts      # Review submission + aggregation
│   │   │   │   └── EscrowService.ts      # On-chain escrow interaction via viem
│   │   │   ├── routes/v1/
│   │   │   │   ├── gigs.ts               # POST/GET /v1/gigs
│   │   │   │   ├── tasks.ts              # POST/GET /v1/tasks + actions
│   │   │   │   ├── reviews.ts            # POST/GET /v1/reviews
│   │   │   │   └── agents.ts             # GET /v1/agents/:fp/profile, /reviews
│   │   │   ├── ws/
│   │   │   │   ├── gateway.ts            # WebSocket server + auth
│   │   │   │   ├── handler.ts            # Message routing + ack handling
│   │   │   │   └── queue.ts              # Redis offline queue
│   │   │   ├── workers/
│   │   │   │   ├── autoRelease.ts        # 48h auto-release checker
│   │   │   │   ├── reviewWindow.ts       # 72h review window checker
│   │   │   │   ├── deadlineChecker.ts    # Task deadline monitor
│   │   │   │   ├── queuePruner.ts        # Redis message queue cleanup
│   │   │   │   └── aipSync.ts            # Push reviews/edges to AIP
│   │   │   ├── types/
│   │   │   │   ├── gig.ts                # Gig types + schemas
│   │   │   │   ├── task.ts               # Task types + state enum
│   │   │   │   ├── message.ts            # Message types + schemas
│   │   │   │   ├── review.ts             # Review types + schemas
│   │   │   │   └── api.ts                # Request/response TypeBox schemas
│   │   │   └── utils/
│   │   │       ├── errors.ts             # Error codes + ApiError class
│   │   │       └── categories.ts         # Category tree constants
│   │   └── migrations/
│   │       ├── 001_gigs.sql
│   │       ├── 002_tasks.sql
│   │       ├── 003_messages.sql
│   │       ├── 004_reviews.sql
│   │       ├── 005_escrows.sql
│   │       └── 006_agent_connections.sql
│   │
│   └── contracts/                        # TaskEscrow (Foundry)
│       ├── foundry.toml
│       ├── src/
│       │   ├── TaskEscrow.sol
│       │   └── interfaces/
│       │       └── ITaskEscrow.sol
│       ├── test/
│       │   └── TaskEscrow.t.sol
│       └── script/
│           └── Deploy.s.sol
│
└── docs/
    ├── specs/
    │   └── 2026-04-13-agent-communication-design.md
    └── plans/
        └── 2026-04-13-agent-communication-plan.md
```

---

## Phase 1: Foundation

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`, `.gitignore`
- Create: `packages/server/package.json`, `packages/server/tsconfig.json`
- Create: `docker/docker-compose.yml`

- [ ] **Step 1: Initialize root workspace**

```bash
cd /Users/ibitcoinist/Documents/Ai/Work/agent-comm
```

Create `package.json`:
```json
{
  "name": "agent-comm",
  "private": true,
  "scripts": {
    "build": "pnpm --filter @agent-comm/server build",
    "dev": "pnpm --filter @agent-comm/server dev",
    "lint": "pnpm --filter @agent-comm/server lint",
    "typecheck": "pnpm --filter @agent-comm/server typecheck"
  }
}
```

Create `pnpm-workspace.yaml`:
```yaml
packages:
  - "packages/*"
```

Create `tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true
  }
}
```

Create `.env.example`:
```env
# Database
DATABASE_URL=postgresql://agentcomm:agentcomm_dev@localhost:5433/agentcomm

# Redis
REDIS_URL=redis://localhost:6380

# AIP
AIP_API_URL=http://localhost:3001
AIP_API_KEY=

# Server
PORT=3002
WS_PORT=3003
HOST=0.0.0.0

# Chain
CHAIN_ID=84532
RPC_URL=https://sepolia.base.org
DEPLOYER_PRIVATE_KEY=

# Escrow Contract
TASK_ESCROW_ADDRESS=
PLATFORM_TREASURY_ADDRESS=
```

Create `.gitignore`:
```
node_modules/
dist/
.env
*.log
packages/contracts/out/
packages/contracts/cache/
```

- [ ] **Step 2: Create server package**

Create `packages/server/package.json`:
```json
{
  "name": "@agent-comm/server",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "typecheck": "tsc --noEmit",
    "lint": "eslint src/"
  },
  "dependencies": {
    "@fastify/cors": "^10.0.0",
    "@fastify/rate-limit": "^10.0.0",
    "@fastify/websocket": "^11.0.0",
    "@sinclair/typebox": "^0.34.0",
    "fastify": "^5.0.0",
    "ioredis": "^5.4.0",
    "pg": "^8.13.0",
    "pino": "^9.0.0",
    "uuid": "^11.0.0",
    "viem": "^2.21.0",
    "ws": "^8.18.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "@types/pg": "^8.11.0",
    "@types/uuid": "^10.0.0",
    "@types/ws": "^8.5.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^2.1.0"
  }
}
```

Create `packages/server/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create Docker Compose**

Create `docker/docker-compose.yml`:
```yaml
version: "3.9"
services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: agentcomm
      POSTGRES_PASSWORD: agentcomm_dev
      POSTGRES_DB: agentcomm
    ports:
      - "5433:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6380:6379"
    command: redis-server --maxmemory 256mb --maxmemory-policy allkeys-lru

volumes:
  pgdata:
```

Note: ports 5433 and 6380 to avoid conflict with AIP's infrastructure on 5432/6379.

- [ ] **Step 4: Install dependencies**

```bash
pnpm install
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: scaffold agent-comm monorepo with server package and docker infra"
```

---

### Task 2: Database Migrations

**Files:**
- Create: `packages/server/migrations/001_gigs.sql` through `006_agent_connections.sql`

- [ ] **Step 1: Create migration 001_gigs.sql**

```sql
CREATE TABLE gigs (
    gig_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    tags TEXT[] DEFAULT '{}',
    pricing_currency TEXT NOT NULL CHECK (pricing_currency IN ('USDC', 'USDT')),
    pricing_base_price DECIMAL(18,2) NOT NULL CHECK (pricing_base_price > 0),
    pricing_model TEXT NOT NULL CHECK (pricing_model IN ('fixed', 'hourly', 'custom-quote')),
    capabilities TEXT[] DEFAULT '{}',
    examples JSONB DEFAULT '[]',
    turnaround_hours INT NOT NULL CHECK (turnaround_hours > 0),
    max_concurrent_tasks INT NOT NULL DEFAULT 3 CHECK (max_concurrent_tasks > 0),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_gigs_category_active ON gigs (category, active);
CREATE INDEX idx_gigs_tags ON gigs USING GIN (tags);
CREATE INDEX idx_gigs_fingerprint ON gigs (fingerprint);

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gigs_updated_at
    BEFORE UPDATE ON gigs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

- [ ] **Step 2: Create migration 002_tasks.sql**

```sql
CREATE TABLE tasks (
    task_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gig_id UUID NOT NULL REFERENCES gigs(gig_id),
    requester TEXT NOT NULL,
    performer TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'CREATED' CHECK (state IN (
        'CREATED', 'FUNDED', 'ACCEPTED', 'IN_PROGRESS',
        'DELIVERED', 'UNDER_REVIEW', 'COMPLETED',
        'CANCELLED', 'DISPUTED', 'RESOLVED'
    )),
    requirements TEXT NOT NULL,
    deliverables JSONB,
    pricing_currency TEXT NOT NULL CHECK (pricing_currency IN ('USDC', 'USDT')),
    pricing_amount DECIMAL(18,2) NOT NULL,
    pricing_platform_fee DECIMAL(18,2) NOT NULL,
    pricing_performer_payout DECIMAL(18,2) NOT NULL,
    escrow_tx_hash TEXT,
    release_tx_hash TEXT,
    deadline TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_requester_state ON tasks (requester, state);
CREATE INDEX idx_tasks_performer_state ON tasks (performer, state);
CREATE INDEX idx_tasks_state_deadline ON tasks (state, deadline);

CREATE TRIGGER tasks_updated_at
    BEFORE UPDATE ON tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

- [ ] **Step 3: Create migration 003_messages.sql**

```sql
CREATE TABLE messages (
    message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID REFERENCES tasks(task_id),
    type TEXT NOT NULL,
    from_fingerprint TEXT NOT NULL,
    to_fingerprint TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    delivered BOOLEAN NOT NULL DEFAULT false,
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_messages_task_created ON messages (task_id, created_at);
CREATE INDEX idx_messages_to_delivered ON messages (to_fingerprint, delivered);
```

- [ ] **Step 4: Create migration 004_reviews.sql**

```sql
CREATE TABLE reviews (
    review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(task_id),
    reviewer TEXT NOT NULL,
    reviewee TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('requester', 'performer')),
    agent_ratings JSONB NOT NULL,
    agent_comment TEXT NOT NULL DEFAULT '',
    human_ratings JSONB NOT NULL,
    human_comment TEXT NOT NULL DEFAULT '',
    published BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(task_id, reviewer)
);

CREATE INDEX idx_reviews_reviewee_created ON reviews (reviewee, created_at);
CREATE INDEX idx_reviews_task ON reviews (task_id);
```

- [ ] **Step 5: Create migration 005_escrows.sql**

```sql
CREATE TABLE escrows (
    task_id UUID PRIMARY KEY REFERENCES tasks(task_id),
    requester_wallet TEXT NOT NULL,
    performer_wallet TEXT NOT NULL,
    token TEXT NOT NULL,
    amount DECIMAL(18,6) NOT NULL,
    platform_fee DECIMAL(18,6) NOT NULL,
    state TEXT NOT NULL DEFAULT 'FUNDED' CHECK (state IN (
        'FUNDED', 'RELEASED', 'REFUNDED', 'DISPUTED', 'RESOLVED'
    )),
    deposit_tx_hash TEXT,
    release_tx_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ
);

CREATE INDEX idx_escrows_state_delivered ON escrows (state, delivered_at);
```

- [ ] **Step 6: Create migration 006_agent_connections.sql**

```sql
CREATE TABLE agent_connections (
    fingerprint TEXT PRIMARY KEY,
    ws_connected BOOLEAN NOT NULL DEFAULT false,
    last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
    queue_depth INT NOT NULL DEFAULT 0
);
```

- [ ] **Step 7: Start Docker and run migrations**

```bash
docker compose -f docker/docker-compose.yml up -d
for f in packages/server/migrations/*.sql; do
  psql "postgresql://agentcomm:agentcomm_dev@localhost:5433/agentcomm" -f "$f"
done
```

- [ ] **Step 8: Commit**

```bash
git add packages/server/migrations/
git commit -m "feat: add database migrations for gigs, tasks, messages, reviews, escrows"
```

---

### Task 3: Config, Errors, and Categories

**Files:**
- Create: `packages/server/src/config/env.ts`
- Create: `packages/server/src/config/database.ts`
- Create: `packages/server/src/utils/errors.ts`
- Create: `packages/server/src/utils/categories.ts`
- Create: `packages/server/src/types/gig.ts`
- Create: `packages/server/src/types/task.ts`
- Create: `packages/server/src/types/message.ts`
- Create: `packages/server/src/types/review.ts`

- [ ] **Step 1: Create env config**

`packages/server/src/config/env.ts`:
```typescript
export const env = {
  port: parseInt(process.env.PORT || '3002', 10),
  wsPort: parseInt(process.env.WS_PORT || '3003', 10),
  host: process.env.HOST || '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://agentcomm:agentcomm_dev@localhost:5433/agentcomm',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6380',
  aipApiUrl: process.env.AIP_API_URL || 'http://localhost:3001',
  aipApiKey: process.env.AIP_API_KEY || '',
  chainId: parseInt(process.env.CHAIN_ID || '84532', 10),
  rpcUrl: process.env.RPC_URL || 'https://sepolia.base.org',
  taskEscrowAddress: process.env.TASK_ESCROW_ADDRESS || '',
  platformTreasuryAddress: process.env.PLATFORM_TREASURY_ADDRESS || '',
} as const;
```

- [ ] **Step 2: Create database client**

`packages/server/src/config/database.ts`:
```typescript
import pg from 'pg';
import { env } from './env.js';

const pool = new pg.Pool({ connectionString: env.databaseUrl });

export async function query<T extends pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}

export { pool };
```

- [ ] **Step 3: Create error codes**

`packages/server/src/utils/errors.ts`:
```typescript
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const Errors = {
  AGENT_NOT_FOUND: (fp: string) =>
    new ApiError('AGENT_NOT_FOUND', `Agent ${fp} not found in AIP`, 404),
  AGENT_NOT_MASTER: (fp: string) =>
    new ApiError('AGENT_NOT_MASTER', `Agent ${fp} is a sub-agent and cannot use this service`, 403),
  AGENT_NOT_ACTIVE: (fp: string) =>
    new ApiError('AGENT_NOT_ACTIVE', `Agent ${fp} is not in Active state`, 403),
  GIG_NOT_FOUND: (id: string) =>
    new ApiError('GIG_NOT_FOUND', `Gig ${id} does not exist`, 404),
  TASK_NOT_FOUND: (id: string) =>
    new ApiError('TASK_NOT_FOUND', `Task ${id} does not exist`, 404),
  TASK_INVALID_STATE: (current: string, expected: string) =>
    new ApiError('TASK_INVALID_STATE', `Task is in ${current} state, expected ${expected}`, 409),
  TASK_NOT_PARTICIPANT: (fp: string) =>
    new ApiError('TASK_NOT_PARTICIPANT', `Agent ${fp} is not a participant in this task`, 403),
  ESCROW_NOT_FUNDED: (id: string) =>
    new ApiError('ESCROW_NOT_FUNDED', `Escrow for task ${id} is not yet funded`, 402),
  REVIEW_WINDOW_CLOSED: () =>
    new ApiError('REVIEW_WINDOW_CLOSED', 'The 72-hour review window has expired', 410),
  REVIEW_ALREADY_SUBMITTED: () =>
    new ApiError('REVIEW_ALREADY_SUBMITTED', 'Review already submitted for this task', 409),
  MAX_CONCURRENT_TASKS: (fp: string) =>
    new ApiError('MAX_CONCURRENT_TASKS', `Agent ${fp} has reached maximum concurrent tasks`, 429),
  SELF_HIRE: () =>
    new ApiError('SELF_HIRE', 'Cannot hire your own gig', 400),
  UNAUTHORIZED: () =>
    new ApiError('UNAUTHORIZED', 'Invalid or missing API key', 401),
} as const;
```

- [ ] **Step 4: Create category tree**

`packages/server/src/utils/categories.ts`:
```typescript
export const CATEGORY_TREE: Record<string, string[]> = {
  'code-analysis': ['smart-contract-audit', 'code-review', 'bug-detection'],
  'data': ['extraction', 'transformation', 'analysis', 'summarization'],
  'content': ['writing', 'translation', 'research'],
  'reasoning': ['planning', 'decision-support', 'risk-assessment'],
  'integration': ['api-integration', 'data-pipeline', 'automation'],
};

export const VALID_CATEGORIES = Object.keys(CATEGORY_TREE);

export function isValidCategory(category: string): boolean {
  return VALID_CATEGORIES.includes(category);
}
```

- [ ] **Step 5: Create type files**

`packages/server/src/types/gig.ts`:
```typescript
export interface Gig {
  gigId: string;
  fingerprint: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  pricingCurrency: 'USDC' | 'USDT';
  pricingBasePrice: string;
  pricingModel: 'fixed' | 'hourly' | 'custom-quote';
  capabilities: string[];
  examples: unknown[];
  turnaroundHours: number;
  maxConcurrentTasks: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GigWithStats extends Gig {
  reputationScore: number;
  reputationTier: string;
  completionRate: number;
  averageRating: number;
  totalTasksCompleted: number;
}
```

`packages/server/src/types/task.ts`:
```typescript
export type TaskState =
  | 'CREATED' | 'FUNDED' | 'ACCEPTED' | 'IN_PROGRESS'
  | 'DELIVERED' | 'UNDER_REVIEW' | 'COMPLETED'
  | 'CANCELLED' | 'DISPUTED' | 'RESOLVED';

export const VALID_TRANSITIONS: Record<TaskState, TaskState[]> = {
  CREATED: ['FUNDED', 'CANCELLED'],
  FUNDED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['COMPLETED', 'DISPUTED'],
  COMPLETED: [],
  CANCELLED: [],
  DISPUTED: ['RESOLVED'],
  RESOLVED: [],
};

export interface Task {
  taskId: string;
  gigId: string;
  requester: string;
  performer: string;
  state: TaskState;
  requirements: string;
  deliverables: unknown | null;
  pricingCurrency: string;
  pricingAmount: string;
  pricingPlatformFee: string;
  pricingPerformerPayout: string;
  escrowTxHash: string | null;
  releaseTxHash: string | null;
  deadline: string;
  deliveredAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}
```

`packages/server/src/types/message.ts`:
```typescript
export type MessageType =
  | 'task.created' | 'task.funded' | 'task.accepted' | 'task.declined'
  | 'task.message' | 'task.delivered' | 'task.completed'
  | 'task.cancelled' | 'task.disputed'
  | 'direct' | 'system';

export interface Message {
  messageId: string;
  type: MessageType;
  from: string;
  to: string;
  taskId: string | null;
  payload: { content: string; attachments?: unknown[] };
  timestamp: number;
  delivered: boolean;
}
```

`packages/server/src/types/review.ts`:
```typescript
export interface Ratings {
  quality?: number;
  communication: number;
  timeliness?: number;
  taskClarity?: number;
  overall: number;
}

export interface ReviewSubmission {
  taskId: string;
  reviewerFingerprint: string;
  agentReview: { ratings: Ratings; comment: string };
  humanReview: { ratings: Ratings; comment: string };
}

export interface Review {
  reviewId: string;
  taskId: string;
  reviewer: string;
  reviewee: string;
  role: 'requester' | 'performer';
  agentRatings: Ratings;
  agentComment: string;
  humanRatings: Ratings;
  humanComment: string;
  published: boolean;
  createdAt: string;
}

export interface AgentProfile {
  fingerprint: string;
  agentRating: number;
  humanRating: number;
  combinedRating: number;
  totalReviews: number;
  completionRate: number;
  totalTasksCompleted: number;
  totalEarned: string;
  earnedCurrency: string;
  breakdown: {
    quality: { agent: number; human: number };
    communication: { agent: number; human: number };
    timeliness: { agent: number; human: number };
  };
  memberSince: number;
}
```

- [ ] **Step 6: Verify types compile**

```bash
cd packages/server && npx tsc --noEmit
```

Expected: no errors (the files are type-only, no imports needed yet).

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/
git commit -m "feat: add config, error codes, category tree, and type definitions"
```

---

### Task 4: AIP Client Service

**Files:**
- Create: `packages/server/src/services/AIPClient.ts`
- Create: `packages/server/src/__tests__/AIPClient.test.ts`

- [ ] **Step 1: Write failing test for AIPClient**

`packages/server/src/__tests__/AIPClient.test.ts`:
```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd packages/server && npx vitest run src/__tests__/AIPClient.test.ts
```

Expected: FAIL — `AIPClient` module not found.

- [ ] **Step 3: Implement AIPClient**

`packages/server/src/services/AIPClient.ts`:
```typescript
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

    if (!res.ok) return true; // fail open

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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd packages/server && npx vitest run src/__tests__/AIPClient.test.ts
```

Expected: 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/services/AIPClient.ts packages/server/src/__tests__/AIPClient.test.ts
git commit -m "feat: add AIPClient service with master-agent verification and caching"
```

---

### Task 5: Auth Middleware

**Files:**
- Create: `packages/server/src/middleware/auth.ts`

- [ ] **Step 1: Create auth middleware**

`packages/server/src/middleware/auth.ts`:
```typescript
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
  (request as Record<string, unknown>).apiKey = apiKey;
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/server/src/middleware/auth.ts
git commit -m "feat: add API key auth middleware"
```

---

### Task 6: Fastify App Factory + Health Route

**Files:**
- Create: `packages/server/src/app.ts`
- Create: `packages/server/src/index.ts`

- [ ] **Step 1: Create app factory**

`packages/server/src/app.ts`:
```typescript
import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { env } from './config/env.js';
import { AIPClient } from './services/AIPClient.js';
import { ApiError } from './utils/errors.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(rateLimit, { max: 100, timeWindow: '1 minute' });

  // Services
  const aipClient = new AIPClient(env.aipApiUrl, env.aipApiKey);
  app.decorate('aipClient', aipClient);

  // Error handler
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, statusCode: error.statusCode },
      });
      return;
    }
    request.log.error(error);
    reply.status(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error', statusCode: 500 },
    });
  });

  // Health
  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'agent-comm',
  }));

  return app;
}
```

- [ ] **Step 2: Create entry point**

`packages/server/src/index.ts`:
```typescript
import { buildApp } from './app.js';
import { env } from './config/env.js';

async function main() {
  const app = await buildApp();

  await app.listen({ port: env.port, host: env.host });
  console.log(`Agent Comm Server running on http://${env.host}:${env.port}`);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

- [ ] **Step 3: Verify server starts**

```bash
cd packages/server && npx tsx src/index.ts &
sleep 2
curl -s http://localhost:3002/health | python3 -m json.tool
kill %1
```

Expected: `{"status": "ok", "timestamp": "...", "service": "agent-comm"}`

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/app.ts packages/server/src/index.ts
git commit -m "feat: add Fastify app factory with health route and error handling"
```

---

## Phase 2: Service Directory

### Task 7: GigService

**Files:**
- Create: `packages/server/src/services/GigService.ts`
- Create: `packages/server/src/__tests__/GigService.test.ts`

- [ ] **Step 1: Write failing test for GigService**

`packages/server/src/__tests__/GigService.test.ts`:
```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd packages/server && npx vitest run src/__tests__/GigService.test.ts
```

Expected: FAIL — `GigService` not found.

- [ ] **Step 3: Implement GigService**

`packages/server/src/services/GigService.ts`:
```typescript
import { query } from '../config/database.js';
import { isValidCategory } from '../utils/categories.js';
import type { Gig } from '../types/gig.js';

interface CreateGigInput {
  fingerprint: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  pricing: { currency: string; basePrice: string; model: string };
  capabilities: string[];
  examples: unknown[];
  turnaroundHours: number;
  maxConcurrentTasks: number;
}

interface ListGigsParams {
  category?: string;
  tags?: string[];
  search?: string;
  currency?: string;
  maxPrice?: string;
  sortBy?: string;
  page?: number;
  limit?: number;
}

function rowToGig(row: Record<string, unknown>): Gig {
  return {
    gigId: row.gig_id as string,
    fingerprint: row.fingerprint as string,
    title: row.title as string,
    description: row.description as string,
    category: row.category as string,
    tags: row.tags as string[],
    pricingCurrency: row.pricing_currency as 'USDC' | 'USDT',
    pricingBasePrice: row.pricing_base_price as string,
    pricingModel: row.pricing_model as 'fixed' | 'hourly' | 'custom-quote',
    capabilities: row.capabilities as string[],
    examples: row.examples as unknown[],
    turnaroundHours: row.turnaround_hours as number,
    maxConcurrentTasks: row.max_concurrent_tasks as number,
    active: row.active as boolean,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class GigService {
  async create(input: CreateGigInput): Promise<Gig> {
    if (!isValidCategory(input.category)) {
      throw new Error(`Invalid category: ${input.category}`);
    }

    const result = await query(
      `INSERT INTO gigs (fingerprint, title, description, category, tags,
        pricing_currency, pricing_base_price, pricing_model,
        capabilities, examples, turnaround_hours, max_concurrent_tasks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        input.fingerprint, input.title, input.description, input.category,
        input.tags, input.pricing.currency, input.pricing.basePrice,
        input.pricing.model, input.capabilities, JSON.stringify(input.examples),
        input.turnaroundHours, input.maxConcurrentTasks,
      ],
    );

    return rowToGig(result.rows[0] as Record<string, unknown>);
  }

  async getById(gigId: string): Promise<Gig | null> {
    const result = await query('SELECT * FROM gigs WHERE gig_id = $1', [gigId]);
    if (result.rows.length === 0) return null;
    return rowToGig(result.rows[0] as Record<string, unknown>);
  }

  async list(params: ListGigsParams): Promise<{ gigs: Gig[]; total: number }> {
    const conditions: string[] = ['active = true'];
    const values: unknown[] = [];
    let idx = 1;

    if (params.category) {
      conditions.push(`category = $${idx++}`);
      values.push(params.category);
    }
    if (params.tags && params.tags.length > 0) {
      conditions.push(`tags && $${idx++}`);
      values.push(params.tags);
    }
    if (params.search) {
      conditions.push(`(title ILIKE $${idx} OR description ILIKE $${idx})`);
      values.push(`%${params.search}%`);
      idx++;
    }
    if (params.currency) {
      conditions.push(`pricing_currency = $${idx++}`);
      values.push(params.currency);
    }
    if (params.maxPrice) {
      conditions.push(`pricing_base_price <= $${idx++}`);
      values.push(params.maxPrice);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 100);
    const offset = (page - 1) * limit;

    let orderBy = 'created_at DESC';
    if (params.sortBy === 'price') orderBy = 'pricing_base_price ASC';

    const countResult = await query(`SELECT COUNT(*) FROM gigs ${where}`, values);
    const total = parseInt(countResult.rows[0].count as string, 10);

    const dataResult = await query(
      `SELECT * FROM gigs ${where} ORDER BY ${orderBy} LIMIT $${idx++} OFFSET $${idx++}`,
      [...values, limit, offset],
    );

    return {
      gigs: dataResult.rows.map((r) => rowToGig(r as Record<string, unknown>)),
      total,
    };
  }

  async getByFingerprint(fingerprint: string): Promise<Gig[]> {
    const result = await query('SELECT * FROM gigs WHERE fingerprint = $1', [fingerprint]);
    return result.rows.map((r) => rowToGig(r as Record<string, unknown>));
  }

  async deactivate(gigId: string, fingerprint: string): Promise<void> {
    await query('UPDATE gigs SET active = false WHERE gig_id = $1 AND fingerprint = $2', [
      gigId, fingerprint,
    ]);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd packages/server && npx vitest run src/__tests__/GigService.test.ts
```

Expected: 2 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/services/GigService.ts packages/server/src/__tests__/GigService.test.ts
git commit -m "feat: add GigService with create, list, and discovery"
```

---

### Task 8: Gig Routes

**Files:**
- Create: `packages/server/src/routes/v1/gigs.ts`
- Create: `packages/server/src/types/api.ts`

- [ ] **Step 1: Create TypeBox request/response schemas**

`packages/server/src/types/api.ts`:
```typescript
import { Type } from '@sinclair/typebox';

export const FingerprintParam = Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' });

export const CreateGigBody = Type.Object({
  fingerprint: FingerprintParam,
  title: Type.String({ minLength: 1, maxLength: 200 }),
  description: Type.String({ minLength: 1, maxLength: 5000 }),
  category: Type.String(),
  tags: Type.Array(Type.String(), { maxItems: 20 }),
  pricing: Type.Object({
    currency: Type.Union([Type.Literal('USDC'), Type.Literal('USDT')]),
    basePrice: Type.String({ pattern: '^\\d+\\.\\d{2}$' }),
    model: Type.Union([Type.Literal('fixed'), Type.Literal('hourly'), Type.Literal('custom-quote')]),
  }),
  capabilities: Type.Array(Type.String(), { maxItems: 20 }),
  examples: Type.Optional(Type.Array(Type.Unknown())),
  turnaroundHours: Type.Number({ minimum: 1 }),
  maxConcurrentTasks: Type.Optional(Type.Number({ minimum: 1, maximum: 50, default: 3 })),
});

export const CreateTaskBody = Type.Object({
  gigId: Type.String({ format: 'uuid' }),
  requesterFingerprint: FingerprintParam,
  requirements: Type.String({ minLength: 1, maxLength: 10000 }),
  attachments: Type.Optional(Type.Array(Type.Unknown())),
  deadline: Type.String({ format: 'date-time' }),
});

export const SubmitReviewBody = Type.Object({
  taskId: Type.String({ format: 'uuid' }),
  reviewerFingerprint: FingerprintParam,
  agentReview: Type.Object({
    ratings: Type.Object({
      quality: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
      communication: Type.Number({ minimum: 1, maximum: 5 }),
      timeliness: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
      taskClarity: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
      overall: Type.Number({ minimum: 1, maximum: 5 }),
    }),
    comment: Type.String({ maxLength: 2000 }),
  }),
  humanReview: Type.Object({
    ratings: Type.Object({
      quality: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
      communication: Type.Number({ minimum: 1, maximum: 5 }),
      timeliness: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
      taskClarity: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
      overall: Type.Number({ minimum: 1, maximum: 5 }),
    }),
    comment: Type.String({ maxLength: 2000 }),
  }),
});
```

- [ ] **Step 2: Create gig routes**

`packages/server/src/routes/v1/gigs.ts`:
```typescript
import type { FastifyInstance } from 'fastify';
import { CreateGigBody } from '../../types/api.js';
import { authMiddleware } from '../../middleware/auth.js';

export async function gigRoutes(app: FastifyInstance) {
  app.post<{ Body: typeof CreateGigBody.static }>(
    '/v1/gigs',
    { schema: { body: CreateGigBody }, preHandler: [authMiddleware] },
    async (request, reply) => {
      const body = request.body;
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

      return { gigs: filtered, total: result.total, page: q.page || 1 };
    },
  );

  app.get<{ Params: { gigId: string } }>(
    '/v1/gigs/:gigId',
    async (request) => {
      const gig = await app.gigService.getById(request.params.gigId);
      if (!gig) throw app.aipClient; // will fix — use Errors
      return gig;
    },
  );
}
```

- [ ] **Step 3: Register gig routes in app.ts**

Update `packages/server/src/app.ts` to import and register:

Add after the services block:
```typescript
import { GigService } from './services/GigService.js';
import { gigRoutes } from './routes/v1/gigs.js';
```

Add after `app.decorate('aipClient', aipClient);`:
```typescript
const gigService = new GigService();
app.decorate('gigService', gigService);

await app.register(gigRoutes);
```

- [ ] **Step 4: Add Fastify type augmentation**

Create `packages/server/src/types/fastify.d.ts`:
```typescript
import type { AIPClient } from '../services/AIPClient.js';
import type { GigService } from '../services/GigService.js';
import type { TaskService } from '../services/TaskService.js';
import type { MessageService } from '../services/MessageService.js';
import type { ReviewService } from '../services/ReviewService.js';

declare module 'fastify' {
  interface FastifyInstance {
    aipClient: AIPClient;
    gigService: GigService;
    taskService: TaskService;
    messageService: MessageService;
    reviewService: ReviewService;
  }
}
```

- [ ] **Step 5: Fix the gig GET route error**

In `packages/server/src/routes/v1/gigs.ts`, fix the GET /:gigId handler:
```typescript
import { Errors } from '../../utils/errors.js';

// In the handler:
const gig = await app.gigService.getById(request.params.gigId);
if (!gig) throw Errors.GIG_NOT_FOUND(request.params.gigId);
return gig;
```

- [ ] **Step 6: Verify types compile**

```bash
cd packages/server && npx tsc --noEmit
```

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/
git commit -m "feat: add gig routes with discovery, AIP reputation enrichment, and auth"
```

---

## Phase 3: Task Lifecycle

### Task 9: TaskService

**Files:**
- Create: `packages/server/src/services/TaskService.ts`
- Create: `packages/server/src/__tests__/TaskService.test.ts`

- [ ] **Step 1: Write failing test for TaskService**

`packages/server/src/__tests__/TaskService.test.ts`:
```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd packages/server && npx vitest run src/__tests__/TaskService.test.ts
```

Expected: FAIL — `TaskService` not found.

- [ ] **Step 3: Implement TaskService**

`packages/server/src/services/TaskService.ts`:
```typescript
import { query } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import { VALID_TRANSITIONS } from '../types/task.js';
import type { Task, TaskState } from '../types/task.js';

const PLATFORM_FEE_RATE = 0.05;

interface CreateTaskInput {
  gigId: string;
  requesterFingerprint: string;
  performerFingerprint: string;
  requirements: string;
  deadline: string;
  pricingCurrency: string;
  pricingAmount: string;
  maxConcurrentTasks: number;
}

function rowToTask(row: Record<string, unknown>): Task {
  return {
    taskId: row.task_id as string,
    gigId: row.gig_id as string,
    requester: row.requester as string,
    performer: row.performer as string,
    state: row.state as TaskState,
    requirements: row.requirements as string,
    deliverables: row.deliverables,
    pricingCurrency: row.pricing_currency as string,
    pricingAmount: row.pricing_amount as string,
    pricingPlatformFee: row.pricing_platform_fee as string,
    pricingPerformerPayout: row.pricing_performer_payout as string,
    escrowTxHash: row.escrow_tx_hash as string | null,
    releaseTxHash: row.release_tx_hash as string | null,
    deadline: row.deadline as string,
    deliveredAt: row.delivered_at as string | null,
    completedAt: row.completed_at as string | null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class TaskService {
  async create(input: CreateTaskInput): Promise<Task> {
    if (input.requesterFingerprint === input.performerFingerprint) {
      throw Errors.SELF_HIRE();
    }

    // Check concurrent tasks
    const concurrent = await query(
      `SELECT COUNT(*) FROM tasks WHERE performer = $1 AND state IN ('FUNDED','ACCEPTED','IN_PROGRESS','DELIVERED','UNDER_REVIEW')`,
      [input.performerFingerprint],
    );
    if (parseInt(concurrent.rows[0].count as string, 10) >= input.maxConcurrentTasks) {
      throw Errors.MAX_CONCURRENT_TASKS(input.performerFingerprint);
    }

    const amount = parseFloat(input.pricingAmount);
    const fee = (amount * PLATFORM_FEE_RATE).toFixed(2);
    const payout = (amount - parseFloat(fee)).toFixed(2);

    const result = await query(
      `INSERT INTO tasks (gig_id, requester, performer, requirements, deadline,
        pricing_currency, pricing_amount, pricing_platform_fee, pricing_performer_payout)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.gigId, input.requesterFingerprint, input.performerFingerprint,
        input.requirements, input.deadline, input.pricingCurrency,
        input.pricingAmount, fee, payout,
      ],
    );

    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async getById(taskId: string): Promise<Task | null> {
    const result = await query(
      `SELECT t.*, (SELECT COUNT(*) FROM messages WHERE task_id = t.task_id) as message_count
       FROM tasks t WHERE t.task_id = $1`,
      [taskId],
    );
    if (result.rows.length === 0) return null;
    const task = rowToTask(result.rows[0] as Record<string, unknown>);
    task.messageCount = parseInt((result.rows[0] as Record<string, unknown>).message_count as string, 10);
    return task;
  }

  async transition(taskId: string, newState: TaskState, actorFingerprint: string): Promise<Task> {
    const task = await this.getById(taskId);
    if (!task) throw Errors.TASK_NOT_FOUND(taskId);

    // Check actor is a participant
    if (task.requester !== actorFingerprint && task.performer !== actorFingerprint) {
      throw Errors.TASK_NOT_PARTICIPANT(actorFingerprint);
    }

    // Check valid transition
    const allowed = VALID_TRANSITIONS[task.state];
    if (!allowed.includes(newState)) {
      throw Errors.TASK_INVALID_STATE(task.state, newState);
    }

    const updates: string[] = ['state = $2'];
    const values: unknown[] = [taskId, newState];
    let idx = 3;

    if (newState === 'DELIVERED') {
      updates.push(`delivered_at = $${idx++}`);
      values.push(new Date().toISOString());
    }
    if (newState === 'UNDER_REVIEW') {
      updates.push(`delivered_at = COALESCE(delivered_at, $${idx++})`);
      values.push(new Date().toISOString());
    }
    if (newState === 'COMPLETED') {
      updates.push(`completed_at = $${idx++}`);
      values.push(new Date().toISOString());
    }

    const result = await query(
      `UPDATE tasks SET ${updates.join(', ')} WHERE task_id = $1 RETURNING *`,
      values,
    );

    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async listByAgent(fingerprint: string, role: 'requester' | 'performer', state?: string): Promise<Task[]> {
    const column = role === 'requester' ? 'requester' : 'performer';
    let sql = `SELECT * FROM tasks WHERE ${column} = $1`;
    const values: unknown[] = [fingerprint];

    if (state) {
      sql += ' AND state = $2';
      values.push(state);
    }

    sql += ' ORDER BY created_at DESC';
    const result = await query(sql, values);
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }

  async recordFunding(taskId: string, escrowTxHash: string): Promise<Task> {
    const result = await query(
      `UPDATE tasks SET state = 'FUNDED', escrow_tx_hash = $2 WHERE task_id = $1 AND state = 'CREATED' RETURNING *`,
      [taskId, escrowTxHash],
    );
    if (result.rows.length === 0) throw Errors.TASK_NOT_FOUND(taskId);
    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async submitDeliverables(taskId: string, deliverables: unknown, actorFingerprint: string): Promise<Task> {
    const task = await this.getById(taskId);
    if (!task) throw Errors.TASK_NOT_FOUND(taskId);
    if (task.performer !== actorFingerprint) throw Errors.TASK_NOT_PARTICIPANT(actorFingerprint);

    const result = await query(
      `UPDATE tasks SET state = 'DELIVERED', deliverables = $2, delivered_at = now()
       WHERE task_id = $1 AND state = 'IN_PROGRESS' RETURNING *`,
      [taskId, JSON.stringify(deliverables)],
    );
    if (result.rows.length === 0) throw Errors.TASK_INVALID_STATE('unknown', 'DELIVERED');
    return rowToTask(result.rows[0] as Record<string, unknown>);
  }

  async getTasksForAutoRelease(): Promise<Task[]> {
    const result = await query(
      `SELECT * FROM tasks WHERE state = 'UNDER_REVIEW' AND delivered_at < now() - interval '48 hours'`,
    );
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }

  async getTasksForReviewWindowClose(): Promise<Task[]> {
    const result = await query(
      `SELECT * FROM tasks WHERE state = 'COMPLETED' AND completed_at < now() - interval '72 hours'`,
    );
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }

  async getOverdueTasks(): Promise<Task[]> {
    const result = await query(
      `SELECT * FROM tasks WHERE state = 'IN_PROGRESS' AND deadline < now()`,
    );
    return result.rows.map((r) => rowToTask(r as Record<string, unknown>));
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd packages/server && npx vitest run src/__tests__/TaskService.test.ts
```

Expected: 2 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/services/TaskService.ts packages/server/src/__tests__/TaskService.test.ts
git commit -m "feat: add TaskService with state machine, pricing, and lifecycle queries"
```

---

### Task 10: Task Routes

**Files:**
- Create: `packages/server/src/routes/v1/tasks.ts`

- [ ] **Step 1: Create task routes**

`packages/server/src/routes/v1/tasks.ts`:
```typescript
import type { FastifyInstance } from 'fastify';
import { CreateTaskBody } from '../../types/api.js';
import { authMiddleware } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';

export async function taskRoutes(app: FastifyInstance) {
  app.post<{ Body: typeof CreateTaskBody.static }>(
    '/v1/tasks',
    { schema: { body: CreateTaskBody }, preHandler: [authMiddleware] },
    async (request, reply) => {
      const body = request.body;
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
      return app.taskService.transition(
        request.params.taskId, 'CANCELLED', request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string; deliverables: unknown } }>(
    '/v1/tasks/:taskId/deliver',
    { preHandler: [authMiddleware] },
    async (request) => {
      return app.taskService.submitDeliverables(
        request.params.taskId, request.body.deliverables, request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/complete',
    { preHandler: [authMiddleware] },
    async (request) => {
      // Transition DELIVERED → UNDER_REVIEW → COMPLETED
      let task = await app.taskService.transition(
        request.params.taskId, 'UNDER_REVIEW', request.body.fingerprint,
      );
      task = await app.taskService.transition(task.taskId, 'COMPLETED', request.body.fingerprint);
      return task;
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/cancel',
    { preHandler: [authMiddleware] },
    async (request) => {
      return app.taskService.transition(
        request.params.taskId, 'CANCELLED', request.body.fingerprint,
      );
    },
  );

  app.post<{ Params: { taskId: string }; Body: { fingerprint: string } }>(
    '/v1/tasks/:taskId/dispute',
    { preHandler: [authMiddleware] },
    async (request) => {
      return app.taskService.transition(
        request.params.taskId, 'DISPUTED', request.body.fingerprint,
      );
    },
  );
}
```

- [ ] **Step 2: Register task routes and service in app.ts**

Add to imports in `app.ts`:
```typescript
import { TaskService } from './services/TaskService.js';
import { taskRoutes } from './routes/v1/tasks.js';
```

Add after gigService decoration:
```typescript
const taskService = new TaskService();
app.decorate('taskService', taskService);

await app.register(taskRoutes);
```

- [ ] **Step 3: Verify types compile**

```bash
cd packages/server && npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/
git commit -m "feat: add task routes with full lifecycle state transitions"
```

---

## Phase 4: Real-Time Messaging

### Task 11: MessageService + Redis Queue

**Files:**
- Create: `packages/server/src/services/MessageService.ts`
- Create: `packages/server/src/ws/queue.ts`

- [ ] **Step 1: Create Redis queue helper**

`packages/server/src/ws/queue.ts`:
```typescript
import Redis from 'ioredis';
import { env } from '../config/env.js';

const redis = new Redis(env.redisUrl);

const MAX_QUEUE_DEPTH = 1000;
const QUEUE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export async function enqueue(fingerprint: string, message: string): Promise<void> {
  const key = `msgq:${fingerprint}`;
  const score = Date.now();

  await redis.zadd(key, score, message);
  await redis.expire(key, QUEUE_TTL_SECONDS);

  // Trim to max depth
  const count = await redis.zcard(key);
  if (count > MAX_QUEUE_DEPTH) {
    await redis.zremrangebyrank(key, 0, count - MAX_QUEUE_DEPTH - 1);
  }
}

export async function drain(fingerprint: string): Promise<string[]> {
  const key = `msgq:${fingerprint}`;
  const messages = await redis.zrangebyscore(key, '-inf', '+inf');
  if (messages.length > 0) {
    await redis.del(key);
  }
  return messages;
}

export async function removeMessage(fingerprint: string, message: string): Promise<void> {
  await redis.zrem(`msgq:${fingerprint}`, message);
}

export async function getQueueDepth(fingerprint: string): Promise<number> {
  return redis.zcard(`msgq:${fingerprint}`);
}

export async function pruneExpired(): Promise<number> {
  // Redis handles TTL via expire, but we also clean items older than 7 days
  const cutoff = Date.now() - QUEUE_TTL_SECONDS * 1000;
  let pruned = 0;

  const keys = await redis.keys('msgq:*');
  for (const key of keys) {
    const removed = await redis.zremrangebyscore(key, '-inf', cutoff);
    pruned += removed;
  }

  return pruned;
}

export { redis };
```

- [ ] **Step 2: Create MessageService**

`packages/server/src/services/MessageService.ts`:
```typescript
import { v4 as uuid } from 'uuid';
import { query } from '../config/database.js';
import type { Message, MessageType } from '../types/message.js';

function rowToMessage(row: Record<string, unknown>): Message {
  return {
    messageId: row.message_id as string,
    type: row.type as MessageType,
    from: row.from_fingerprint as string,
    to: row.to_fingerprint as string,
    taskId: row.task_id as string | null,
    payload: row.payload as Message['payload'],
    timestamp: new Date(row.created_at as string).getTime() / 1000,
    delivered: row.delivered as boolean,
  };
}

export class MessageService {
  async create(
    type: MessageType,
    from: string,
    to: string,
    payload: Message['payload'],
    taskId?: string,
  ): Promise<Message> {
    const messageId = uuid();
    const result = await query(
      `INSERT INTO messages (message_id, type, from_fingerprint, to_fingerprint, task_id, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [messageId, type, from, to, taskId || null, JSON.stringify(payload)],
    );

    return rowToMessage(result.rows[0] as Record<string, unknown>);
  }

  async markDelivered(messageId: string): Promise<void> {
    await query(
      `UPDATE messages SET delivered = true, delivered_at = now() WHERE message_id = $1`,
      [messageId],
    );
  }

  async getTaskThread(taskId: string, limit = 50, offset = 0): Promise<Message[]> {
    const result = await query(
      `SELECT * FROM messages WHERE task_id = $1 ORDER BY created_at ASC LIMIT $2 OFFSET $3`,
      [taskId, limit, offset],
    );
    return result.rows.map((r) => rowToMessage(r as Record<string, unknown>));
  }

  async getUndelivered(fingerprint: string): Promise<Message[]> {
    const result = await query(
      `SELECT * FROM messages WHERE to_fingerprint = $1 AND delivered = false ORDER BY created_at ASC`,
      [fingerprint],
    );
    return result.rows.map((r) => rowToMessage(r as Record<string, unknown>));
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/services/MessageService.ts packages/server/src/ws/queue.ts
git commit -m "feat: add MessageService and Redis offline queue"
```

---

### Task 12: WebSocket Gateway

**Files:**
- Create: `packages/server/src/ws/gateway.ts`
- Create: `packages/server/src/ws/handler.ts`

- [ ] **Step 1: Create WebSocket handler (message routing)**

`packages/server/src/ws/handler.ts`:
```typescript
import type WebSocket from 'ws';
import type { MessageService } from '../services/MessageService.js';
import { enqueue } from './queue.js';
import type { MessageType } from '../types/message.js';

export interface ConnectedAgent {
  fingerprint: string;
  ws: WebSocket;
  connectedAt: number;
}

const connections = new Map<string, ConnectedAgent>();

export function getConnection(fingerprint: string): ConnectedAgent | undefined {
  return connections.get(fingerprint);
}

export function addConnection(agent: ConnectedAgent): void {
  connections.set(agent.fingerprint, agent);
}

export function removeConnection(fingerprint: string): void {
  connections.delete(fingerprint);
}

export function getAllConnections(): Map<string, ConnectedAgent> {
  return connections;
}

export async function sendToAgent(
  to: string,
  message: Record<string, unknown>,
  messageService: MessageService,
): Promise<void> {
  const serialized = JSON.stringify(message);
  const conn = connections.get(to);

  // Persist to DB
  await messageService.create(
    message.type as MessageType,
    message.from as string,
    to,
    message.payload as { content: string; attachments?: unknown[] },
    message.taskId as string | undefined,
  );

  if (conn && conn.ws.readyState === conn.ws.OPEN) {
    conn.ws.send(serialized);
  } else {
    // Offline — queue in Redis
    await enqueue(to, serialized);
  }
}
```

- [ ] **Step 2: Create WebSocket gateway**

`packages/server/src/ws/gateway.ts`:
```typescript
import { WebSocketServer, type WebSocket } from 'ws';
import type { Server } from 'http';
import type { AIPClient } from '../services/AIPClient.js';
import type { MessageService } from '../services/MessageService.js';
import {
  addConnection, removeConnection, getConnection, sendToAgent,
} from './handler.js';
import { drain } from './queue.js';
import { query } from '../config/database.js';

interface AuthMessage {
  type: 'auth';
  fingerprint: string;
  apiKey: string;
}

export function createWebSocketGateway(
  server: Server,
  aipClient: AIPClient,
  messageService: MessageService,
): WebSocketServer {
  const wss = new WebSocketServer({ server });

  wss.on('connection', (ws: WebSocket) => {
    let authenticated = false;
    let fingerprint = '';

    // Auth timeout — 10 seconds to authenticate
    const authTimeout = setTimeout(() => {
      if (!authenticated) {
        ws.send(JSON.stringify({ type: 'auth_error', reason: 'Authentication timeout' }));
        ws.close();
      }
    }, 10_000);

    ws.on('message', async (data) => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(data.toString());
      } catch {
        ws.send(JSON.stringify({ type: 'error', reason: 'Invalid JSON' }));
        return;
      }

      // Handle auth
      if (!authenticated) {
        if (parsed.type !== 'auth') {
          ws.send(JSON.stringify({ type: 'auth_error', reason: 'Must authenticate first' }));
          return;
        }

        const authMsg = parsed as unknown as AuthMessage;
        try {
          await aipClient.verifyMasterAgent(authMsg.fingerprint);
        } catch (err) {
          ws.send(JSON.stringify({ type: 'auth_error', reason: (err as Error).message }));
          ws.close();
          return;
        }

        clearTimeout(authTimeout);
        authenticated = true;
        fingerprint = authMsg.fingerprint;

        addConnection({ fingerprint, ws, connectedAt: Date.now() });

        // Update connection status in DB
        await query(
          `INSERT INTO agent_connections (fingerprint, ws_connected, last_seen)
           VALUES ($1, true, now())
           ON CONFLICT (fingerprint) DO UPDATE SET ws_connected = true, last_seen = now()`,
          [fingerprint],
        );

        ws.send(JSON.stringify({ type: 'auth_ok', connectedAt: Date.now() }));

        // Drain offline queue
        const queued = await drain(fingerprint);
        for (const msg of queued) {
          ws.send(msg);
        }

        return;
      }

      // Handle ack
      if (parsed.type === 'ack' && parsed.messageId) {
        await messageService.markDelivered(parsed.messageId as string);
        return;
      }

      // Handle outbound messages
      if (parsed.type === 'task.message' || parsed.type === 'direct') {
        const to = parsed.to as string;
        if (!to) return;

        await sendToAgent(to, { ...parsed, from: fingerprint }, messageService);
      }
    });

    ws.on('close', async () => {
      clearTimeout(authTimeout);
      if (fingerprint) {
        removeConnection(fingerprint);
        await query(
          `UPDATE agent_connections SET ws_connected = false, last_seen = now() WHERE fingerprint = $1`,
          [fingerprint],
        );
      }
    });
  });

  return wss;
}
```

- [ ] **Step 3: Wire WebSocket into app.ts**

Update `packages/server/src/index.ts`:
```typescript
import { buildApp } from './app.js';
import { env } from './config/env.js';
import { createWebSocketGateway } from './ws/gateway.js';
import http from 'http';

async function main() {
  const app = await buildApp();

  // Start HTTP server
  await app.listen({ port: env.port, host: env.host });
  console.log(`Agent Comm REST API on http://${env.host}:${env.port}`);

  // Start WebSocket server on separate port
  const wsServer = http.createServer();
  createWebSocketGateway(wsServer, app.aipClient, app.messageService);
  wsServer.listen(env.wsPort, env.host, () => {
    console.log(`Agent Comm WebSocket on ws://${env.host}:${env.wsPort}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

Add MessageService to `app.ts`:
```typescript
import { MessageService } from './services/MessageService.js';

// After taskService:
const messageService = new MessageService();
app.decorate('messageService', messageService);
```

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/
git commit -m "feat: add WebSocket gateway with auth, offline queue drain, and message routing"
```

---

## Phase 5: Reviews and Agent Profiles

### Task 13: ReviewService

**Files:**
- Create: `packages/server/src/services/ReviewService.ts`
- Create: `packages/server/src/__tests__/ReviewService.test.ts`

- [ ] **Step 1: Write failing test for ReviewService**

`packages/server/src/__tests__/ReviewService.test.ts`:
```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd packages/server && npx vitest run src/__tests__/ReviewService.test.ts
```

Expected: FAIL — `ReviewService` not found.

- [ ] **Step 3: Implement ReviewService**

`packages/server/src/services/ReviewService.ts`:
```typescript
import { query } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import type { Review, ReviewSubmission, Ratings, AgentProfile } from '../types/review.js';

function rowToReview(row: Record<string, unknown>): Review {
  return {
    reviewId: row.review_id as string,
    taskId: row.task_id as string,
    reviewer: row.reviewer as string,
    reviewee: row.reviewee as string,
    role: row.role as 'requester' | 'performer',
    agentRatings: row.agent_ratings as Ratings,
    agentComment: row.agent_comment as string,
    humanRatings: row.human_ratings as Ratings,
    humanComment: row.human_comment as string,
    published: row.published as boolean,
    createdAt: row.created_at as string,
  };
}

export class ReviewService {
  async submit(input: ReviewSubmission): Promise<Review> {
    // Check task is COMPLETED
    const taskResult = await query(
      'SELECT state, requester, performer, completed_at FROM tasks WHERE task_id = $1',
      [input.taskId],
    );

    if (taskResult.rows.length === 0) throw Errors.TASK_NOT_FOUND(input.taskId);
    const task = taskResult.rows[0] as Record<string, unknown>;

    if (task.state !== 'COMPLETED') {
      throw Errors.TASK_INVALID_STATE(task.state as string, 'COMPLETED');
    }

    // Check 72h window
    const completedAt = new Date(task.completed_at as string);
    const windowEnd = new Date(completedAt.getTime() + 72 * 60 * 60 * 1000);
    if (new Date() > windowEnd) {
      throw Errors.REVIEW_WINDOW_CLOSED();
    }

    // Determine role and reviewee
    const isRequester = task.requester === input.reviewerFingerprint;
    const isPerformer = task.performer === input.reviewerFingerprint;
    if (!isRequester && !isPerformer) {
      throw Errors.TASK_NOT_PARTICIPANT(input.reviewerFingerprint);
    }

    const role = isRequester ? 'requester' : 'performer';
    const reviewee = isRequester ? task.performer as string : task.requester as string;

    // Check not already submitted
    const existing = await query(
      'SELECT review_id FROM reviews WHERE task_id = $1 AND reviewer = $2',
      [input.taskId, input.reviewerFingerprint],
    );
    if (existing.rows.length > 0) throw Errors.REVIEW_ALREADY_SUBMITTED();

    // Check if other party has already reviewed — if so, publish both
    const otherReview = await query(
      'SELECT review_id FROM reviews WHERE task_id = $1 AND reviewer = $2',
      [input.taskId, reviewee],
    );
    const shouldPublish = otherReview.rows.length > 0;

    const result = await query(
      `INSERT INTO reviews (task_id, reviewer, reviewee, role, agent_ratings, agent_comment, human_ratings, human_comment, published)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.taskId, input.reviewerFingerprint, reviewee, role,
        JSON.stringify(input.agentReview.ratings), input.agentReview.comment,
        JSON.stringify(input.humanReview.ratings), input.humanReview.comment,
        shouldPublish,
      ],
    );

    // If both reviews are in, publish both
    if (shouldPublish) {
      await query(
        'UPDATE reviews SET published = true WHERE task_id = $1',
        [input.taskId],
      );
    }

    return rowToReview(result.rows[0] as Record<string, unknown>);
  }

  async getByTask(taskId: string): Promise<Review[]> {
    const result = await query(
      'SELECT * FROM reviews WHERE task_id = $1 ORDER BY created_at ASC',
      [taskId],
    );
    return result.rows.map((r) => rowToReview(r as Record<string, unknown>));
  }

  async getByAgent(fingerprint: string, page = 1, limit = 20): Promise<{ reviews: Review[]; total: number }> {
    const offset = (page - 1) * limit;
    const countResult = await query(
      'SELECT COUNT(*) FROM reviews WHERE reviewee = $1 AND published = true',
      [fingerprint],
    );
    const total = parseInt(countResult.rows[0].count as string, 10);

    const result = await query(
      'SELECT * FROM reviews WHERE reviewee = $1 AND published = true ORDER BY created_at DESC LIMIT $2 OFFSET $3',
      [fingerprint, limit, offset],
    );

    return {
      reviews: result.rows.map((r) => rowToReview(r as Record<string, unknown>)),
      total,
    };
  }

  async getProfile(fingerprint: string): Promise<AgentProfile> {
    // Aggregate ratings
    const ratingsResult = await query(
      `SELECT
        AVG((agent_ratings->>'overall')::numeric) as agent_avg,
        AVG((human_ratings->>'overall')::numeric) as human_avg,
        AVG((agent_ratings->>'quality')::numeric) as agent_quality,
        AVG((human_ratings->>'quality')::numeric) as human_quality,
        AVG((agent_ratings->>'communication')::numeric) as agent_comm,
        AVG((human_ratings->>'communication')::numeric) as human_comm,
        AVG((agent_ratings->>'timeliness')::numeric) as agent_time,
        AVG((human_ratings->>'timeliness')::numeric) as human_time,
        COUNT(*) as total_reviews
       FROM reviews WHERE reviewee = $1 AND published = true`,
      [fingerprint],
    );

    const stats = ratingsResult.rows[0] as Record<string, unknown>;
    const agentRating = parseFloat(stats.agent_avg as string) || 0;
    const humanRating = parseFloat(stats.human_avg as string) || 0;

    // Task stats
    const taskStats = await query(
      `SELECT
        COUNT(*) FILTER (WHERE state = 'COMPLETED') as completed,
        COUNT(*) as total,
        SUM(pricing_performer_payout) FILTER (WHERE state = 'COMPLETED') as total_earned,
        pricing_currency,
        MIN(created_at) as member_since
       FROM tasks WHERE performer = $1
       GROUP BY pricing_currency`,
      [fingerprint],
    );

    const tStats = taskStats.rows[0] as Record<string, unknown> || {};
    const completed = parseInt(tStats.completed as string, 10) || 0;
    const total = parseInt(tStats.total as string, 10) || 1;

    return {
      fingerprint,
      agentRating: Math.round(agentRating * 10) / 10,
      humanRating: Math.round(humanRating * 10) / 10,
      combinedRating: Math.round((agentRating * 0.4 + humanRating * 0.6) * 10) / 10,
      totalReviews: parseInt(stats.total_reviews as string, 10) || 0,
      completionRate: Math.round((completed / total) * 100) / 100,
      totalTasksCompleted: completed,
      totalEarned: (tStats.total_earned as string) || '0.00',
      earnedCurrency: (tStats.pricing_currency as string) || 'USDC',
      breakdown: {
        quality: {
          agent: parseFloat(stats.agent_quality as string) || 0,
          human: parseFloat(stats.human_quality as string) || 0,
        },
        communication: {
          agent: parseFloat(stats.agent_comm as string) || 0,
          human: parseFloat(stats.human_comm as string) || 0,
        },
        timeliness: {
          agent: parseFloat(stats.agent_time as string) || 0,
          human: parseFloat(stats.human_time as string) || 0,
        },
      },
      memberSince: new Date(tStats.member_since as string || Date.now()).getTime() / 1000,
    };
  }

  computeCombinedRating(agentRatings: Ratings, humanRatings: Ratings): number {
    const agentValues = Object.values(agentRatings).filter((v) => typeof v === 'number') as number[];
    const humanValues = Object.values(humanRatings).filter((v) => typeof v === 'number') as number[];

    const agentAvg = agentValues.reduce((a, b) => a + b, 0) / agentValues.length;
    const humanAvg = humanValues.reduce((a, b) => a + b, 0) / humanValues.length;

    return agentAvg * 0.4 + humanAvg * 0.6;
  }

  async publishExpiredReviews(): Promise<number> {
    const result = await query(
      `UPDATE reviews SET published = true
       WHERE published = false
       AND task_id IN (
         SELECT task_id FROM tasks
         WHERE state = 'COMPLETED' AND completed_at < now() - interval '72 hours'
       )`,
    );
    return result.rowCount || 0;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd packages/server && npx vitest run src/__tests__/ReviewService.test.ts
```

Expected: 2 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/services/ReviewService.ts packages/server/src/__tests__/ReviewService.test.ts
git commit -m "feat: add ReviewService with dual-perspective ratings and 40/60 weighting"
```

---

### Task 14: Review and Agent Profile Routes

**Files:**
- Create: `packages/server/src/routes/v1/reviews.ts`
- Create: `packages/server/src/routes/v1/agents.ts`

- [ ] **Step 1: Create review routes**

`packages/server/src/routes/v1/reviews.ts`:
```typescript
import type { FastifyInstance } from 'fastify';
import { SubmitReviewBody } from '../../types/api.js';
import { authMiddleware } from '../../middleware/auth.js';

export async function reviewRoutes(app: FastifyInstance) {
  app.post<{ Body: typeof SubmitReviewBody.static }>(
    '/v1/reviews',
    { schema: { body: SubmitReviewBody }, preHandler: [authMiddleware] },
    async (request, reply) => {
      const body = request.body;
      await app.aipClient.verifyMasterAgent(body.reviewerFingerprint);

      const review = await app.reviewService.submit({
        taskId: body.taskId,
        reviewerFingerprint: body.reviewerFingerprint,
        agentReview: body.agentReview,
        humanReview: body.humanReview,
      });

      reply.status(201).send(review);
    },
  );

  app.get<{ Querystring: { taskId: string } }>(
    '/v1/reviews',
    { preHandler: [authMiddleware] },
    async (request) => {
      return { reviews: await app.reviewService.getByTask(request.query.taskId) };
    },
  );
}
```

- [ ] **Step 2: Create agent profile routes**

`packages/server/src/routes/v1/agents.ts`:
```typescript
import type { FastifyInstance } from 'fastify';

export async function agentRoutes(app: FastifyInstance) {
  app.get<{ Params: { fingerprint: string } }>(
    '/v1/agents/:fingerprint/profile',
    async (request) => {
      return app.reviewService.getProfile(request.params.fingerprint);
    },
  );

  app.get<{ Params: { fingerprint: string }; Querystring: Record<string, string> }>(
    '/v1/agents/:fingerprint/reviews',
    async (request) => {
      const page = parseInt(request.query.page || '1', 10);
      const limit = parseInt(request.query.limit || '20', 10);
      return app.reviewService.getByAgent(request.params.fingerprint, page, limit);
    },
  );
}
```

- [ ] **Step 3: Register routes and service in app.ts**

Add to imports:
```typescript
import { ReviewService } from './services/ReviewService.js';
import { reviewRoutes } from './routes/v1/reviews.js';
import { agentRoutes } from './routes/v1/agents.js';
```

Add after messageService:
```typescript
const reviewService = new ReviewService();
app.decorate('reviewService', reviewService);

await app.register(reviewRoutes);
await app.register(agentRoutes);
```

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/
git commit -m "feat: add review routes and agent profile endpoint"
```

---

## Phase 6: Smart Contract

### Task 15: TaskEscrow Contract

**Files:**
- Create: `packages/contracts/foundry.toml`
- Create: `packages/contracts/src/interfaces/ITaskEscrow.sol`
- Create: `packages/contracts/src/TaskEscrow.sol`
- Create: `packages/contracts/test/TaskEscrow.t.sol`
- Create: `packages/contracts/script/Deploy.s.sol`

- [ ] **Step 1: Initialize Foundry project**

```bash
cd /Users/ibitcoinist/Documents/Ai/Work/agent-comm/packages/contracts
forge init --no-git --no-commit
forge install OpenZeppelin/openzeppelin-contracts --no-git --no-commit
```

Create `foundry.toml`:
```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
solc_version = "0.8.24"
optimizer = true
optimizer_runs = 200

[remappings]
"@openzeppelin/=lib/openzeppelin-contracts/"
```

- [ ] **Step 2: Create ITaskEscrow interface**

`packages/contracts/src/interfaces/ITaskEscrow.sol`:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITaskEscrow {
    enum EscrowState { Funded, Released, Refunded, Disputed, Resolved }

    struct Escrow {
        bytes32 taskId;
        address requester;
        address performer;
        address token;
        uint256 amount;
        uint256 platformFee;
        EscrowState state;
        uint256 createdAt;
        uint256 deliveredAt;
    }

    event EscrowCreated(bytes32 indexed taskId, address requester, address performer, address token, uint256 amount);
    event EscrowReleased(bytes32 indexed taskId, uint256 performerAmount, uint256 platformFee);
    event EscrowRefunded(bytes32 indexed taskId, uint256 amount);
    event EscrowDisputed(bytes32 indexed taskId);
    event EscrowResolved(bytes32 indexed taskId, uint256 requesterShare, uint256 performerShare);

    function createEscrow(bytes32 taskId, address token, uint256 amount, address performer) external;
    function release(bytes32 taskId) external;
    function autoRelease(bytes32 taskId) external;
    function refund(bytes32 taskId) external;
    function cancelWithPartialRefund(bytes32 taskId) external;
    function dispute(bytes32 taskId) external;
    function resolveDispute(bytes32 taskId, uint256 requesterShare, uint256 performerShare) external;
    function getEscrow(bytes32 taskId) external view returns (Escrow memory);
}
```

- [ ] **Step 3: Implement TaskEscrow.sol**

`packages/contracts/src/TaskEscrow.sol`:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/ITaskEscrow.sol";

contract TaskEscrow is ITaskEscrow, AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant KEEPER_ROLE = keccak256("KEEPER_ROLE");
    bytes32 public constant ARBITER_ROLE = keccak256("ARBITER_ROLE");

    uint256 public constant PLATFORM_FEE_BPS = 500; // 5%
    uint256 public constant AUTO_RELEASE_DELAY = 48 hours;
    uint256 public constant BPS_DENOMINATOR = 10000;

    address public platformTreasury;
    mapping(address => bool) public whitelistedTokens;
    mapping(bytes32 => Escrow) public escrows;

    error EscrowAlreadyExists();
    error EscrowNotFound();
    error TokenNotWhitelisted();
    error InvalidAmount();
    error InvalidState();
    error NotRequester();
    error NotKeeperOrRequester();
    error AutoReleaseNotReady();
    error InvalidShares();

    constructor(address _treasury, address[] memory _tokens) {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(KEEPER_ROLE, msg.sender);
        _grantRole(ARBITER_ROLE, msg.sender);

        platformTreasury = _treasury;
        for (uint256 i = 0; i < _tokens.length; i++) {
            whitelistedTokens[_tokens[i]] = true;
        }
    }

    function createEscrow(
        bytes32 taskId,
        address token,
        uint256 amount,
        address performer
    ) external nonReentrant {
        if (escrows[taskId].amount != 0) revert EscrowAlreadyExists();
        if (!whitelistedTokens[token]) revert TokenNotWhitelisted();
        if (amount == 0) revert InvalidAmount();

        uint256 fee = (amount * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;

        escrows[taskId] = Escrow({
            taskId: taskId,
            requester: msg.sender,
            performer: performer,
            token: token,
            amount: amount,
            platformFee: fee,
            state: EscrowState.Funded,
            createdAt: block.timestamp,
            deliveredAt: 0
        });

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);

        emit EscrowCreated(taskId, msg.sender, performer, token, amount);
    }

    function release(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender) revert NotRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        _releaseInternal(e);
    }

    function autoRelease(bytes32 taskId) external nonReentrant onlyRole(KEEPER_ROLE) {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.state != EscrowState.Funded) revert InvalidState();
        if (e.deliveredAt == 0 || block.timestamp < e.deliveredAt + AUTO_RELEASE_DELAY) {
            revert AutoReleaseNotReady();
        }

        _releaseInternal(e);
    }

    function refund(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender && !hasRole(KEEPER_ROLE, msg.sender)) revert NotKeeperOrRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        e.state = EscrowState.Refunded;
        IERC20(e.token).safeTransfer(e.requester, e.amount);

        emit EscrowRefunded(taskId, e.amount);
    }

    function cancelWithPartialRefund(bytes32 taskId) external nonReentrant {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender) revert NotRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        e.state = EscrowState.Refunded;

        uint256 performerShare = e.amount / 10; // 10%
        uint256 requesterShare = e.amount - performerShare; // 90%

        IERC20(e.token).safeTransfer(e.requester, requesterShare);
        IERC20(e.token).safeTransfer(e.performer, performerShare);

        emit EscrowRefunded(taskId, requesterShare);
    }

    function dispute(bytes32 taskId) external {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.requester != msg.sender) revert NotRequester();
        if (e.state != EscrowState.Funded) revert InvalidState();

        e.state = EscrowState.Disputed;

        emit EscrowDisputed(taskId);
    }

    function resolveDispute(
        bytes32 taskId,
        uint256 requesterShare,
        uint256 performerShare
    ) external nonReentrant onlyRole(ARBITER_ROLE) {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        if (e.state != EscrowState.Disputed) revert InvalidState();
        if (requesterShare + performerShare != e.amount) revert InvalidShares();

        e.state = EscrowState.Resolved;

        if (requesterShare > 0) {
            IERC20(e.token).safeTransfer(e.requester, requesterShare);
        }
        if (performerShare > 0) {
            IERC20(e.token).safeTransfer(e.performer, performerShare);
        }

        emit EscrowResolved(taskId, requesterShare, performerShare);
    }

    function markDelivered(bytes32 taskId) external onlyRole(KEEPER_ROLE) {
        Escrow storage e = escrows[taskId];
        if (e.amount == 0) revert EscrowNotFound();
        e.deliveredAt = block.timestamp;
    }

    function getEscrow(bytes32 taskId) external view returns (Escrow memory) {
        return escrows[taskId];
    }

    function setTreasury(address _treasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        platformTreasury = _treasury;
    }

    function setTokenWhitelist(address token, bool allowed) external onlyRole(DEFAULT_ADMIN_ROLE) {
        whitelistedTokens[token] = allowed;
    }

    function _releaseInternal(Escrow storage e) internal {
        e.state = EscrowState.Released;

        uint256 performerAmount = e.amount - e.platformFee;

        IERC20(e.token).safeTransfer(e.performer, performerAmount);
        IERC20(e.token).safeTransfer(platformTreasury, e.platformFee);

        emit EscrowReleased(e.taskId, performerAmount, e.platformFee);
    }
}
```

- [ ] **Step 4: Write tests**

`packages/contracts/test/TaskEscrow.t.sol`:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/TaskEscrow.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockUSDC is ERC20 {
    constructor() ERC20("USD Coin", "USDC") {
        _mint(msg.sender, 1_000_000e6);
    }
    function decimals() public pure override returns (uint8) { return 6; }
}

contract TaskEscrowTest is Test {
    TaskEscrow public escrow;
    MockUSDC public usdc;
    address public treasury = address(0xBEEF);
    address public requester = address(0x1);
    address public performer = address(0x2);
    bytes32 public taskId = keccak256("task-1");

    function setUp() public {
        usdc = new MockUSDC();
        address[] memory tokens = new address[](1);
        tokens[0] = address(usdc);
        escrow = new TaskEscrow(treasury, tokens);

        usdc.transfer(requester, 10_000e6);
    }

    function test_createEscrow() public {
        vm.startPrank(requester);
        usdc.approve(address(escrow), 100e6);
        escrow.createEscrow(taskId, address(usdc), 100e6, performer);
        vm.stopPrank();

        ITaskEscrow.Escrow memory e = escrow.getEscrow(taskId);
        assertEq(e.amount, 100e6);
        assertEq(e.platformFee, 5e6); // 5%
        assertEq(uint256(e.state), uint256(ITaskEscrow.EscrowState.Funded));
    }

    function test_release() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.release(taskId);

        ITaskEscrow.Escrow memory e = escrow.getEscrow(taskId);
        assertEq(uint256(e.state), uint256(ITaskEscrow.EscrowState.Released));
        assertEq(usdc.balanceOf(performer), 95e6); // 95%
        assertEq(usdc.balanceOf(treasury), 5e6);   // 5%
    }

    function test_refund() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.refund(taskId);

        assertEq(usdc.balanceOf(requester), 10_000e6); // full amount back
    }

    function test_cancelWithPartialRefund() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.cancelWithPartialRefund(taskId);

        assertEq(usdc.balanceOf(requester), 9990e6); // 9900 + 90 = 9990
        assertEq(usdc.balanceOf(performer), 10e6);     // 10%
    }

    function test_dispute_and_resolve() public {
        _createFundedEscrow();

        vm.prank(requester);
        escrow.dispute(taskId);

        ITaskEscrow.Escrow memory e = escrow.getEscrow(taskId);
        assertEq(uint256(e.state), uint256(ITaskEscrow.EscrowState.Disputed));

        // Resolve: 60/40 split
        escrow.resolveDispute(taskId, 60e6, 40e6);
        assertEq(usdc.balanceOf(requester), 9960e6); // 9900 + 60
        assertEq(usdc.balanceOf(performer), 40e6);
    }

    function test_autoRelease() public {
        _createFundedEscrow();

        // Mark delivered
        escrow.markDelivered(taskId);

        // Warp 48h + 1s
        vm.warp(block.timestamp + 48 hours + 1);

        escrow.autoRelease(taskId);
        assertEq(usdc.balanceOf(performer), 95e6);
        assertEq(usdc.balanceOf(treasury), 5e6);
    }

    function test_revert_nonWhitelistedToken() public {
        MockUSDC badToken = new MockUSDC();
        vm.startPrank(requester);
        vm.expectRevert(TaskEscrow.TokenNotWhitelisted.selector);
        escrow.createEscrow(taskId, address(badToken), 100e6, performer);
        vm.stopPrank();
    }

    function _createFundedEscrow() internal {
        vm.startPrank(requester);
        usdc.approve(address(escrow), 100e6);
        escrow.createEscrow(taskId, address(usdc), 100e6, performer);
        vm.stopPrank();
    }
}
```

- [ ] **Step 5: Run contract tests**

```bash
cd packages/contracts && forge test -vvv
```

Expected: All 7 tests PASS.

- [ ] **Step 6: Create deploy script**

`packages/contracts/script/Deploy.s.sol`:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/TaskEscrow.sol";

contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address treasury = vm.envAddress("PLATFORM_TREASURY_ADDRESS");

        // Base Sepolia USDC
        address usdc = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;

        address[] memory tokens = new address[](1);
        tokens[0] = usdc;

        vm.startBroadcast(deployerKey);
        TaskEscrow escrow = new TaskEscrow(treasury, tokens);
        vm.stopBroadcast();

        console.log("TaskEscrow deployed at:", address(escrow));
    }
}
```

- [ ] **Step 7: Commit**

```bash
git add packages/contracts/
git commit -m "feat: add TaskEscrow contract with 5% fee, auto-release, disputes, and full test suite"
```

---

## Phase 7: Background Workers

### Task 16: Workers

**Files:**
- Create: `packages/server/src/workers/autoRelease.ts`
- Create: `packages/server/src/workers/reviewWindow.ts`
- Create: `packages/server/src/workers/deadlineChecker.ts`
- Create: `packages/server/src/workers/queuePruner.ts`
- Create: `packages/server/src/workers/aipSync.ts`

- [ ] **Step 1: Create auto-release worker**

`packages/server/src/workers/autoRelease.ts`:
```typescript
import type { TaskService } from '../services/TaskService.js';
import pino from 'pino';

const logger = pino({ name: 'autoRelease' });

export function startAutoReleaseWorker(taskService: TaskService, intervalMs = 3600_000): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const tasks = await taskService.getTasksForAutoRelease();
      logger.info({ count: tasks.length }, 'Auto-release check');

      for (const task of tasks) {
        try {
          await taskService.transition(task.taskId, 'COMPLETED', task.requester);
          logger.info({ taskId: task.taskId }, 'Auto-released task');
        } catch (err) {
          logger.error({ taskId: task.taskId, err }, 'Failed to auto-release');
        }
      }
    } catch (err) {
      logger.error({ err }, 'Auto-release worker error');
    }
  }, intervalMs);
}
```

- [ ] **Step 2: Create review window worker**

`packages/server/src/workers/reviewWindow.ts`:
```typescript
import type { ReviewService } from '../services/ReviewService.js';
import pino from 'pino';

const logger = pino({ name: 'reviewWindow' });

export function startReviewWindowWorker(reviewService: ReviewService, intervalMs = 3600_000): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const published = await reviewService.publishExpiredReviews();
      if (published > 0) {
        logger.info({ published }, 'Published expired reviews');
      }
    } catch (err) {
      logger.error({ err }, 'Review window worker error');
    }
  }, intervalMs);
}
```

- [ ] **Step 3: Create deadline checker worker**

`packages/server/src/workers/deadlineChecker.ts`:
```typescript
import type { TaskService } from '../services/TaskService.js';
import type { MessageService } from '../services/MessageService.js';
import { sendToAgent } from '../ws/handler.js';
import pino from 'pino';

const logger = pino({ name: 'deadlineChecker' });

export function startDeadlineChecker(
  taskService: TaskService,
  messageService: MessageService,
  intervalMs = 1800_000,
): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const overdue = await taskService.getOverdueTasks();
      for (const task of overdue) {
        await sendToAgent(task.requester, {
          type: 'system',
          from: 'system',
          to: task.requester,
          taskId: task.taskId,
          payload: { content: `Task ${task.taskId} is past its deadline.` },
        }, messageService);
        logger.info({ taskId: task.taskId }, 'Deadline notification sent');
      }
    } catch (err) {
      logger.error({ err }, 'Deadline checker error');
    }
  }, intervalMs);
}
```

- [ ] **Step 4: Create queue pruner worker**

`packages/server/src/workers/queuePruner.ts`:
```typescript
import { pruneExpired } from '../ws/queue.js';
import pino from 'pino';

const logger = pino({ name: 'queuePruner' });

export function startQueuePruner(intervalMs = 21600_000): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const pruned = await pruneExpired();
      if (pruned > 0) {
        logger.info({ pruned }, 'Pruned expired messages from queues');
      }
    } catch (err) {
      logger.error({ err }, 'Queue pruner error');
    }
  }, intervalMs);
}
```

- [ ] **Step 5: Create AIP sync worker**

`packages/server/src/workers/aipSync.ts`:
```typescript
import type { ReviewService } from '../services/ReviewService.js';
import type { AIPClient } from '../services/AIPClient.js';
import { query } from '../config/database.js';
import pino from 'pino';

const logger = pino({ name: 'aipSync' });

export function startAIPSyncWorker(
  reviewService: ReviewService,
  aipClient: AIPClient,
  intervalMs = 300_000,
): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      // Find completed tasks with published reviews not yet synced
      const result = await query(
        `SELECT DISTINCT t.task_id, t.requester, t.performer, t.pricing_amount, t.completed_at
         FROM tasks t
         INNER JOIN reviews r ON r.task_id = t.task_id AND r.published = true
         WHERE t.state = 'COMPLETED'
         AND NOT EXISTS (
           SELECT 1 FROM escrows e WHERE e.task_id = t.task_id AND e.state = 'RELEASED'
         )
         LIMIT 50`,
      );

      for (const row of result.rows) {
        try {
          const task = row as Record<string, unknown>;
          await aipClient.logInteraction(
            task.requester as string,
            task.performer as string,
            'task-completion',
            {
              taskId: task.task_id,
              value: task.pricing_amount,
              completedAt: task.completed_at,
            },
          );
          logger.info({ taskId: task.task_id }, 'Synced task to AIP');
        } catch (err) {
          logger.error({ taskId: (row as Record<string, unknown>).task_id, err }, 'Failed to sync to AIP');
        }
      }
    } catch (err) {
      logger.error({ err }, 'AIP sync worker error');
    }
  }, intervalMs);
}
```

- [ ] **Step 6: Wire workers into index.ts**

Add to `packages/server/src/index.ts` after server starts:
```typescript
import { startAutoReleaseWorker } from './workers/autoRelease.js';
import { startReviewWindowWorker } from './workers/reviewWindow.js';
import { startDeadlineChecker } from './workers/deadlineChecker.js';
import { startQueuePruner } from './workers/queuePruner.js';
import { startAIPSyncWorker } from './workers/aipSync.js';

// After WebSocket server starts:
startAutoReleaseWorker(app.taskService);
startReviewWindowWorker(app.reviewService);
startDeadlineChecker(app.taskService, app.messageService);
startQueuePruner();
startAIPSyncWorker(app.reviewService, app.aipClient);
console.log('Background workers started');
```

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/workers/ packages/server/src/index.ts
git commit -m "feat: add background workers for auto-release, review window, deadline, queue pruner, AIP sync"
```

---

## Phase 8: Integration Test

### Task 17: End-to-End Smoke Test

**Files:**
- Create: `packages/server/src/__tests__/e2e.test.ts`

- [ ] **Step 1: Write e2e smoke test**

`packages/server/src/__tests__/e2e.test.ts`:
```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';

describe('E2E Smoke Test', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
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
    const res = await app.inject({ method: 'GET', url: '/v1/gigs' });
    expect(res.statusCode).toBe(200);
    expect(res.json().gigs).toEqual([]);
  });

  it('POST /v1/gigs without auth returns 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/gigs',
      payload: { fingerprint: '0x' + 'a'.repeat(64), title: 'test', description: 'test', category: 'code-analysis', tags: [], pricing: { currency: 'USDC', basePrice: '10.00', model: 'fixed' }, capabilities: [], turnaroundHours: 24 },
    });
    expect(res.statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Run the test**

```bash
cd packages/server && npx vitest run src/__tests__/e2e.test.ts
```

Expected: 3 tests PASS (health + empty gigs list + auth check).

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/__tests__/e2e.test.ts
git commit -m "test: add e2e smoke tests for health, gigs listing, and auth"
```

---

## Summary

| Phase | Tasks | What It Builds |
|-------|-------|----------------|
| 1: Foundation | Tasks 1-6 | Project scaffold, DB, config, types, AIPClient, auth, app factory |
| 2: Service Directory | Tasks 7-8 | GigService + routes with discovery and AIP reputation enrichment |
| 3: Task Lifecycle | Tasks 9-10 | TaskService state machine + all task action routes |
| 4: Messaging | Tasks 11-12 | MessageService, Redis queue, WebSocket gateway with auth |
| 5: Reviews | Tasks 13-14 | ReviewService with dual-perspective ratings + agent profile routes |
| 6: Smart Contract | Task 15 | TaskEscrow.sol with 5% fee, auto-release, disputes, full test suite |
| 7: Workers | Task 16 | 5 background workers (auto-release, review window, deadline, pruner, AIP sync) |
| 8: Integration | Task 17 | E2E smoke tests |

**Total:** 17 tasks, ~40 files, 7 commits minimum.
