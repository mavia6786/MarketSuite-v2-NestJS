import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Audit, RequireAnyPermission, RequirePermissions, ShopType } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { CLOTHES_STAFF, SHOE_STAFF, StaffService } from './staff.service';
import { AdvanceDto, AttendanceDto, BonusDto, CreateStaffDto, MonthYearDto, SalaryPayDto, UpdateStaffDto } from './staff.dto';

const num = (v: unknown) => Number(v);

/**
 * Same staff endpoints for both verticals: /api/shoes/salesmen and /api/clothes/salesmen.
 * The route handlers live in this base class; the two subclasses below only choose the URL, shop type and service.
 */
export abstract class StaffControllerBase {
  protected constructor(protected readonly svc: StaffService) {}

  private async mustExist(id: string, shopId: any) {
    if (!(await this.svc.getById(id, shopId))) throw new AppError(404, 'Staff not found');
  }

  @Get()
  @RequirePermissions('staff.view')
  getAll(@Req() req: AuthRequest) {
    return this.svc.getAll(req.shop._id);
  }

  /** The POS needs the list of active salespeople to attribute a sale, so cashiers may read this one. */
  @Get('active')
  @RequireAnyPermission('staff.view', 'sales.create')
  getActive(@Req() req: AuthRequest) {
    return this.svc.getActive(req.shop._id);
  }

  @Get('salary-reports')
  @RequirePermissions('payroll.view')
  allSalaryReports(@Req() req: AuthRequest, @Query('month') month: string, @Query('year') year: string) {
    return this.svc.getAllSalaryReports(req.shop._id, num(month), num(year));
  }

  @Post()
  @RequirePermissions('staff.manage')
  @Audit('staff.create', { entity: 'Staff' })
  create(@Req() req: AuthRequest, @Body() body: CreateStaffDto) {
    return this.svc.create(body || {}, req.shop._id);
  }

  @Get(':id')
  @RequirePermissions('staff.view')
  async getById(@Req() req: AuthRequest, @Param('id') id: string) {
    const s = await this.svc.getById(id, req.shop._id);
    if (!s) throw new AppError(404, 'Staff not found');
    return s;
  }

  @Put(':id')
  @RequirePermissions('staff.manage')
  @Audit('staff.update', { entity: 'Staff' })
  update(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: UpdateStaffDto) {
    return this.svc.update(id, body || {}, req.shop._id);
  }

  @Delete(':id')
  @RequirePermissions('staff.manage')
  @Audit('staff.delete', { entity: 'Staff' })
  async remove(@Req() req: AuthRequest, @Param('id') id: string) {
    await this.svc.remove(id, req.shop._id);
    return { success: true };
  }

  @Get(':id/attendance')
  @RequirePermissions('staff.view')
  async attendance(@Req() req: AuthRequest, @Param('id') id: string, @Query('month') month: string, @Query('year') year: string) {
    await this.mustExist(id, req.shop._id);
    return this.svc.getAttendance(id, num(month), num(year));
  }

  @Get(':id/attendance/present-days')
  @RequirePermissions('staff.view')
  async presentDays(@Req() req: AuthRequest, @Param('id') id: string, @Query('month') month: string, @Query('year') year: string) {
    await this.mustExist(id, req.shop._id);
    return { presentDays: await this.svc.getPresentDays(id, num(month), num(year)) };
  }

  @Post(':id/attendance')
  @HttpCode(200)
  @RequirePermissions('attendance.mark')
  async markAttendance(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: AttendanceDto) {
    await this.mustExist(id, req.shop._id);
    const { date, isPresent, checkIn, checkOut, notes } = body || {};
    return this.svc.markAttendance(id, date, isPresent, checkIn, checkOut, notes);
  }

  @Get(':id/salary-report')
  @RequirePermissions('payroll.view')
  salaryReport(@Req() req: AuthRequest, @Param('id') id: string, @Query('month') month: string, @Query('year') year: string) {
    return this.svc.getSalaryReport(id, num(month), num(year), req.shop._id);
  }

  @Post(':id/salary/pay')
  @HttpCode(200)
  @RequirePermissions('payroll.manage')
  @Audit('payroll.pay', { entity: 'Staff', pick: ['month', 'year', 'amountPaid'] })
  async pay(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: SalaryPayDto) {
    await this.mustExist(id, req.shop._id);
    return this.svc.markSalaryPaid(id, num(body.month), num(body.year), num(body.amountPaid), body.note);
  }

  @Post(':id/salary/undo')
  @HttpCode(200)
  @RequirePermissions('payroll.manage')
  @Audit('payroll.undo', { entity: 'Staff', pick: ['month', 'year'] })
  async undo(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: MonthYearDto) {
    await this.mustExist(id, req.shop._id);
    await this.svc.undoSalaryPaid(id, num(body.month), num(body.year));
    return { success: true };
  }

  @Post(':id/salary/bonus')
  @HttpCode(200)
  @RequirePermissions('payroll.manage')
  @Audit('payroll.bonus', { entity: 'Staff', pick: ['month', 'year', 'bonus'] })
  async bonus(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: BonusDto) {
    await this.mustExist(id, req.shop._id);
    return this.svc.addBonus(id, num(body.month), num(body.year), num(body.bonus), body.note);
  }

  @Get(':id/advances')
  @RequirePermissions('payroll.view')
  advances(@Req() req: AuthRequest, @Param('id') id: string, @Query('month') month: string, @Query('year') year: string) {
    return this.svc.getAdvances(id, num(month), num(year), req.shop._id);
  }

  @Post(':id/advances')
  @RequirePermissions('payroll.manage')
  @Audit('payroll.advance_add', { entity: 'Staff', pick: ['amount'] })
  addAdvance(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: AdvanceDto) {
    return this.svc.addAdvance(id, req.shop._id, body || {});
  }

  @Delete(':id/advances/:advanceId')
  @RequirePermissions('payroll.manage')
  @Audit('payroll.advance_delete', { entity: 'Staff' })
  async deleteAdvance(@Req() req: AuthRequest, @Param('advanceId') advanceId: string) {
    await this.svc.deleteAdvance(advanceId, req.shop._id);
    return { success: true };
  }
}

@Controller('api/shoes/salesmen')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
@ShopType('Shoes')
export class ShoeStaffController extends StaffControllerBase {
  constructor(@Inject(SHOE_STAFF) svc: StaffService) {
    super(svc);
  }
}

@Controller('api/clothes/salesmen')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
@ShopType('Clothes')
export class ClothesStaffController extends StaffControllerBase {
  constructor(@Inject(CLOTHES_STAFF) svc: StaffService) {
    super(svc);
  }
}
