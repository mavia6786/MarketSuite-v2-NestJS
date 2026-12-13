import { Module } from '@nestjs/common';
import { SuppliersController } from './suppliers.controller';
import { SupplierService } from './supplier.service';

@Module({ controllers: [SuppliersController], providers: [SupplierService], exports: [SupplierService] })
export class SuppliersModule {}
