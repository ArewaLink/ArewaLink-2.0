import { AuthStore } from '../auth/auth.store.ts';
import { AnalyticsController } from './analytics.controller.ts';
import { PostgresAnalyticsRepository } from './analytics.repository.ts';
import { AnalyticsService } from './analytics.service.ts';

export class AnalyticsModule {
  private static service?: AnalyticsService;
  private static controller?: AnalyticsController;
  static getService(): AnalyticsService { if (!this.service) this.service = new AnalyticsService(AuthStore.getInstance(), new PostgresAnalyticsRepository()); return this.service; }
  static getController(): AnalyticsController { if (!this.controller) this.controller = new AnalyticsController(this.getService()); return this.controller; }
}
