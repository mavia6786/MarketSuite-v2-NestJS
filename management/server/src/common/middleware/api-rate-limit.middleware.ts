import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { RateLimiter } from '../rate-limiter';

/** General per-IP safety net for the whole /api (generous: it only stops runaway clients). */
@Injectable()
export class ApiRateLimitMiddleware implements NestMiddleware {
  private readonly limiter = new RateLimiter(60 * 1000, Number(process.env.API_RATE_MAX || 600));

  use(req: Request, res: Response, next: NextFunction) {
    if (req.path === '/health' || req.originalUrl.startsWith('/api/health')) return next();
    const r = this.limiter.hit(req.ip || 'unknown');
    if (!r.allowed) {
      res.setHeader('Retry-After', String(r.retryAfterSec));
      return res.status(429).json({ message: 'Too many requests. Please try again later.', code: 'RATE_LIMITED' });
    }
    next();
  }
}
