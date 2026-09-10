export type AdvertisingCampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'completed' | 'cancelled';
export type AdvertisingCreativeStatus = 'draft' | 'active' | 'paused' | 'archived';
export type AdvertisingObjective = 'awareness' | 'engagement' | 'traffic' | 'app_install' | 'conversion';
export type AdvertisingCreativeType = 'text' | 'image' | 'video' | 'link';
export type AdvertisingPlacement = 'feed' | 'stories' | 'search' | 'business_pages' | 'marketplace';
export type AdvertisingCampaignEventType = 'created' | 'scheduled' | 'activated' | 'paused' | 'completed' | 'cancelled';

export interface AdvertisingTargeting {
  country?: string[];
  region?: string[];
  state?: string[];
  city?: string[];
  language?: string[];
  ageRange?: { min: number; max: number };
  interests?: string[];
  gender?: string[];
  devicePlatform?: string[];
}

export interface AdvertisingFrequencyCap {
  maxImpressions: number;
  windowSeconds: number;
}

export interface AdvertisingCampaign {
  id: string;
  ownerUserId: string;
  name: string;
  objective: AdvertisingObjective;
  status: AdvertisingCampaignStatus;
  budgetMinor: bigint;
  currency: string;
  dailyBudgetMinor?: bigint;
  startsAt: string;
  endsAt?: string;
  timezone: string;
  targeting: AdvertisingTargeting;
  placements: AdvertisingPlacement[];
  frequencyCap?: AdvertisingFrequencyCap;
  createdAt: string;
  updatedAt: string;
}

export interface AdvertisingCreative {
  id: string;
  campaignId: string;
  creativeType: AdvertisingCreativeType;
  status: AdvertisingCreativeStatus;
  isSponsored: boolean;
  headline: string;
  body?: string;
  destinationUrl?: string;
  mediaUrl?: string;
  callToAction?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AdvertisingCampaignEvent {
  id: string;
  campaignId: string;
  eventType: AdvertisingCampaignEventType;
  fromStatus?: AdvertisingCampaignStatus;
  toStatus: AdvertisingCampaignStatus;
  idempotencyKey: string;
  actorUserId?: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface CreateAdvertisingCampaignRequest {
  ownerUserId: string;
  name: string;
  objective: AdvertisingObjective;
  budgetMinor: bigint | number | string;
  currency?: string;
  dailyBudgetMinor?: bigint | number | string;
  startsAt: string;
  endsAt?: string;
  timezone?: string;
  targeting?: AdvertisingTargeting;
  placements: AdvertisingPlacement[];
  frequencyCap?: AdvertisingFrequencyCap;
}

export interface CreateAdvertisingCreativeRequest {
  ownerUserId: string;
  campaignId: string;
  creativeType: AdvertisingCreativeType;
  isSponsored?: boolean;
  headline: string;
  body?: string;
  destinationUrl?: string;
  mediaUrl?: string;
  callToAction?: string;
  metadata?: Record<string, unknown>;
}

export interface AdvertisingEligibilityResult {
  eligible: boolean;
  reasonCodes: string[];
  campaign?: AdvertisingCampaign;
  creative?: AdvertisingCreative;
}
