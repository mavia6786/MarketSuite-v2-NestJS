import { Module } from '@nestjs/common';
import { ShoesController } from './shoes.controller';
import { ShoeProductService } from './shoe-product.service';
import { ShoeSaleService } from './shoe-sale.service';

@Module({ controllers: [ShoesController], providers: [ShoeProductService, ShoeSaleService], exports: [ShoeProductService, ShoeSaleService] })
export class ShoesModule {}
