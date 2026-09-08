import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { ModerationService } from '../../apps/api/src/modules/moderation/moderation.service.ts';
import { InMemoryModerationRepository } from '../../apps/api/src/modules/moderation/moderation.repository.ts';
import { UserRole } from '../../packages/shared-types/src/index.ts';

export async function testContentModerationFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const repository = new InMemoryModerationRepository();
    const service = new ModerationService(store, repository);
    const reporter = 'a1111111-1111-4111-8111-111111111111';
    const target = 'a2222222-2222-4222-8222-222222222222';
    const report = await service.submitReport(reporter, 'account', target, 'spam', 'Repeated unsolicited contact');
    if (!report.success || !report.data) throw new Error('Report creation failed');
    if ((await service.submitReport(reporter, 'account', target, 'spam')).success) throw new Error('Duplicate active report accepted');
    if ((await service.submitReport(reporter, 'account', target, 'invalid' as any)).success) throw new Error('Invalid category accepted');
    if ((await service.transitionCase(report.data.caseId, reporter, UserRole.USER, 'under_review')).success) throw new Error('Unprivileged case transition accepted');
    const reviewing = await service.transitionCase(report.data.caseId, reporter, UserRole.MODERATOR, 'under_review');
    if (!reviewing.success) throw new Error('Valid case transition failed');
    const decision = await service.decide(report.data.caseId, reporter, UserRole.MODERATOR, 'hide_content', 'Confirmed spam');
    if (!decision.success) throw new Error('Moderation decision failed');
    if (!(await service.setVisibility(report.data.caseId, reporter, UserRole.MODERATOR, 'account', target, 'hide_content')).success) throw new Error('Visibility action failed');
    if (await service.isVisible('account', target)) throw new Error('Hidden target remained visible');
    if (!(await service.addEvidence(report.data.caseId, reporter, UserRole.MODERATOR, 'account', target)).success) throw new Error('Evidence reference failed');
    const appeal = await service.appeal(report.data.caseId, target, 'This action should be reviewed');
    if (!appeal.success || !appeal.data) throw new Error('Appeal submission failed');
    if ((await service.appeal(report.data.caseId, target, 'Duplicate appeal')).success) throw new Error('Duplicate active appeal accepted');
    if (!(await service.resolveAppeal(appeal.data.id, UserRole.MODERATOR, 'rejected', 'Decision upheld')).success) throw new Error('Appeal resolution failed');
    if ((await service.safetySignal('account', target)) !== 10) throw new Error('Safety signal was not deterministic');
    return { name: 'Step 34 Content Moderation Foundation', passed: true };
  } catch (err: any) {
    return { name: 'Step 34 Content Moderation Foundation', passed: false, error: err.message };
  }
}