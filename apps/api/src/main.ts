import { HealthController } from './modules/health/health.controller.ts';

/**
 * ArewaLink 2.0 API Server Entry Point Foundation
 */
export async function bootstrapApi() {
  const healthController = new HealthController();
  console.log('[ArewaLink API] NestJS / Node application foundation bootstrapped.');
  return {
    health: healthController.getHealth(),
  };
}
