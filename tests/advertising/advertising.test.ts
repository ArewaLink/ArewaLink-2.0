import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { AdvertisingService } from '../../apps/api/src/modules/advertising/advertising.service.ts';
import { PostgresAdvertisingRepository } from '../../apps/api/src/modules/advertising/advertising.repository.ts';

export async function testAdvertisingFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const pool = getDatabasePool();
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const store = { findAccountById: (id: string) => id === ownerId || id === otherId ? { id } : undefined } as any;
  const repository = new PostgresAdvertisingRepository(pool);
  const service = new AdvertisingService(store, repository);
  let campaignId = '';
  let creativeId = '';

  try {
    for (const [id, suffix] of [[ownerId, 'owner'], [otherId, 'other']] as const) {
      await pool.query(
        `INSERT INTO accounts (id, phone_number, email, handle, password_hash, password_salt, status, role, is_verified, created_at, updated_at)
         VALUES ($1::uuid, $2::text, $3::text, $4::text, 'hash', 'salt', 'active', 'user', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [id, `+234${id.replace(/-/g, '').slice(0, 9)}`, `advertising.${suffix}.${id.slice(0, 8)}@arewalink.ng`, `advertising_${suffix}_${id.slice(0, 8)}`],
      );
    }

    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 3_600_000).toISOString();
    const campaign = await service.createCampaign({
      ownerUserId: ownerId,
      name: 'Foundation campaign',
      objective: 'awareness',
      budgetMinor: '100000',
      dailyBudgetMinor: 5000,
      currency: 'NGN',
      startsAt,
      endsAt,
      timezone: 'Africa/Lagos',
      targeting: { country: ['NG'], language: ['en'] },
      placements: ['feed', 'search'],
      frequencyCap: { maxImpressions: 5, windowSeconds: 86400 },
    });
    campaignId = campaign.id;
    if (campaign.budgetMinor !== 100000n || campaign.dailyBudgetMinor !== 5000n || campaign.status !== 'draft') throw new Error('Campaign creation or integer budget failed');
    if (!campaign.frequencyCap || campaign.frequencyCap.maxImpressions !== 5) throw new Error('Frequency-cap configuration failed');

    try {
      await service.getCampaign(otherId, campaign.id);
      throw new Error('Cross-user campaign access should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'CAMPAIGN_NOT_FOUND') throw error;
    }

    const creative = await service.createCreative({ ownerUserId: ownerId, campaignId: campaign.id, creativeType: 'text', headline: 'Sponsored foundation creative', body: 'Sponsored content', isSponsored: true, callToAction: 'Learn more' });
    creativeId = creative.id;
    if (!creative.isSponsored || creative.status !== 'draft') throw new Error('Sponsored creative metadata failed');

    try {
      await service.createCampaign({ ownerUserId: ownerId, name: 'Invalid targeting', objective: 'traffic', budgetMinor: 10, startsAt, placements: ['feed'], targeting: { unsupported: ['x'] } as any });
      throw new Error('Invalid targeting should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_TARGETING_FIELD') throw error;
    }
    try {
      await service.createCampaign({ ownerUserId: ownerId, name: 'Invalid placement', objective: 'traffic', budgetMinor: 10, startsAt, placements: ['unknown'] as any });
      throw new Error('Invalid placement should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_PLACEMENT') throw error;
    }
    try {
      await service.createCampaign({ ownerUserId: ownerId, name: 'Invalid budget', objective: 'traffic', budgetMinor: 0, startsAt, placements: ['feed'] });
      throw new Error('Invalid budget should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'budgetMinor_INVALID') throw error;
    }

    const scheduled = await service.transitionCampaign(ownerId, campaign.id, 'scheduled', 'schedule-1');
    if (scheduled.campaign.status !== 'scheduled' || scheduled.event.toStatus !== 'scheduled') throw new Error('Campaign scheduling failed');
    const repeated = await service.transitionCampaign(ownerId, campaign.id, 'scheduled', 'schedule-1');
    if (repeated.event.id !== scheduled.event.id) throw new Error('Campaign lifecycle idempotency failed');
    const active = await service.transitionCampaign(ownerId, campaign.id, 'active', 'activate-1');
    if (active.campaign.status !== 'active') throw new Error('Campaign activation failed');

    const ineligibleBeforeCreative = await service.evaluateEligibility(ownerId, campaign.id, 'feed', new Date());
    if (ineligibleBeforeCreative.eligible) throw new Error('Draft creative should be ineligible');
    const activeCreative = await service.transitionCreative(ownerId, creative.id, 'active');
    if (activeCreative.status !== 'active') throw new Error('Creative activation failed');
    const eligible = await service.evaluateEligibility(ownerId, campaign.id, 'feed', new Date());
    if (!eligible.eligible || eligible.reasonCodes.length !== 0 || eligible.creative?.id !== creative.id) throw new Error('Eligibility result failed');
    const wrongPlacement = await service.evaluateEligibility(ownerId, campaign.id, 'stories', new Date());
    if (wrongPlacement.eligible || !wrongPlacement.reasonCodes.includes('PLACEMENT_NOT_ALLOWED')) throw new Error('Placement eligibility failed');

    try {
      await service.transitionCampaign(ownerId, campaign.id, 'draft', 'illegal-1');
      throw new Error('Invalid campaign transition should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION') throw error;
    }
    const paused = await service.transitionCampaign(ownerId, campaign.id, 'paused', 'pause-1');
    if (paused.campaign.status !== 'paused') throw new Error('Campaign pause failed');
    const pausedEligibility = await service.evaluateEligibility(ownerId, campaign.id, 'feed', new Date());
    if (pausedEligibility.eligible || !pausedEligibility.reasonCodes.includes('CAMPAIGN_STATUS_NOT_ELIGIBLE')) throw new Error('Paused campaign should be ineligible');
    const resumed = await service.transitionCampaign(ownerId, campaign.id, 'active', 'resume-1');
    if (resumed.campaign.status !== 'active') throw new Error('Campaign resume failed');
    const completed = await service.transitionCampaign(ownerId, campaign.id, 'completed', 'complete-1');
    if (completed.campaign.status !== 'completed') throw new Error('Campaign completion failed');
    try {
      await service.transitionCampaign(ownerId, campaign.id, 'active', 'illegal-terminal');
      throw new Error('Completed campaign should be terminal');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION') throw error;
    }
    try {
      await service.transitionCreative(ownerId, creative.id, 'archived');
      const archived = await service.transitionCreative(ownerId, creative.id, 'active');
      if (archived.status === 'active') throw new Error('Archived creative should be terminal');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_ADVERTISING_CREATIVE_TRANSITION') throw error;
    }

    const persisted = await pool.query('SELECT c.status, cr.is_sponsored, COUNT(e.id)::int AS event_count FROM advertising_campaigns c JOIN advertising_creatives cr ON cr.campaign_id = c.id LEFT JOIN advertising_campaign_events e ON e.campaign_id = c.id WHERE c.id = $1::uuid GROUP BY c.status, cr.is_sponsored', [campaign.id]);
    if (!persisted.rows[0] || persisted.rows[0].event_count < 6 || !persisted.rows[0].is_sponsored) throw new Error('Advertising persistence or audit events failed');

    return { name: 'Step 43 Advertising Engine & Sponsored Content', passed: true };
  } catch (error) {
    return { name: 'Step 43 Advertising Engine & Sponsored Content', passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try {
      if (campaignId) await pool.query('DELETE FROM advertising_campaign_events WHERE campaign_id = $1::uuid', [campaignId]);
      if (campaignId) await pool.query('DELETE FROM advertising_creatives WHERE campaign_id = $1::uuid', [campaignId]);
      if (campaignId) await pool.query('DELETE FROM advertising_campaigns WHERE id = $1::uuid', [campaignId]);
      await pool.query('DELETE FROM accounts WHERE id IN ($1::uuid, $2::uuid)', [ownerId, otherId]);
    } finally {
      await closeDatabasePool();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testAdvertisingFoundation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error ?? 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
