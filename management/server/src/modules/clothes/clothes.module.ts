import { Module } from '@nestjs/common';
import { ClothesController } from './clothes.controller';
import { ClothingProductService } from './clothing-product.service';
import { ClothingSaleService } from './clothing-sale.service';

@Module({ controllers: [ClothesController], providers: [ClothingProductService, ClothingSaleService], exports: [ClothingProductService, ClothingSaleService] })
export class ClothesModule {}
