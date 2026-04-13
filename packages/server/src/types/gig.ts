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
