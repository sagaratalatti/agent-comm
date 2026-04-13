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
