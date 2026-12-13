import { Body, Controller, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequireAnyPermission } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { OnlineOrdersService } from './online-orders.service';

@Controller('api/online-orders')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
export class OnlineOrdersController {
  constructor(private readonly svc: OnlineOrdersService) {}

  @Get()
  @RequireAnyPermission('sales.view', 'sales.create')
  async list(@Req() req: AuthRequest, @Query() q: any) {
    return { data: await this.svc.listShopOrders(req.shop._id, q) };
  }

  @Get(':id')
  @RequireAnyPermission('sales.view', 'sales.create')
  async get(@Req() req: AuthRequest, @Param('id') id: string) {
    const order = await this.svc.getShopOrder(req.shop._id, id);
    if (!order) throw new AppError(404, 'Order not found.', 'ORDER_NOT_FOUND');
    return { data: order };
  }

  /** body: { status, note?, delivery?: { riderName, riderPhone, courier, trackingNumber, expectedDeliveryDate } } */
  @Patch(':id/status')
  @RequireAnyPermission('sales.create')
  @Audit('online_order.status', { entity: 'OnlineOrder', pick: ['status'] })
  async status(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: any) {
    const { status, note, delivery } = body || {};
    return { data: await this.svc.updateOrderStatus(req.shop._id, id, { status, note, delivery, user: req.user }) };
  }

  @Patch(':id/delivery')
  @RequireAnyPermission('sales.create')
  @Audit('online_order.delivery', { entity: 'OnlineOrder' })
  async delivery(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: any) {
    return { data: await this.svc.updateDelivery(req.shop._id, id, body || {}) };
  }
}
