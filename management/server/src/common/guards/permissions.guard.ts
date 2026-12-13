import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../http-error';
import { ANY_PERMISSIONS_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { AuditService } from '../../modules/audit/audit.service';

/** RBAC guard: checks @RequirePermissions (all) and @RequireAnyPermission (at least one). Must run after JwtAuthGuard. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const all = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]);
    const any = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!all && !any) return true;
    if (!req.permissions) throw new AppError(401, 'Not authenticated.', 'NO_TOKEN');

    if (all && all.some((p) => !req.permissions.includes(p))) {
      this.audit.log({ req, action: 'auth.forbidden', status: 403, meta: { required: all.join(',') } });
      throw new AppError(403, 'You do not have permission to do this.', 'FORBIDDEN', { required: all });
    }
    if (any && !any.some((p) => req.permissions.includes(p))) {
      this.audit.log({ req, action: 'auth.forbidden', status: 403, meta: { required: any.join('|') } });
      throw new AppError(403, 'You do not have permission to do this.', 'FORBIDDEN', { required: any });
    }
    return true;
  }
}
