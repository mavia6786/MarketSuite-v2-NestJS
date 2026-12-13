import { Body, Controller, Get, HttpException, Logger, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { RateLimit } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AutomationTokenGuard } from './automation-token.guard';
import { AutomationService } from './automation.service';
import { AutomationError } from './automation.core';

const logger = new Logger('Automation');

/** Maps every failure to the automation envelope codes used before ({ error: { code, message } } is written by the global filter). */
async function handle<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    if (err instanceof AutomationError) throw new AppError(err.statusCode, err.message, err.code || 'AUTOMATION_ERROR');
    if (err instanceof HttpException) throw err;
    if (err?.name === 'CastError' || err?.name === 'ValidationError') throw new AppError(400, err.message || 'Invalid input.', 'VALIDATION_ERROR');
    logger.error(err?.stack || String(err));
    throw new AppError(500, 'Internal server error.', 'INTERNAL_ERROR');
  }
}

@Controller('api/automation/v1')
@RateLimit('automation')
@UseGuards(AutomationTokenGuard)
export class AutomationController {
  constructor(private readonly svc: AutomationService) {}

  @Get('shops')
  listShops(@Query() q: any) {
    return handle(() => this.svc.listShops(q));
  }

  @Get('shops/:shopId/inventory-alerts')
  inventoryAlerts(@Param('shopId') shopId: string, @Query() q: any) {
    return handle(() => this.svc.getInventoryAlerts(shopId, q));
  }

  @Get('shops/:shopId/demand-forecasts')
  demandForecasts(@Param('shopId') shopId: string, @Query() q: any) {
    return handle(() => this.svc.getDemandForecasts(shopId, q));
  }

  @Get('shops/:shopId/weekly-report')
  weeklyReport(@Param('shopId') shopId: string, @Query() q: any) {
    return handle(() => this.svc.getWeeklyReport(shopId, q));
  }

  @Post('shops/:shopId/notifications')
  async reserveNotification(@Param('shopId') shopId: string, @Body() body: any, @Res({ passthrough: true }) res: Response) {
    const result: any = await handle(() => this.svc.reserveNotification(shopId, body || {}));
    res.status(result?.notificationId ? 201 : 200);
    return result;
  }

  @Patch('shops/:shopId/notifications/:notificationId')
  updateNotification(@Param('shopId') shopId: string, @Param('notificationId') notificationId: string, @Body() body: any) {
    return handle(() => this.svc.updateNotificationStatus(shopId, notificationId, body || {}));
  }

  @Post('shops/:shopId/workflow-runs')
  createWorkflowRun(@Param('shopId') shopId: string, @Body() body: any) {
    return handle(() => this.svc.createWorkflowRun(shopId, body || {}));
  }
}
