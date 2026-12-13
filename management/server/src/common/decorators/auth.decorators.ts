import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'requiredPermissions';
export const ANY_PERMISSIONS_KEY = 'anyPermissions';
export const SHOP_TYPE_KEY = 'shopType';
export const RATE_LIMIT_KEY = 'rateLimit';
export const AUDIT_KEY = 'audit';

/** RBAC: the caller must hold ALL listed permissions (checked by PermissionsGuard). */
export const RequirePermissions = (...perms: string[]) => SetMetadata(PERMISSIONS_KEY, perms);
/** RBAC: the caller must hold AT LEAST ONE of the listed permissions. */
export const RequireAnyPermission = (...perms: string[]) => SetMetadata(ANY_PERMISSIONS_KEY, perms);
/** Shop-type isolation: a Shoes shop must never use the Clothes API (and vice versa). */
export const ShopType = (type: 'Shoes' | 'Clothes') => SetMetadata(SHOP_TYPE_KEY, type);
/** Per-IP rate limit (see common/rate-limiter.ts for the named limits). Class + method limits both apply. */
export const RateLimit = (...names: string[]) => SetMetadata(RATE_LIMIT_KEY, names);

export interface AuditOptions {
  action: string;
  entity?: string;
  /** body keys that may be copied into the audit log (never passwords) */
  pick?: string[];
}
/** Writes one AuditLog row after the response is sent (status recorded, so failed attempts are visible too). */
export const Audit = (action: string, opts: Omit<AuditOptions, 'action'> = {}) => SetMetadata(AUDIT_KEY, { action, ...opts });

/** @CurrentShop() shop — the populated Shop of the signed-in user. */
export const CurrentShop = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().shop);
/** @CurrentUser() user — the signed-in User document. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user);
