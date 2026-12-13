import { Module } from '@nestjs/common';
import { AiInventoryModule } from '../ai-inventory/ai-inventory.module';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';
import { AutomationTokenGuard } from './automation-token.guard';

@Module({ imports: [AiInventoryModule], controllers: [AutomationController], providers: [AutomationService, AutomationTokenGuard] })
export class AutomationModule {}
