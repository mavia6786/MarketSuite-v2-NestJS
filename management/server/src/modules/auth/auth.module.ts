import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ShopModule } from '../shop/shop.module';

@Module({ imports: [ShopModule], controllers: [AuthController], providers: [AuthService], exports: [AuthService] })
export class AuthModule {}
