import 'reflect-metadata';
import { config as loadEnvironment } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { json } from 'express';
import { ApiHttpModule } from './http/api.module.ts';
import { API_PREFIX, ApiExceptionFilter } from './http/api-contracts.ts';
import { observabilityMiddleware, observabilityLogger } from './observability.ts';
import { RealtimeGateway } from './modules/realtime/realtime.gateway.ts';

loadEnvironment();

const DEFAULT_API_PORT = 4000;
const API_HOST = process.env.API_HOST || '0.0.0.0';
const API_PORT = Number(process.env.API_PORT || DEFAULT_API_PORT);
const configuredApiPrefix = (process.env.API_PREFIX || API_PREFIX).replace(/\/+$/, '');

export async function bootstrapApi() {
  const app = await NestFactory.create(ApiHttpModule, { bodyParser: false });
  const realtimeGateway = new RealtimeGateway();

  app.setGlobalPrefix(configuredApiPrefix.replace(/^\/+/, ''));
  app.enableCors({
    origin: [
      'http://localhost:3000',
      'http://localhost:3002',
      'http://localhost:3003',
      'http://localhost:5173',
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id', 'traceparent'],
    exposedHeaders: ['x-request-id', 'traceparent'],
  });

  app.use(json({ limit: '1mb' }));
  app.use((_request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(observabilityMiddleware);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    })
  );
  app.useGlobalFilters(new ApiExceptionFilter());

  await app.listen(API_PORT, API_HOST);
  realtimeGateway.attach(app.getHttpServer());
  observabilityLogger.log({ severity: 'INFO', operation: 'api.bootstrap', outcome: 'success' });

  return app;
}

bootstrapApi().catch((error) => {
  observabilityLogger.log({ severity: 'ERROR', operation: 'api.bootstrap', outcome: 'failure', errorCategory: 'internal', errorCode: error instanceof Error ? error.name : 'BOOTSTRAP_FAILED' });
  process.exit(1);
});
