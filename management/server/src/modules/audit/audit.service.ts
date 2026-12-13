import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';

const SENSITIVE = /pass|token|secret|hash/i;
function cleanMeta(meta: any) {
  if (!meta || typeof meta !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE.test(k)) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return Object.keys(out).length ? out : null;
}

export interface AuditEntry {
  req?: any;
  user?: any;
  shopId?: any;
  action: string;
  entityType?: string;
  entityId?: any;
  status?: number | null;
  meta?: any;
}

/** Append-only audit trail. Fire-and-forget: an audit failure never breaks the business operation. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(@InjectModel(M.AuditLog) private readonly auditLog: Model<any>) {}

  async log({ req, user, shopId, action, entityType = '', entityId = '', status = null, meta = null }: AuditEntry): Promise<void> {
    try {
      const u = user || (req && req.user) || null;
      await this.auditLog.create({
        shopId: shopId || (req && req.shop && req.shop._id) || (u && u.shopId && (u.shopId._id || u.shopId)) || null,
        userId: u ? u._id : null,
        userEmail: u ? u.email : (meta && meta.email) || '',
        role: u ? u.role : '',
        action,
        entityType,
        entityId: entityId ? String(entityId) : '',
        method: req ? req.method : '',
        path: req ? String(req.originalUrl || '').split('?')[0].slice(0, 200) : '',
        status,
        ip: req ? req.ip : '',
        meta: cleanMeta(meta),
      });
    } catch (err: any) {
      this.logger.error(`AUDIT WRITE FAILED: ${err.message}`);
    }
  }

  /** GET /api/audit-logs?action=&userId=&from=&to=&page=1&limit=50 (newest first) */
  async list(shopId: any, query: any) {
    const q: any = { shopId };
    if (typeof query.action === 'string' && query.action) q.action = query.action.slice(0, 80);
    if (typeof query.userId === 'string' && /^[0-9a-f]{24}$/i.test(query.userId)) q.userId = query.userId;
    const range: any = {};
    if (query.from && !isNaN(new Date(query.from) as any)) range.$gte = new Date(query.from);
    if (query.to && !isNaN(new Date(query.to) as any)) range.$lte = new Date(query.to);
    if (Object.keys(range).length) q.createdAt = range;
    const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 50));
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const [items, total] = await Promise.all([
      this.auditLog.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      this.auditLog.countDocuments(q),
    ]);
    return { items, total, page, limit };
  }
}
