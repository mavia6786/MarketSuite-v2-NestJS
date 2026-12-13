import type { Request } from 'express';

/** What JwtAuthGuard attaches to every authenticated request. */
export interface AuthRequest extends Request {
  user?: any;          // User document (shopId populated)
  shop?: any;          // populated Shop document or null
  role?: string;
  permissions?: string[];
  automationAuth?: { service: string };
}
