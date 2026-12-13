import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../http-error';
import { SHOP_TYPE_KEY } from '../decorators/auth.decorators';

/** Requires the signed-in user to have a shop. With @ShopType('Shoes'|'Clothes') it also enforces the shop type. */
@Injectable()
export class ShopGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (!req.shop) throw new AppError(400, 'You must set up a shop first.');
    const type = this.reflector.getAllAndOverride<string>(SHOP_TYPE_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (type && req.shop.type !== type) throw new AppError(403, `This endpoint is only available to ${type} shops.`);
    return true;
  }
}
