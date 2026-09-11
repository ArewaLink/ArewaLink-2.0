import 'reflect-metadata';
import { config as loadEnvironment } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ApiHttpModule } from './http/api.module.ts';

loadEnvironment();

const DEFAULT_API_PORT = 4000;
const API_HOST = process.env.API_HOST || '0.0.0.0';
const API_PORT = Number(process.env.API_PORT || DEFAULT_API_PORT);
const API_PREFIX = (process.env.API_PREFIX || '/api/v1').replace(/\/+$/, '');

export async function bootstrapApi() {
  const app = await NestFactory.create(ApiHttpModule);

  app.setGlobalPrefix(API_PREFIX.replace(/^\/+/, ''));
  app.enableCors({
    origin: [
      'http://localhost:3000',
      'http://localhost:3002',
      'http://localhost:3003',
      'http://localhost:5173',
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    })
  );

  await app.listen(API_PORT, API_HOST);
  console.log(`[ArewaLink API] listening on http://${API_HOST}:${API_PORT}${API_PREFIX}`);

  return app;
}

bootstrapApi().catch((error) => {
  console.error('[ArewaLink API] failed to start', error);
  process.exit(1);
});
