import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMIT_KEY } from '../decorators/auth.decorators';
import { limiterFor } from '../rate-limiter';
import { AppError } from '../http-error';

/** Applies every @RateLimit(...) name found on the controller class and the handler (per client IP). */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const names = this.reflector.getAllAndMerge<string[]>(RATE_LIMIT_KEY, [ctx.getClass(), ctx.getHandler()]) || [];
    if (!names.length) return true;
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    for (const name of names) {
      const { limiter, message } = limiterFor(name);
      const r = limiter.hit(`${name}:${req.ip || 'unknown'}`);
      res.setHeader('RateLimit-Limit', String(limiter.max));
      res.setHeader('RateLimit-Remaining', String(r.remaining));
      if (!r.allowed) {
        res.setHeader('Retry-After', String(r.retryAfterSec));
        throw new AppError(429, message, name === 'automation' ? 'RATE_LIMITED' : 'RATE_LIMITED');
      }
    }
    return true;
  }
}
