// PUBLIC API for the customer Store. No login. Returns only whitelisted fields for shops whose owner switched the
// online store on and products marked published. Guest checkout with Cash on Delivery, order tracking and cancel.
import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { RateLimit } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { OnlineOrdersService } from '../online-orders/online-orders.service';
import { PublicService } from './public.service';

const shopNotFound = () => new AppError(404, 'Shop not found.', 'SHOP_NOT_FOUND');

@Controller('api/public')
@RateLimit('public')
export class PublicController {
  constructor(private readonly svc: PublicService, private readonly orders: OnlineOrdersService) {}

  @Get('shops')
  @Header('Cache-Control', 'no-cache')
  async shops(@Query() q: any) {
    return { data: await this.svc.listShops(q) };
  }

  @Get('shops/:slug')
  @Header('Cache-Control', 'no-cache')
  async shop(@Param('slug') slug: string) {
    const shop = await this.svc.getShop(slug);
    if (!shop) throw shopNotFound();
    return { data: shop };
  }

  @Get('shops/:slug/products')
  @Header('Cache-Control', 'no-cache')
  async products(@Param('slug') slug: string, @Query() q: any) {
    const result = await this.svc.listProducts(slug, q);
    if (!result) throw shopNotFound();
    return { data: result };
  }

  @Get('shops/:slug/categories')
  @Header('Cache-Control', 'no-cache')
  async categories(@Param('slug') slug: string) {
    const categories = await this.svc.listCategories(slug);
    if (!categories) throw shopNotFound();
    return { data: categories };
  }

  @Get('shops/:slug/products/:id')
  @Header('Cache-Control', 'no-cache')
  async product(@Param('slug') slug: string, @Param('id') id: string) {
    const { shopFound, product } = await this.svc.getProduct(slug, id);
    if (!shopFound) throw shopNotFound();
    if (!product) throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
    return { data: product };
  }

  /** Guest checkout, Cash on Delivery. */
  @Post('shops/:slug/orders')
  @RateLimit('orders')
  @Header('Cache-Control', 'no-cache')
  async createOrder(@Param('slug') slug: string, @Body() body: any) {
    return { data: await this.orders.createOnlineOrder(slug, body) };
  }

  /** Track an order by order number + phone. */
  @Post('orders/lookup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-cache')
  async lookup(@Body() body: any) {
    return { data: await this.orders.lookupOnlineOrder(body) };
  }

  /** Customer cancels their own order (only while it is still Pending). */
  @Post('orders/cancel')
  @HttpCode(200)
  @RateLimit('orders')
  @Header('Cache-Control', 'no-cache')
  async cancel(@Body() body: any) {
    return { data: await this.orders.cancelByCustomer(body) };
  }
}
