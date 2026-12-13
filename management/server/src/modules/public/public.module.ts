import { Module } from '@nestjs/common';
import { OnlineOrdersModule } from '../online-orders/online-orders.module';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({ imports: [OnlineOrdersModule], controllers: [PublicController], providers: [PublicService] })
export class PublicModule {}
