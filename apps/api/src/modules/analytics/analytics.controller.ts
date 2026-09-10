import { AuthGuard } from '../auth/auth.guard.ts';
import { AnalyticsEventIngestion, AnalyticsEventQuery } from '../../../../../packages/shared-types/src/analytics.ts';
import { AnalyticsService } from './analytics.service.ts';

export class AnalyticsController {
  constructor(private service: AnalyticsService = new AnalyticsService()) {}
  async ingest(header: string, event: AnalyticsEventIngestion): Promise<any> { const auth = AuthGuard.authenticate(header); if (!auth.authenticated || !auth.user) return auth.error; return this.service.ingest(auth.user.userId, event); }
  async queryEvents(header: string, query: AnalyticsEventQuery): Promise<any> { const auth = AuthGuard.authenticate(header); if (!auth.authenticated || !auth.user) return auth.error; return this.service.queryEvents(auth.user.userId, query); }
  async summarize(header: string, query: Pick<AnalyticsEventQuery, 'from' | 'to'>): Promise<any> { const auth = AuthGuard.authenticate(header); if (!auth.authenticated || !auth.user) return auth.error; return this.service.summarize(auth.user.userId, query); }
}
