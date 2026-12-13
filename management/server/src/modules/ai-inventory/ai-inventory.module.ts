import { Module } from '@nestjs/common';
import { AiInventoryController } from './ai-inventory.controller';
import { AiInventoryService } from './ai-inventory.service';

@Module({ controllers: [AiInventoryController], providers: [AiInventoryService], exports: [AiInventoryService] })
export class AiInventoryModule {}
