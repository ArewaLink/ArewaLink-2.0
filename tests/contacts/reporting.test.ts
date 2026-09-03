import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { ReportCategory, ReportStatus } from '../../packages/shared-types/src/index.ts';

export async function testReportingFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const service = new ContactsService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const badUserId = 'a6666666-6666-4666-8666-666666666666'; // Ibrahim Musa

    // 1. Prevent Self-Reporting
    const selfReport = service.submitReport(
      aminaId,
      aminaId,
      ReportCategory.SPAM,
      'Reporting myself'
    );
    if (selfReport.success) {
      throw new Error('Self-reporting was unexpectedly permitted');
    }

    // 2. Submit Valid Report
    const reportRes = service.submitReport(
      aminaId,
      badUserId,
      ReportCategory.HARASSMENT,
      'User sent repetitive aggressive messages and violated community standards'
    );

    if (!reportRes.success || !reportRes.report) {
      throw new Error(`Failed to submit user report: ${reportRes.error}`);
    }

    if (reportRes.report.status !== ReportStatus.PENDING) {
      throw new Error(`Expected initial report status PENDING, got ${reportRes.report.status}`);
    }

    if (reportRes.report.category !== ReportCategory.HARASSMENT) {
      throw new Error('Report category mismatch');
    }

    // 3. Report for non-existent target should fail
    const ghostReport = service.submitReport(
      aminaId,
      'ghost-user-uuid-9999-9999',
      ReportCategory.SPAM
    );
    if (ghostReport.success) {
      throw new Error('Reporting a non-existent user succeeded');
    }

    // 4. Verify report stored in moderation repository
    const allReports = store.getReports();
    if (!allReports.some((r) => r.id === reportRes.report!.id)) {
      throw new Error('Report was not persisted to moderation store');
    }

    return {
      name: 'User Reporting & Safety Moderation Store Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'User Reporting & Safety Moderation Store Verification',
      passed: false,
      error: err.message,
    };
  }
}
