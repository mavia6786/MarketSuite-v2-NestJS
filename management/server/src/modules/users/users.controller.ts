import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ShopGuard } from '../../common/guards/shop.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { AuthRequest } from '../../common/types';
import { ASSIGNABLE_ROLES, normalizeRole } from '../../config/permissions';
import { validatePassword } from '../../common/utils/password';
import { isId } from '../../common/utils/validate';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto, ResetPasswordDto, UpdateUserDto } from './users.dto';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ser = (u: any) => ({
  id: u._id, fullName: u.fullName, email: u.email, role: normalizeRole(u.role), phone: u.phone, isActive: u.isActive,
  mustChangePassword: !!u.mustChangePassword, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt,
  locked: !!(u.lockUntil && u.lockUntil > new Date()),
});

/** Per-shop staff accounts. Only an Owner (users.manage) can use these. Every query is scoped to req.shop._id. */
@Controller('api/users')
@UseGuards(JwtAuthGuard, ShopGuard, PermissionsGuard)
@RequirePermissions('users.manage')
export class UsersController {
  constructor(@InjectModel(M.User) private readonly users: Model<any>, private readonly auth: AuthService, private readonly audit: AuditService) {}

  private async findInShop(req: AuthRequest, id: string) {
    if (!isId(id)) throw new AppError(400, 'Invalid user id.');
    const u = await this.users.findOne({ _id: id, shopId: req.shop._id });
    if (!u) throw new AppError(404, 'User not found.');
    return u;
  }

  @Get()
  async list(@Req() req: AuthRequest) {
    const users = await this.users.find({ shopId: req.shop._id }).sort({ createdAt: 1 });
    return users.map(ser);
  }

  @Post()
  async create(@Req() req: AuthRequest, @Body() body: CreateUserDto) {
    const fullName = str(body.fullName, 100);
    const email = str(body.email, 200).toLowerCase();
    const { role, password } = body;
    if (!fullName || !email || !password || !role) throw new AppError(400, 'Full name, email, role and a temporary password are required.');
    if (!EMAIL_RE.test(email)) throw new AppError(400, 'Enter a valid email address.');
    if (!ASSIGNABLE_ROLES.includes(role)) throw new AppError(400, `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}.`);
    const pwErr = validatePassword(password, { email, fullName });
    if (pwErr) throw new AppError(400, pwErr);
    if (await this.users.findOne({ email })) throw new AppError(409, 'An account with this email already exists.');

    const user = await this.users.create({
      fullName, email, role, phone: str(body.phone, 20), shopId: req.shop._id, isActive: true,
      passwordHash: await this.auth.hashPassword(password), mustChangePassword: true, passwordChangedAt: new Date(), createdBy: req.user._id,
    });
    this.audit.log({ req, action: 'user.create', entityType: 'User', entityId: user._id, status: 201, meta: { email, role } });
    return ser(user);
  }

  @Patch(':id')
  async update(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: UpdateUserDto) {
    const u = await this.findInShop(req, id);
    const isSelf = String(u._id) === String(req.user._id);
    const isOwner = normalizeRole(u.role) === 'Owner';
    const set: any = {};
    let revoke = false;
    const changes: any = {};

    if (body.fullName !== undefined) {
      const v = str(body.fullName, 100);
      if (!v) throw new AppError(400, 'Full name cannot be empty.');
      set.fullName = v;
    }
    if (body.phone !== undefined) set.phone = str(body.phone, 20);
    if (body.role !== undefined && body.role !== u.role) {
      if (isOwner) throw new AppError(400, "An Owner's role cannot be changed.");
      if (!ASSIGNABLE_ROLES.includes(body.role)) throw new AppError(400, `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}.`);
      set.role = body.role;
      changes.role = body.role;
      revoke = true; // permissions changed -> old tokens end
    }
    if (body.isActive !== undefined && Boolean(body.isActive) !== u.isActive) {
      if (isSelf || isOwner) throw new AppError(400, 'You cannot disable an Owner account (including your own).');
      set.isActive = Boolean(body.isActive);
      changes.isActive = set.isActive;
      if (!set.isActive) revoke = true;
    }
    const update: any = { $set: set };
    if (revoke) update.$inc = { tokenVersion: 1 };
    const saved = Object.keys(set).length ? await this.users.findOneAndUpdate({ _id: u._id, shopId: req.shop._id }, update, { new: true }) : u;
    if (Object.keys(changes).length) this.audit.log({ req, action: 'user.update', entityType: 'User', entityId: u._id, status: 200, meta: changes });
    return ser(saved);
  }

  /** Owner sets a temporary password; the user must change it at next login. All their sessions end. */
  @Post(':id/reset-password')
  @HttpCode(200)
  async resetPassword(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: ResetPasswordDto) {
    const u = await this.findInShop(req, id);
    if (normalizeRole(u.role) === 'Owner' && String(u._id) !== String(req.user._id)) throw new AppError(400, "Another Owner's password cannot be reset here.");
    const pwErr = validatePassword(body.newPassword, { email: u.email, fullName: u.fullName });
    if (pwErr) throw new AppError(400, pwErr);
    const updated = await this.auth.setPassword(u._id, body.newPassword, { mustChange: String(u._id) !== String(req.user._id) });
    this.audit.log({ req, action: 'user.reset_password', entityType: 'User', entityId: u._id, status: 200 });
    return ser(updated);
  }

  @Post(':id/unlock')
  @HttpCode(200)
  async unlock(@Req() req: AuthRequest, @Param('id') id: string) {
    const u = await this.findInShop(req, id);
    await this.users.updateOne({ _id: u._id, shopId: req.shop._id }, { $set: { failedLogins: 0, lockUntil: null } });
    this.audit.log({ req, action: 'user.unlock', entityType: 'User', entityId: u._id, status: 200 });
    return { message: 'Account unlocked.' };
  }
}
