import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { AppError } from '../../common/http-error';

const sha256 = (v: string) => createHash('sha256').update(String(v), 'utf8').digest();

/**
 * Service-to-service auth for /api/automation/v1 (n8n etc.) using AUTOMATION_SERVICE_TOKEN.
 * Never accepts user JWTs; constant-time comparison of SHA-256 digests.
 */
@Injectable()
export class AutomationTokenGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const expected = String(process.env.AUTOMATION_SERVICE_TOKEN || '').trim();
    if (!expected) throw new AppError(503, 'Automation service token is not configured on the server.', 'AUTOMATION_NOT_CONFIGURED');
    const header = String(req.headers.authorization || '');
    if (!header.startsWith('Bearer ')) throw new AppError(401, 'Missing or invalid Authorization Bearer token.', 'UNAUTHORIZED');
    const provided = header.slice(7).trim();
    if (!provided) throw new AppError(401, 'Missing automation bearer token.', 'UNAUTHORIZED');
    if (!timingSafeEqual(sha256(provided), sha256(expected))) throw new AppError(401, 'Invalid automation service token.', 'UNAUTHORIZED');
    req.automationAuth = { service: 'automation' };
    return true;
  }
}
