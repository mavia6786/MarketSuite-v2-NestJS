import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { AiInventoryService } from '../ai-inventory/ai-inventory.service';
import * as core from './automation.core';

/** Read-mostly automation API used by n8n workflows (alerts, forecasts, weekly report, notification de-dup, run log). */
@Injectable()
export class AutomationService {
  constructor(
    @InjectModel(M.Shop) Shop: Model<any>,
    @InjectModel(M.User) User: Model<any>,
    @InjectModel(M.ShoeProduct) ShoeProduct: Model<any>,
    @InjectModel(M.ShoeSale) ShoeSale: Model<any>,
    @InjectModel(M.ClothingProduct) ClothingProduct: Model<any>,
    @InjectModel(M.ClothingSale) ClothingSale: Model<any>,
    @InjectModel(M.SupplierOrder) SupplierOrder: Model<any>,
    @InjectModel(M.Supplier) _Supplier: Model<any>, // registered for populate()
    @InjectModel(M.AutomationNotification) AutomationNotification: Model<any>,
    @InjectModel(M.AutomationRun) AutomationRun: Model<any>,
    ai: AiInventoryService,
  ) {
    core.bindAutomationDb({ Shop, User, ShoeProduct, ShoeSale, ClothingProduct, ClothingSale, SupplierOrder, AutomationNotification, AutomationRun, ai });
  }

  listShops = core.listShops;
  getInventoryAlerts = core.getInventoryAlerts;
  getDemandForecasts = core.getDemandForecasts;
  getWeeklyReport = core.getWeeklyReport;
  reserveNotification = core.reserveNotification;
  updateNotificationStatus = core.updateNotificationStatus;
  createWorkflowRun = core.createWorkflowRun;
}
