import { Global, Module } from '@nestjs/common';
import { TokenService } from './token.service';
import { AuditService } from '../modules/audit/audit.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ShopGuard } from './guards/shop.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { StockService } from '../modules/inventory/stock.service';

/** Cross-cutting providers every feature module may inject (auth guards, audit log, stock engine). */
@Global()
@Module({
  providers: [TokenService, AuditService, JwtAuthGuard, ShopGuard, PermissionsGuard, StockService],
  exports: [TokenService, AuditService, JwtAuthGuard, ShopGuard, PermissionsGuard, StockService],
})
export class CoreModule {}
