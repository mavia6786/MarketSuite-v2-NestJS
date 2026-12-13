import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { AUDIT_KEY, AuditOptions } from '../decorators/auth.decorators';
import { AuditService } from '../../modules/audit/audit.service';

/**
 * Route-level audit (@Audit('product.delete', { entity: 'Product' })).
 * Writes one AuditLog row AFTER the response is sent, for every request that passed the guards
 * (status recorded, so failed attempts are visible too). The body is NOT logged except keys listed in `pick`.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const opts = this.reflector.get<AuditOptions>(AUDIT_KEY, ctx.getHandler());
    if (opts) {
      const req = ctx.switchToHttp().getRequest();
      const res = ctx.switchToHttp().getResponse();
      res.on('finish', () => {
        const meta: Record<string, unknown> = {};
        (opts.pick || []).forEach((k) => {
          if (req.body && req.body[k] !== undefined) meta[k] = req.body[k];
        });
        this.audit.log({ req, action: opts.action, entityType: opts.entity || '', entityId: req.params && req.params.id, status: res.statusCode, meta });
      });
    }
    return next.handle();
  }
}
