import { Module } from '@nestjs/common';
import { ShopController } from './shop.controller';
import { StorefrontService } from './storefront.service';

@Module({ controllers: [ShopController], providers: [StorefrontService], exports: [StorefrontService] })
export class ShopModule {}
