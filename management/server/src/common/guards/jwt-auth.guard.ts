import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { normalizeRole, permissionsFor } from '../../config/permissions';
import { AppError } from '../http-error';
import { TokenService } from '../token.service';
import { AuthRequest } from '../types';

/**
 * Authentication: requires a valid, non-revoked Bearer token.
 * Loads the user (with shop) onto req.user / req.shop / req.role / req.permissions.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService, @InjectModel(M.User) private readonly users: Model<any>) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new AppError(401, 'Not authenticated.', 'NO_TOKEN');

    let decoded: { userId: string; tv?: number };
    try {
      decoded = this.tokens.verify(token);
    } catch {
      throw new AppError(401, 'Invalid or expired token.', 'BAD_TOKEN');
    }
    let user: any;
    try {
      user = await this.users.findById(decoded.userId).populate('shopId');
    } catch {
      throw new AppError(401, 'Invalid or expired token.', 'BAD_TOKEN');
    }
    if (!user || !user.isActive) throw new AppError(401, 'Not authenticated.', 'NO_USER');
    if ((decoded.tv || 0) !== (user.tokenVersion || 0)) throw new AppError(401, 'Session ended. Please log in again.', 'TOKEN_REVOKED');
    if (user.shopId && user.shopId.isActive === false) throw new AppError(403, 'This shop is disabled.', 'SHOP_DISABLED');

    // Forced password change: only the auth endpoints are reachable until it is done.
    if (user.mustChangePassword && !String(req.originalUrl).startsWith('/api/auth/')) {
      throw new AppError(403, 'You must change your password before continuing.', 'PASSWORD_CHANGE_REQUIRED');
    }

    req.user = user;
    req.shop = user.shopId || null;
    req.role = normalizeRole(user.role);
    req.permissions = permissionsFor(user.role);
    return true;
  }
}
