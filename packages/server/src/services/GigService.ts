import { query } from '../config/database.js';
import { isValidCategory } from '../utils/categories.js';
import { ApiError } from '../utils/errors.js';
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
      throw new ApiError('INVALID_CATEGORY', `Invalid category: ${input.category}`, 400);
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
