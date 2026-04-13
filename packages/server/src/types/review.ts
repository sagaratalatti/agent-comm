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
