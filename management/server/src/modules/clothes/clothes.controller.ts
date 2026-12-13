import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequirePermissions, ShopType } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { ClothingProductService } from './clothing-product.service';
import { ClothingSaleService } from './clothing-sale.service';
import { buildBillHtml } from './bill-html.builder';
import { CreateClothingProductDto, CreateClothingSaleDto, PublishDto, StockDto, UpdateClothingProductDto } from '../inventory/product.dto';

/** Clothing shop API: catalogue (with colour variants), POS bills and printable invoices. Only Clothes shops may call it. */
@Controller('api/clothes')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
@ShopType('Clothes')
export class ClothesController {
  constructor(private readonly products: ClothingProductService, private readonly sales: ClothingSaleService) {}

  // ---------- Products ----------
  @Get('products')
  @RequirePermissions('products.view')
  getAll(@Req() req: AuthRequest) {
    return this.products.getAllProducts(req.shop._id);
  }

  @Get('products/active')
  @RequirePermissions('products.view')
  getActive(@Req() req: AuthRequest) {
    return this.products.getActiveProducts(req.shop._id);
  }

  @Get('products/search')
  @RequirePermissions('products.view')
  search(@Req() req: AuthRequest, @Query('q') q?: string) {
    return this.products.searchProducts(typeof q === 'string' ? q : '', req.shop._id);
  }

  @Get('products/low-stock')
  @RequirePermissions('products.view')
  lowStock(@Req() req: AuthRequest) {
    return this.products.getLowStockProducts(req.shop._id);
  }

  @Get('products/categories')
  @RequirePermissions('products.view')
  categories(@Req() req: AuthRequest) {
    return this.products.getCategories(req.shop._id);
  }

  @Get('products/brands')
  @RequirePermissions('products.view')
  brands(@Req() req: AuthRequest) {
    return this.products.getBrands(req.shop._id);
  }

  @Get('products/category/:category')
  @RequirePermissions('products.view')
  byCategory(@Req() req: AuthRequest, @Param('category') category: string) {
    return this.products.getProductsByCategory(category, req.shop._id);
  }

  @Get('products/:id')
  @RequirePermissions('products.view')
  async getById(@Req() req: AuthRequest, @Param('id') id: string) {
    const p = await this.products.getProductById(id, req.shop._id);
    if (!p) throw new AppError(404, 'Product not found');
    return p;
  }

  @Post('products')
  @RequirePermissions('products.create')
  @Audit('product.create', { entity: 'Product' })
  create(@Req() req: AuthRequest, @Body() dto: CreateClothingProductDto) {
    return this.products.addProduct(dto, req.shop._id);
  }

  @Put('products/:id')
  @RequirePermissions('products.edit')
  @Audit('product.update', { entity: 'Product' })
  update(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: UpdateClothingProductDto) {
    return this.products.updateProduct(id, dto, req.shop._id);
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
  updateStock(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: StockDto) {
    return this.products.updateStock(id, dto.quantity, req.shop._id, dto.color);
  }

  @Delete('products/:id')
  @RequirePermissions('products.delete')
  @Audit('product.delete', { entity: 'Product' })
  async remove(@Req() req: AuthRequest, @Param('id') id: string) {
    await this.products.deleteProduct(id, req.shop._id);
    return { success: true };
  }

  // ---------- Sales (bills) ----------
  @Get('sales')
  @RequirePermissions('sales.view')
  getSales(@Req() req: AuthRequest) {
    return this.sales.getAllSales(req.shop._id);
  }

  @Get('sales/range')
  @RequirePermissions('sales.view')
  byRange(@Req() req: AuthRequest, @Query('from') from: string, @Query('to') to: string) {
    return this.sales.getSalesByDateRange(from, to, req.shop._id);
  }

  @Get('sales/stats')
  @RequirePermissions('reports.view')
  stats(@Req() req: AuthRequest, @Query('from') from: string, @Query('to') to: string, @Query('limit') limit?: string) {
    return this.sales.getStats(from, to, Number(limit) || 5, req.shop._id);
  }

  @Get('sales/invoice/:invoiceNumber')
  @RequirePermissions('sales.view')
  async byInvoice(@Req() req: AuthRequest, @Param('invoiceNumber') invoiceNumber: string) {
    const sale = await this.sales.getSaleByInvoice(invoiceNumber, req.shop._id);
    if (!sale) throw new AppError(404, 'Sale not found');
    return sale;
  }

  @Get('sales/:id/print')
  @RequirePermissions('sales.view')
  @Header('Content-Type', 'text/html; charset=utf-8')
  async printBill(@Req() req: AuthRequest, @Param('id') id: string) {
    const sale = await this.sales.getSaleById(id, req.shop._id);
    if (!sale) throw new AppError(404, 'Sale not found');
    return buildBillHtml(sale, req.shop);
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
  createSale(@Req() req: AuthRequest, @Body() dto: CreateClothingSaleDto) {
    return this.sales.processSale(dto, req.shop._id);
  }

  @Post('sales/:id/refund')
  @HttpCode(200)
  @RequirePermissions('sales.refund')
  @Audit('sale.refund', { entity: 'Sale' })
  refund(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.sales.refundSale(id, req.shop._id);
  }
}
