import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequirePermissions, ShopType } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { ShoeProductService } from './shoe-product.service';
import { ShoeSaleService } from './shoe-sale.service';
import { CreateShoeProductDto, CreateShoeSaleDto, PublishDto, StockDto, UpdateShoeProductDto } from '../inventory/product.dto';

/** Shoe shop API: catalogue (with colour variants) and POS bills. Only Shoes shops may call it. */
@Controller('api/shoes')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
@ShopType('Shoes')
export class ShoesController {
  constructor(private readonly products: ShoeProductService, private readonly sales: ShoeSaleService) {}

  // ---------- Products ----------
  @Get('products')
  @RequirePermissions('products.view')
  getAll(@Req() req: AuthRequest) {
    return this.products.getAll(req.shop._id);
  }

  @Get('products/low-stock')
  @RequirePermissions('products.view')
  lowStock(@Req() req: AuthRequest) {
    return this.products.getLowStock(req.shop._id);
  }

  @Get('products/brands')
  @RequirePermissions('products.view')
  brands(@Req() req: AuthRequest) {
    return this.products.getBrands(req.shop._id);
  }

  @Get('products/stats')
  @RequirePermissions('reports.view')
  stats(@Req() req: AuthRequest) {
    return this.products.getStats(req.shop._id);
  }

  @Get('products/:id')
  @RequirePermissions('products.view')
  async getById(@Req() req: AuthRequest, @Param('id') id: string) {
    const p = await this.products.getById(id, req.shop._id);
    if (!p) throw new AppError(404, 'Product not found');
    return p;
  }

  @Post('products')
  @RequirePermissions('products.create')
  @Audit('product.create', { entity: 'Product' })
  create(@Req() req: AuthRequest, @Body() dto: CreateShoeProductDto) {
    return this.products.create(dto, req.shop._id);
  }

  @Put('products/:id')
  @RequirePermissions('products.edit')
  @Audit('product.update', { entity: 'Product' })
  async update(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: UpdateShoeProductDto) {
    const p = await this.products.update(id, dto, req.shop._id);
    if (!p) throw new AppError(404, 'Product not found');
    return p;
  }

  @Delete('products/:id')
  @RequirePermissions('products.delete')
  @Audit('product.delete', { entity: 'Product' })
  async remove(@Req() req: AuthRequest, @Param('id') id: string) {
    await this.products.remove(id, req.shop._id);
    return { success: true };
  }

  @Patch('products/:id/publish')
  @RequirePermissions('products.edit')
  @Audit('product.publish', { entity: 'Product', pick: ['isPublished'] })
  async publish(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: PublishDto) {
    const p = await this.products.setPublished(id, dto.isPublished, req.shop._id);
    if (!p) throw new AppError(404, 'Product not found');
    return p;
  }

  @Patch('products/:id/stock')
  @RequirePermissions('stock.adjust')
  @Audit('stock.adjust', { entity: 'Product', pick: ['quantity', 'color'] })
  async updateStock(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: StockDto) {
    const p = await this.products.updateStock(id, dto.quantity, req.shop._id, dto.color);
    if (!p) throw new AppError(404, 'Product not found');
    return p;
  }

  // ---------- Sales (bills) ----------
  @Get('sales')
  @RequirePermissions('sales.view')
  getSales(@Req() req: AuthRequest, @Query('from') from?: string, @Query('to') to?: string) {
    return this.sales.getAllSales(req.shop._id, from, to);
  }

  @Get('sales/dashboard-stats')
  @RequirePermissions('reports.view')
  dashboard(@Req() req: AuthRequest, @Query('from') from?: string, @Query('to') to?: string) {
    return this.sales.getDashboardStats(req.shop._id, from, to);
  }

  @Get('sales/:id')
  @RequirePermissions('sales.view')
  async getSale(@Req() req: AuthRequest, @Param('id') id: string) {
    const sale = await this.sales.getSaleById(id, req.shop._id);
    if (!sale) throw new AppError(404, 'Sale not found');
    return sale;
  }

  @Post('sales')
  @RequirePermissions('sales.create')
  @Audit('sale.create', { entity: 'Sale' })
  createSale(@Req() req: AuthRequest, @Body() dto: CreateShoeSaleDto) {
    return this.sales.createSale(req.shop._id, req.user._id, dto);
  }

  @Post('sales/:id/refund')
  @HttpCode(200)
  @RequirePermissions('sales.refund')
  @Audit('sale.refund', { entity: 'Sale' })
  refund(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.sales.refundSale(id, req.shop._id);
  }
}
