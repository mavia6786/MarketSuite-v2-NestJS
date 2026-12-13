import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { CoreModule } from './common/core.module';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ApiRateLimitMiddleware } from './common/middleware/api-rate-limit.middleware';
import { HealthController } from './modules/health/health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ShopModule } from './modules/shop/shop.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { ShoesModule } from './modules/shoes/shoes.module';
import { ClothesModule } from './modules/clothes/clothes.module';
import { StaffModule } from './modules/staff/staff.module';
import { FinanceModule } from './modules/finance/finance.module';
import { AiInventoryModule } from './modules/ai-inventory/ai-inventory.module';
import { AutomationModule } from './modules/automation/automation.module';
import { OnlineOrdersModule } from './modules/online-orders/online-orders.module';
import { PublicModule } from './modules/public/public.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'] }),
    DatabaseModule,
    CoreModule,
    AuthModule,
    UsersModule,
    ShopModule,
    SuppliersModule,
    ShoesModule,
    ClothesModule,
    StaffModule,
    FinanceModule,
    AiInventoryModule,
    AutomationModule,
    OnlineOrdersModule,
    PublicModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ApiRateLimitMiddleware).forRoutes('api/*path');
  }
}
