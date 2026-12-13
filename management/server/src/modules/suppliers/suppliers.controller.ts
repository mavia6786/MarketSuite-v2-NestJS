import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { SupplierService } from './supplier.service';
import { CreatePurchaseOrderDto, CreateSupplierDto, SupplierPaymentDto, UpdatePurchaseOrderDto, UpdateSupplierDto } from './supplier.dto';

@Controller('api/suppliers')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
export class SuppliersController {
  constructor(private readonly svc: SupplierService) {}

  @Get()
  @RequirePermissions('suppliers.view')
  getAll(@Req() req: AuthRequest) {
    return this.svc.getAllWithStats(req.shop._id);
  }

  @Get('overview')
  @RequirePermissions('suppliers.view')
  overview(@Req() req: AuthRequest) {
    return this.svc.getOverview(req.shop._id);
  }

  // ---- purchase orders ----
  @Get('orders')
  @RequirePermissions('suppliers.view')
  orders(@Req() req: AuthRequest, @Query('status') status?: string, @Query('supplierId') supplierId?: string) {
    return this.svc.getOrders(req.shop._id, status, supplierId);
  }

  @Get('orders/pending-total')
  @RequirePermissions('suppliers.view')
  async pendingTotal(@Req() req: AuthRequest) {
    return { totalPending: await this.svc.getTotalPendingAmount(req.shop._id) };
  }

  @Post('orders')
  @RequirePermissions('suppliers.manage')
  @Audit('po.create', { entity: 'PurchaseOrder' })
  createOrder(@Req() req: AuthRequest, @Body() body: CreatePurchaseOrderDto) {
    return this.svc.createOrder(body || {}, req.shop._id);
  }

  @Put('orders/:id')
  @RequirePermissions('suppliers.manage')
  @Audit('po.update', { entity: 'PurchaseOrder' })
  updateOrder(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: UpdatePurchaseOrderDto) {
    return this.svc.updateOrder(id, body || {}, req.shop._id);
  }

  @Post('orders/:id/payments')
  @RequirePermissions('supplier.pay')
  @Audit('po.payment_add', { entity: 'PurchaseOrder', pick: ['amount'] })
  addPayment(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: SupplierPaymentDto) {
    return this.svc.addPayment(id, req.shop._id, body || {});
  }

  @Delete('orders/:id/payments/:paymentId')
  @RequirePermissions('supplier.pay')
  @Audit('po.payment_delete', { entity: 'PurchaseOrder' })
  removePayment(@Req() req: AuthRequest, @Param('id') id: string, @Param('paymentId') paymentId: string) {
    return this.svc.removePayment(id, paymentId, req.shop._id);
  }

  @Post('orders/:id/receive')
  @HttpCode(200)
  @RequirePermissions('purchases.receive')
  @Audit('po.receive', { entity: 'PurchaseOrder' })
  receive(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.svc.receiveOrder(id, req.shop);
  }

  @Post('orders/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('suppliers.manage')
  @Audit('po.cancel', { entity: 'PurchaseOrder' })
  cancel(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.svc.cancelOrder(id, req.shop._id);
  }

  // ---- suppliers ----
  @Get(':id')
  @RequirePermissions('suppliers.view')
  async getById(@Req() req: AuthRequest, @Param('id') id: string) {
    const detail = await this.svc.getDetail(id, req.shop._id);
    if (!detail) throw new AppError(404, 'Supplier not found');
    return detail;
  }

  @Post()
  @RequirePermissions('suppliers.manage')
  @Audit('supplier.create', { entity: 'Supplier' })
  create(@Req() req: AuthRequest, @Body() body: CreateSupplierDto) {
    return this.svc.create(body || {}, req.shop._id);
  }

  @Put(':id')
  @RequirePermissions('suppliers.manage')
  @Audit('supplier.update', { entity: 'Supplier' })
  async update(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: UpdateSupplierDto) {
    const s = await this.svc.update(id, body || {}, req.shop._id);
    if (!s) throw new AppError(404, 'Supplier not found');
    return s;
  }

  @Delete(':id')
  @RequirePermissions('suppliers.manage')
  @Audit('supplier.delete', { entity: 'Supplier' })
  async remove(@Req() req: AuthRequest, @Param('id') id: string) {
    await this.svc.remove(id, req.shop._id);
    return { success: true };
  }
}
