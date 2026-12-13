import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequireAnyPermission } from '../../common/decorators/auth.decorators';
import { AuthRequest } from '../../common/types';
import { AiInventoryService } from './ai-inventory.service';

@Controller('api/ai-inventory')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
export class AiInventoryController {
  constructor(private readonly svc: AiInventoryService) {}

  @Get('health')
  @RequireAnyPermission('reports.view', 'stock.adjust')
  async health(@Req() req: AuthRequest) {
    return { shopId: String(req.shop._id), shopType: req.shop.type, mlService: await this.svc.getHealth() };
  }

  @Get('forecast')
  @RequireAnyPermission('reports.view', 'stock.adjust')
  forecast(@Req() req: AuthRequest, @Query() q: Record<string, string>) {
    return this.svc.getForecast(req.shop, { horizon: q.horizon, vertical: q.vertical, leadTimeDays: q.leadTimeDays, refresh: q.refresh });
  }
}
