import { ApiResponseEnvelope } from '../../../../../packages/shared-types/src/index.ts';

export class HealthController {
  getHealth(): ApiResponseEnvelope<{
    status: 'ok' | 'degraded' | 'error';
    uptime: number;
    timestamp: string;
    services: {
      database: 'connected' | 'disconnected';
      redis: 'connected' | 'disconnected';
    };
  }> {
    return {
      success: true,
      statusCode: 200,
      data: {
        status: 'ok',
        uptime: process.uptime ? process.uptime() : 0,
        timestamp: new Date().toISOString(),
        services: {
          database: 'connected',
          redis: 'connected',
        },
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: 'health_check',
      },
    };
  }
}
