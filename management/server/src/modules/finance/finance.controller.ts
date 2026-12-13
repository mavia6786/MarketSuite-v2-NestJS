import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequireAnyPermission, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { localParts } from '../../common/utils/dates';
import { EXPENSE_CATEGORIES, FinanceService } from './finance.service';
import { CreateExpenseDto } from './finance.dto';

const yearOf = (y?: string) => Number(y) || localParts(new Date()).year;
const monthOf = (m?: string) => Number(m) || localParts(new Date()).month;

/** Same behaviour as before: any failure inside a finance handler answers 400 with its message. */
async function wrap<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    throw new AppError(400, err?.message || 'Request failed');
  }
}

@Controller('api/finance')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
export class FinanceController {
  constructor(private readonly svc: FinanceService) {}

  @Get('monthly')
  @RequirePermissions('finance.view')
  monthly(@Req() req: AuthRequest, @Query('year') year?: string) {
    return wrap(() => this.svc.getMonthly(req.shop, yearOf(year)));
  }

  @Get('month-detail')
  @RequirePermissions('finance.view')
  monthDetail(@Req() req: AuthRequest, @Query('year') year?: string, @Query('month') month?: string) {
    return wrap(() => this.svc.getMonthDetail(req.shop, yearOf(year), monthOf(month)));
  }

  @Get('forecast')
  @RequirePermissions('finance.view')
  forecast(@Req() req: AuthRequest, @Query('horizon') horizon?: string) {
    return wrap(() => this.svc.getForecast(req.shop, Number(horizon) || 3));
  }

  @Get('expense-categories')
  @RequireAnyPermission('expenses.view', 'expenses.manage')
  categories() {
    return EXPENSE_CATEGORIES;
  }

  @Get('expenses')
  @RequirePermissions('expenses.view')
  listExpenses(@Req() req: AuthRequest, @Query('year') year?: string, @Query('month') month?: string) {
    return wrap(() => this.svc.listExpenses(req.shop._id, yearOf(year), monthOf(month)));
  }

  @Post('expenses')
  @RequirePermissions('expenses.manage')
  @Audit('expense.create', { entity: 'Expense', pick: ['amount', 'category'] })
  addExpense(@Req() req: AuthRequest, @Body() body: CreateExpenseDto) {
    return wrap(() => this.svc.addExpense(req.shop._id, body));
  }

  @Delete('expenses/:id')
  @RequirePermissions('expenses.manage')
  @Audit('expense.delete', { entity: 'Expense' })
  removeExpense(@Req() req: AuthRequest, @Param('id') id: string) {
    return wrap(async () => {
      await this.svc.removeExpense(req.shop._id, id);
      return { success: true };
    });
  }
}
