import { HealthController } from './health.controller.ts';

export class HealthModule {
  public static readonly controller = new HealthController();
}
