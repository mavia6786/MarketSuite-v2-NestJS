import { ModelDefinition } from '@nestjs/mongoose';
import { ShopSchema } from './shop.schema';
import { UserSchema } from './user.schema';
import { ShoeProductSchema } from './shoe-product.schema';
import { ClothingProductSchema } from './clothing-product.schema';
import { ShoeSaleSchema, ClothingSaleSchema } from './sale.schemas';
import { OnlineOrderSchema } from './online-order.schema';
import {
  CounterSchema, AuditLogSchema, ExpenseSchema, SupplierSchema, SupplierOrderSchema,
  AutomationNotificationSchema, AutomationRunSchema,
} from './misc.schemas';
import {
  ShoeSalesmanSchema, ShoeSalesmanAttendanceSchema, ShoeAdvanceSchema, ShoeSalaryRecordSchema,
  ClothingSalesmanSchema, ClothingSalesmanAttendanceSchema, ClothingAdvanceSchema, ClothingSalaryRecordSchema,
} from './staff.schemas';

/** Model names (inject with @InjectModel(M.ShoeProduct)). They match the collection names used by the old Express app. */
export const M = {
  Shop: 'Shop',
  User: 'User',
  ShoeProduct: 'ShoeProduct',
  ShoeSale: 'ShoeSale',
  ClothingProduct: 'ClothingProduct',
  ClothingSale: 'ClothingSale',
  OnlineOrder: 'OnlineOrder',
  Counter: 'Counter',
  AuditLog: 'AuditLog',
  Expense: 'Expense',
  Supplier: 'Supplier',
  SupplierOrder: 'SupplierOrder',
  AutomationNotification: 'AutomationNotification',
  AutomationRun: 'AutomationRun',
  ShoeSalesman: 'ShoeSalesman',
  ShoeSalesmanAttendance: 'ShoeSalesmanAttendance',
  ShoeAdvance: 'ShoeAdvance',
  ShoeSalaryRecord: 'ShoeSalaryRecord',
  ClothingSalesman: 'ClothingSalesman',
  ClothingSalesmanAttendance: 'ClothingSalesmanAttendance',
  ClothingAdvance: 'ClothingAdvance',
  ClothingSalaryRecord: 'ClothingSalaryRecord',
} as const;

export const MODEL_DEFINITIONS: ModelDefinition[] = [
  { name: M.Shop, schema: ShopSchema },
  { name: M.User, schema: UserSchema },
  { name: M.ShoeProduct, schema: ShoeProductSchema },
  { name: M.ShoeSale, schema: ShoeSaleSchema },
  { name: M.ClothingProduct, schema: ClothingProductSchema },
  { name: M.ClothingSale, schema: ClothingSaleSchema },
  { name: M.OnlineOrder, schema: OnlineOrderSchema },
  { name: M.Counter, schema: CounterSchema },
  { name: M.AuditLog, schema: AuditLogSchema },
  { name: M.Expense, schema: ExpenseSchema },
  { name: M.Supplier, schema: SupplierSchema },
  { name: M.SupplierOrder, schema: SupplierOrderSchema },
  { name: M.AutomationNotification, schema: AutomationNotificationSchema },
  { name: M.AutomationRun, schema: AutomationRunSchema },
  { name: M.ShoeSalesman, schema: ShoeSalesmanSchema },
  { name: M.ShoeSalesmanAttendance, schema: ShoeSalesmanAttendanceSchema },
  { name: M.ShoeAdvance, schema: ShoeAdvanceSchema },
  { name: M.ShoeSalaryRecord, schema: ShoeSalaryRecordSchema },
  { name: M.ClothingSalesman, schema: ClothingSalesmanSchema },
  { name: M.ClothingSalesmanAttendance, schema: ClothingSalesmanAttendanceSchema },
  { name: M.ClothingAdvance, schema: ClothingAdvanceSchema },
  { name: M.ClothingSalaryRecord, schema: ClothingSalaryRecordSchema },
];
