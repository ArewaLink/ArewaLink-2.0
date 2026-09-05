import { RealtimeService } from './realtime.service.ts';

/**
 * Realtime WebSocket Module for ArewaLink 2.0 (Step 06)
 */
export class RealtimeModule {
  public static readonly moduleName = 'RealtimeModule';

  private static serviceInstance: RealtimeService;

  public static getService(): RealtimeService {
    if (!this.serviceInstance) {
      this.serviceInstance = new RealtimeService();
    }
    return this.serviceInstance;
  }
}
