import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { json } from 'express';
import { AppModule } from './app.module';
import { globalValidationPipe } from './common/validation';

/** Builds the Nest app with the same HTTP behaviour as the old Express server (headers, CORS, proxy, body limit). */
export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, logger: ['error', 'warn', 'log'] });
  app.disable('x-powered-by');
  // same query-string parsing as the old Express 4 server (nested keys); public endpoints reject non-string values with 400
  app.set('query parser', 'extended');

  // Behind a reverse proxy (Render/Railway/Nginx) trust proxy headers so req.ip is the real client.
  const tp = process.env.TRUST_PROXY;
  const trustProxy = tp !== undefined && tp !== '' ? (/^\d+$/.test(tp) ? Number(tp) : tp) : process.env.NODE_ENV === 'production' ? 1 : false;
  if (trustProxy !== false) app.set('trust proxy', trustProxy);

  app.use(helmet());

  // CORS: CORS_ORIGIN = comma-separated list of allowed frontend origins.
  // Development without CORS_ORIGIN allows any origin; production without it allows none (same-origin only).
  const allowed = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowedHeaders = ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'];
  if (allowed.length) app.enableCors({ origin: allowed, allowedHeaders });
  else if (process.env.NODE_ENV !== 'production') app.enableCors({ allowedHeaders });

  // larger than before (1mb) because a product can now carry one uploaded picture per colour
  app.use(json({ limit: process.env.JSON_BODY_LIMIT || '8mb' }));
  app.useGlobalPipes(globalValidationPipe());
  app.enableShutdownHooks();
  return app;
}
