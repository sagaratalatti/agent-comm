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
