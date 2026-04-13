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
