import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import {
  AdvertisingCampaign,
  AdvertisingCampaignEvent,
  AdvertisingCampaignEventType,
  AdvertisingCampaignStatus,
  AdvertisingCreative,
  AdvertisingCreativeStatus,
  CreateAdvertisingCampaignRequest,
  CreateAdvertisingCreativeRequest,
} from '../../../../../packages/shared-types/src/advertising.ts';

export interface AdvertisingRepository {
  createCampaign(request: CreateAdvertisingCampaignRequest): Promise<AdvertisingCampaign>;
  getCampaign(ownerUserId: string, campaignId: string): Promise<AdvertisingCampaign | undefined>;
  createCreative(request: CreateAdvertisingCreativeRequest): Promise<AdvertisingCreative>;
  getCreative(ownerUserId: string, creativeId: string): Promise<AdvertisingCreative | undefined>;
  listCreatives(ownerUserId: string, campaignId: string): Promise<AdvertisingCreative[]>;
  transitionCampaign(ownerUserId: string, campaignId: string, status: AdvertisingCampaignStatus, eventType: AdvertisingCampaignEventType, idempotencyKey: string, metadata?: Record<string, unknown>): Promise<{ campaign: AdvertisingCampaign; event: AdvertisingCampaignEvent }>;
  transitionCreative(ownerUserId: string, creativeId: string, status: AdvertisingCreativeStatus): Promise<AdvertisingCreative>;
  getEligibleCampaign(ownerUserId: string, campaignId: string, placement: string, now: Date): Promise<{ campaign: AdvertisingCampaign; creative: AdvertisingCreative } | undefined>;
}

function toBigInt(value: bigint | number | string, field: string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return BigInt(value.trim());
  throw new Error(`${field}_INVALID`);
}

function fromDbBigInt(value: string | number | bigint): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(value);
  if (/^\d+$/.test(value)) return BigInt(value);
  throw new Error('INVALID_AMOUNT');
}

function parseCurrency(value?: string): string {
  const currency = (value ?? 'NGN').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('INVALID_CURRENCY');
  return currency;
}

