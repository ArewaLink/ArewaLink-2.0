import { AuthStore } from '../auth/auth.store.ts';
import {
  AdvertisingCampaign,
  AdvertisingCampaignEvent,
  AdvertisingCampaignEventType,
  AdvertisingCampaignStatus,
  AdvertisingCreative,
  AdvertisingCreativeStatus,
  AdvertisingEligibilityResult,
  AdvertisingPlacement,
  AdvertisingTargeting,
  CreateAdvertisingCampaignRequest,
  CreateAdvertisingCreativeRequest,
} from '../../../../../packages/shared-types/src/advertising.ts';
import { AdvertisingRepository, PostgresAdvertisingRepository } from './advertising.repository.ts';

const campaignTransitions: Record<AdvertisingCampaignStatus, AdvertisingCampaignStatus[]> = {
  draft: ['draft', 'scheduled', 'cancelled'],
  scheduled: ['scheduled', 'active', 'paused', 'cancelled'],
  active: ['active', 'paused', 'completed', 'cancelled'],
  paused: ['paused', 'active', 'cancelled', 'completed'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

const creativeTransitions: Record<AdvertisingCreativeStatus, AdvertisingCreativeStatus[]> = {
  draft: ['draft', 'active', 'archived'],
  active: ['active', 'paused', 'archived'],
  paused: ['paused', 'active', 'archived'],
  archived: ['archived'],
};

const placementSet = new Set<AdvertisingPlacement>(['feed', 'stories', 'search', 'business_pages', 'marketplace']);
const targetingKeys = new Set(['country', 'region', 'state', 'city', 'language', 'ageRange', 'interests', 'gender', 'devicePlatform']);

export class AdvertisingService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private repository: AdvertisingRepository = new PostgresAdvertisingRepository(),
  ) {}

  async createCampaign(request: CreateAdvertisingCampaignRequest): Promise<AdvertisingCampaign> {
    this.assertAccountAccess(request.ownerUserId);
    validateCampaign(request);
    return this.repository.createCampaign(request);
  }

  async getCampaign(ownerUserId: string, campaignId: string): Promise<AdvertisingCampaign> {
    this.assertAccountAccess(ownerUserId);
    const campaign = await this.repository.getCampaign(ownerUserId, campaignId);
    if (!campaign) throw new Error('CAMPAIGN_NOT_FOUND');
    return campaign;
  }

  async createCreative(request: CreateAdvertisingCreativeRequest): Promise<AdvertisingCreative> {
    this.assertAccountAccess(request.ownerUserId);
    if (!request.headline.trim() || request.headline.trim().length > 160) throw new Error('INVALID_CREATIVE_HEADLINE');
    if (request.destinationUrl && !/^https?:\/\//i.test(request.destinationUrl)) throw new Error('INVALID_DESTINATION_URL');
    if (request.creativeType === 'link' && !request.destinationUrl) throw new Error('LINK_CREATIVE_REQUIRES_DESTINATION');
    return this.repository.createCreative(request);
  }

  async listCreatives(ownerUserId: string, campaignId: string): Promise<AdvertisingCreative[]> {
    this.assertAccountAccess(ownerUserId);
    return this.repository.listCreatives(ownerUserId, campaignId);
  }

  async transitionCampaign(ownerUserId: string, campaignId: string, status: AdvertisingCampaignStatus, idempotencyKey: string, metadata?: Record<string, unknown>): Promise<{ campaign: AdvertisingCampaign; event: AdvertisingCampaignEvent }> {
    this.assertAccountAccess(ownerUserId);
    if (!idempotencyKey.trim()) throw new Error('INVALID_IDEMPOTENCY_KEY');
    const current = await this.getCampaign(ownerUserId, campaignId);
    if (!campaignTransitions[current.status].includes(status)) throw new Error('INVALID_ADVERTISING_CAMPAIGN_TRANSITION');
    return this.repository.transitionCampaign(ownerUserId, campaignId, status, eventForStatus(status), idempotencyKey, metadata);
  }

  async transitionCreative(ownerUserId: string, creativeId: string, status: AdvertisingCreativeStatus): Promise<AdvertisingCreative> {
    this.assertAccountAccess(ownerUserId);
    const current = await this.repository.getCreative(ownerUserId, creativeId);
    if (!current) throw new Error('CREATIVE_NOT_FOUND');
    if (!creativeTransitions[current.status].includes(status)) throw new Error('INVALID_ADVERTISING_CREATIVE_TRANSITION');
    return this.repository.transitionCreative(ownerUserId, creativeId, status);
  }

  async evaluateEligibility(ownerUserId: string, campaignId: string, placement: AdvertisingPlacement, now = new Date()): Promise<AdvertisingEligibilityResult> {
    this.assertAccountAccess(ownerUserId);
    if (!placementSet.has(placement)) return { eligible: false, reasonCodes: ['INVALID_PLACEMENT'] };
    const campaign = await this.getCampaign(ownerUserId, campaignId);
    const reasons: string[] = [];
    if (!['scheduled', 'active'].includes(campaign.status)) reasons.push('CAMPAIGN_STATUS_NOT_ELIGIBLE');
    const start = new Date(campaign.startsAt);
    const end = campaign.endsAt ? new Date(campaign.endsAt) : undefined;
    if (now < start) reasons.push('CAMPAIGN_NOT_STARTED');
    if (end && now >= end) reasons.push('CAMPAIGN_SCHEDULE_ENDED');
    if (!campaign.placements.includes(placement)) reasons.push('PLACEMENT_NOT_ALLOWED');
    const creatives = await this.repository.listCreatives(ownerUserId, campaignId);
    const creative = creatives.find((item) => item.status === 'active' && item.isSponsored);
    if (!creative) reasons.push('NO_ACTIVE_SPONSORED_CREATIVE');
    return { eligible: reasons.length === 0, reasonCodes: reasons, campaign, creative };
  }

  private assertAccountAccess(userId: string): void {
    if (!this.store.findAccountById(userId)) throw new Error('ADVERTISING_ACCESS_DENIED');
  }
}

function eventForStatus(status: AdvertisingCampaignStatus): AdvertisingCampaignEventType {
  if (status === 'scheduled') return 'scheduled';
  if (status === 'active') return 'activated';
  if (status === 'paused') return 'paused';
  if (status === 'completed') return 'completed';
  if (status === 'cancelled') return 'cancelled';
  return 'created';
}

function validateCampaign(request: CreateAdvertisingCampaignRequest): void {
  if (!request.name.trim() || request.name.trim().length > 160) throw new Error('INVALID_CAMPAIGN_NAME');
  const budget = toPositiveBigInt(request.budgetMinor, 'budgetMinor');
  if (request.dailyBudgetMinor != null && toPositiveBigInt(request.dailyBudgetMinor, 'dailyBudgetMinor') > budget) throw new Error('DAILY_BUDGET_EXCEEDS_BUDGET');
  const startsAt = new Date(request.startsAt);
  const endsAt = request.endsAt ? new Date(request.endsAt) : undefined;
  if (Number.isNaN(startsAt.valueOf()) || (endsAt && (Number.isNaN(endsAt.valueOf()) || endsAt <= startsAt))) throw new Error('INVALID_CAMPAIGN_SCHEDULE');
  try { new Intl.DateTimeFormat('en-US', { timeZone: request.timezone ?? 'UTC' }); } catch { throw new Error('INVALID_TIMEZONE'); }
  if (!request.placements.length || request.placements.some((placement) => !placementSet.has(placement))) throw new Error('INVALID_PLACEMENT');
  validateTargeting(request.targeting ?? {});
  if (request.frequencyCap && (!Number.isInteger(request.frequencyCap.maxImpressions) || request.frequencyCap.maxImpressions <= 0 || !Number.isInteger(request.frequencyCap.windowSeconds) || request.frequencyCap.windowSeconds <= 0)) throw new Error('INVALID_FREQUENCY_CAP');
  void budget;
}

function validateTargeting(targeting: AdvertisingTargeting): void {
  for (const key of Object.keys(targeting)) if (!targetingKeys.has(key)) throw new Error('INVALID_TARGETING_FIELD');
  if (targeting.ageRange && (!Number.isInteger(targeting.ageRange.min) || !Number.isInteger(targeting.ageRange.max) || targeting.ageRange.min < 0 || targeting.ageRange.max < targeting.ageRange.min)) throw new Error('INVALID_TARGETING_AGE_RANGE');
  for (const [key, value] of Object.entries(targeting)) if (key !== 'ageRange' && (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim()))) throw new Error('INVALID_TARGETING_VALUE');
}

function toPositiveBigInt(value: bigint | number | string, field: string): bigint {
  const parsed = typeof value === 'bigint' ? value : typeof value === 'number' && Number.isSafeInteger(value) ? BigInt(value) : typeof value === 'string' && /^\d+$/.test(value.trim()) ? BigInt(value.trim()) : -1n;
  if (parsed <= 0n) throw new Error(`${field}_INVALID`);
  return parsed;
}
