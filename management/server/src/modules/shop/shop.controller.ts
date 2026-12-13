import { Body, Controller, Get, Patch, Put, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { StorefrontService } from './storefront.service';
import { ShopDeliveryDto, StorefrontDto, UpdateShopDto } from './shop.dto';

// Only profile fields can be edited. `type`, `isActive`, `_id` etc. can never be changed from the API.
const PROFILE_FIELDS = ['name', 'ownerName', 'phone', 'address', 'city', 'email'];

@Controller('api/shop')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
export class ShopController {
  constructor(@InjectModel(M.Shop) private readonly shops: Model<any>, private readonly storefront: StorefrontService) {}

  /** Any signed-in member of the shop may read its profile (needed for receipts/headers). */
  @Get('current')
  current(@Req() req: AuthRequest) {
    return req.shop;
  }

  @Put('current')
  @RequirePermissions('shop.edit')
  @Audit('shop.update', { entity: 'Shop' })
  async update(@Req() req: AuthRequest, @Body() body: UpdateShopDto) {
    const set: any = { updatedAt: new Date() };
    PROFILE_FIELDS.forEach((k) => {
      if ((body as any)[k] !== undefined) set[k] = String((body as any)[k] ?? '').trim().slice(0, 500);
    });
    if (set.name !== undefined && !set.name) throw new AppError(400, 'Shop name is required.');
    return this.shops.findByIdAndUpdate(req.shop._id, set, { new: true, runValidators: true });
  }

  /** Online store on/off. Turning it on gives the shop its public slug. */
  @Patch('current/storefront')
  @RequirePermissions('shop.edit')
  @Audit('shop.storefront', { entity: 'Shop', pick: ['storefrontEnabled'] })
  async setStorefront(@Req() req: AuthRequest, @Body() body: StorefrontDto) {
    if (typeof body.storefrontEnabled !== 'boolean') throw new AppError(400, 'storefrontEnabled must be true or false.', 'VALIDATION');
    return this.storefront.setStorefrontEnabled(req.shop, body.storefrontEnabled);
  }

  /** Home-delivery settings: fee, free-delivery threshold, delivery time (days), cities served. */
  @Patch('current/delivery')
  @RequirePermissions('shop.edit')
  @Audit('shop.delivery', { entity: 'Shop', pick: ['enabled', 'fee', 'freeAbove', 'etaMinDays', 'etaMaxDays'] })
  updateDelivery(@Req() req: AuthRequest, @Body() body: ShopDeliveryDto) {
    return this.storefront.updateDelivery(req.shop, body || {});
  }
}