function parseCampaign(row: any): AdvertisingCampaign {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    name: row.name,
    objective: row.objective,
    status: row.status,
    budgetMinor: fromDbBigInt(row.budget_minor),
    currency: row.currency,
    dailyBudgetMinor: row.daily_budget_minor == null ? undefined : fromDbBigInt(row.daily_budget_minor),
    startsAt: row.starts_at,
    endsAt: row.ends_at ?? undefined,
    timezone: row.timezone,
    targeting: row.targeting ?? {},
    placements: row.placements ?? [],
    frequencyCap: row.frequency_cap ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseCreative(row: any): AdvertisingCreative {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    creativeType: row.creative_type,
    status: row.status,
    isSponsored: row.is_sponsored,
    headline: row.headline,
    body: row.body ?? undefined,
    destinationUrl: row.destination_url ?? undefined,
    mediaUrl: row.media_url ?? undefined,
    callToAction: row.call_to_action ?? undefined,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseEvent(row: any): AdvertisingCampaignEvent {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    eventType: row.event_type,
    fromStatus: row.from_status ?? undefined,
    toStatus: row.to_status,
    idempotencyKey: row.idempotency_key,
    actorUserId: row.actor_user_id ?? undefined,
    metadata: row.metadata ?? {},
    occurredAt: row.occurred_at,
  };
}

export class PostgresAdvertisingRepository implements AdvertisingRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async createCampaign(request: CreateAdvertisingCampaignRequest): Promise<AdvertisingCampaign> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const campaignResult = await client.query(
        `INSERT INTO advertising_campaigns (owner_user_id, name, objective, budget_minor, currency, daily_budget_minor, starts_at, ends_at, timezone, targeting, placements, frequency_cap)
         VALUES ($1::uuid, $2::text, $3::advertising_objective, $4::bigint, $5::text, $6::bigint, $7::timestamptz, $8::timestamptz, $9::text, $10::jsonb, $11::jsonb, $12::jsonb) RETURNING *`,
        [request.ownerUserId, request.name, request.objective, toBigInt(request.budgetMinor, 'budgetMinor').toString(), parseCurrency(request.currency), request.dailyBudgetMinor == null ? null : toBigInt(request.dailyBudgetMinor, 'dailyBudgetMinor').toString(), request.startsAt, request.endsAt ?? null, request.timezone ?? 'UTC', JSON.stringify(request.targeting ?? {}), JSON.stringify(request.placements), request.frequencyCap ? JSON.stringify(request.frequencyCap) : null],
      );
      await client.query(
        `INSERT INTO advertising_campaign_events (campaign_id, event_type, to_status, idempotency_key, actor_user_id, metadata)
         VALUES ($1::uuid, 'created', 'draft', $2::text, $3::uuid, '{}'::jsonb)`,
        [campaignResult.rows[0].id, `create-${campaignResult.rows[0].id}`, request.ownerUserId],
      );
      await client.query('COMMIT');
      return parseCampaign(campaignResult.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getCampaign(ownerUserId: string, campaignId: string): Promise<AdvertisingCampaign | undefined> {
    const result = await this.pool.query('SELECT * FROM advertising_campaigns WHERE id = $1::uuid AND owner_user_id = $2::uuid', [campaignId, ownerUserId]);
    return result.rows[0] ? parseCampaign(result.rows[0]) : undefined;
  }

  async createCreative(request: CreateAdvertisingCreativeRequest): Promise<AdvertisingCreative> {
    const result = await this.pool.query(
      `INSERT INTO advertising_creatives (campaign_id, creative_type, is_sponsored, headline, body, destination_url, media_url, call_to_action, metadata)
       SELECT $1::uuid, $2::advertising_creative_type, $3::boolean, $4::text, $5::text, $6::text, $7::text, $8::text, $9::jsonb
       WHERE EXISTS (SELECT 1 FROM advertising_campaigns WHERE id = $1::uuid AND owner_user_id = $10::uuid)
       RETURNING *`,
      [request.campaignId, request.creativeType, request.isSponsored ?? true, request.headline, request.body ?? null, request.destinationUrl ?? null, request.mediaUrl ?? null, request.callToAction ?? null, JSON.stringify(request.metadata ?? {}), request.ownerUserId],
    );
    if (!result.rows[0]) throw new Error('CAMPAIGN_NOT_FOUND');
    return parseCreative(result.rows[0]);
  }

  async getCreative(ownerUserId: string, creativeId: string): Promise<AdvertisingCreative | undefined> {
    const result = await this.pool.query(
      `SELECT c.* FROM advertising_creatives c JOIN advertising_campaigns a ON a.id = c.campaign_id WHERE c.id = $1::uuid AND a.owner_user_id = $2::uuid`,
      [creativeId, ownerUserId],
    );
    return result.rows[0] ? parseCreative(result.rows[0]) : undefined;
  }

  async listCreatives(ownerUserId: string, campaignId: string): Promise<AdvertisingCreative[]> {
    const result = await this.pool.query(
      `SELECT c.* FROM advertising_creatives c JOIN advertising_campaigns a ON a.id = c.campaign_id WHERE c.campaign_id = $1::uuid AND a.owner_user_id = $2::uuid ORDER BY c.created_at ASC, c.id ASC`,
      [campaignId, ownerUserId],
    );
    return result.rows.map(parseCreative);
  }

  async transitionCampaign(ownerUserId: string, campaignId: string, status: AdvertisingCampaignStatus, eventType: AdvertisingCampaignEventType, idempotencyKey: string, metadata: Record<string, unknown> = {}): Promise<{ campaign: AdvertisingCampaign; event: AdvertisingCampaignEvent }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query('SELECT * FROM advertising_campaign_events WHERE campaign_id = $1::uuid AND idempotency_key = $2::text FOR UPDATE', [campaignId, idempotencyKey]);
      if (existing.rows[0]) {
        const campaign = await client.query('SELECT * FROM advertising_campaigns WHERE id = $1::uuid AND owner_user_id = $2::uuid', [campaignId, ownerUserId]);
        await client.query('COMMIT');
        if (!campaign.rows[0]) throw new Error('CAMPAIGN_NOT_FOUND');
        return { campaign: parseCampaign(campaign.rows[0]), event: parseEvent(existing.rows[0]) };
      }
      const current = await client.query('SELECT * FROM advertising_campaigns WHERE id = $1::uuid AND owner_user_id = $2::uuid FOR UPDATE', [campaignId, ownerUserId]);
      if (!current.rows[0]) throw new Error('CAMPAIGN_NOT_FOUND');
      const updated = await client.query('UPDATE advertising_campaigns SET status = $1::advertising_campaign_status, updated_at = CURRENT_TIMESTAMP WHERE id = $2::uuid AND owner_user_id = $3::uuid RETURNING *', [status, campaignId, ownerUserId]);
      const event = await client.query(
        `INSERT INTO advertising_campaign_events (campaign_id, event_type, from_status, to_status, idempotency_key, actor_user_id, metadata)
         VALUES ($1::uuid, $2::advertising_campaign_event_type, $3::advertising_campaign_status, $4::advertising_campaign_status, $5::text, $6::uuid, $7::jsonb) RETURNING *`,
        [campaignId, eventType, current.rows[0].status, status, idempotencyKey, ownerUserId, JSON.stringify(metadata)],
      );
      await client.query('COMMIT');
      return { campaign: parseCampaign(updated.rows[0]), event: parseEvent(event.rows[0]) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async transitionCreative(ownerUserId: string, creativeId: string, status: AdvertisingCreativeStatus): Promise<AdvertisingCreative> {
    const result = await this.pool.query(
      `UPDATE advertising_creatives c SET status = $1::advertising_creative_status, updated_at = CURRENT_TIMESTAMP
       FROM advertising_campaigns a WHERE c.id = $2::uuid AND c.campaign_id = a.id AND a.owner_user_id = $3::uuid RETURNING c.*`,
      [status, creativeId, ownerUserId],
    );
    if (!result.rows[0]) throw new Error('CREATIVE_NOT_FOUND');
    return parseCreative(result.rows[0]);
  }

  async getEligibleCampaign(ownerUserId: string, campaignId: string, placement: string, now: Date): Promise<{ campaign: AdvertisingCampaign; creative: AdvertisingCreative } | undefined> {
    const result = await this.pool.query(
      `SELECT a.*, c.id AS creative_id, c.campaign_id AS creative_campaign_id, c.creative_type, c.status AS creative_status, c.is_sponsored, c.headline, c.body, c.destination_url, c.media_url, c.call_to_action, c.metadata AS creative_metadata, c.created_at AS creative_created_at, c.updated_at AS creative_updated_at
       FROM advertising_campaigns a JOIN advertising_creatives c ON c.campaign_id = a.id AND c.status = 'active' AND c.is_sponsored = true
       WHERE a.id = $1::uuid AND a.owner_user_id = $2::uuid AND a.status IN ('scheduled', 'active') AND a.starts_at <= $3::timestamptz AND (a.ends_at IS NULL OR a.ends_at > $3::timestamptz) AND a.placements @> jsonb_build_array($4::text)
       ORDER BY c.created_at ASC, c.id ASC LIMIT 1`,
      [campaignId, ownerUserId, now, placement],
    );
    if (!result.rows[0]) return undefined;
    const row = result.rows[0];
    return { campaign: parseCampaign(row), creative: parseCreative({ ...row, id: row.creative_id, campaign_id: row.creative_campaign_id, status: row.creative_status, metadata: row.creative_metadata, created_at: row.creative_created_at, updated_at: row.creative_updated_at }) };
  }
}
