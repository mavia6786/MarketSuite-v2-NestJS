import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService, serializeShop, serializeUser } from './auth.service';
import { ChangePasswordDto, LoginDto, RegisterDto, RegisterShopDto } from './auth.dto';
import { AuditService } from '../audit/audit.service';
import { TokenService } from '../../common/token.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RateLimit } from '../../common/decorators/auth.decorators';
import { AppError } from '../../common/http-error';
import { validatePassword } from '../../common/utils/password';
import { AuthRequest } from '../../common/types';

// Public sign-up policy. In production it is OFF unless ALLOW_PUBLIC_SIGNUP=true; the very first account (empty database)
// is always allowed so a fresh deployment can create its Owner. After that, Owners add staff via /api/users.
const signupOpen = () => (process.env.ALLOW_PUBLIC_SIGNUP ? process.env.ALLOW_PUBLIC_SIGNUP === 'true' : process.env.NODE_ENV !== 'production');

@Controller('api/auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly tokens: TokenService, private readonly audit: AuditService) {}

  @Post('login')
  @HttpCode(200)
  @RateLimit('auth')
  async login(@Body() dto: LoginDto, @Req() req: AuthRequest) {
    const email = dto.email.slice(0, 200).toLowerCase();
    const r = await this.auth.login(email, dto.password);
    if (r.error === 'locked') {
      this.audit.log({ req, user: r.user, action: 'auth.login_locked', meta: { email } });
      throw new AppError(423, `Account temporarily locked after too many failed attempts. Try again in ${r.retryAfterMin} minute(s).`, 'ACCOUNT_LOCKED');
    }
    if (r.error === 'disabled') {
      this.audit.log({ req, user: r.user, action: 'auth.login_disabled', meta: { email } });
      throw new AppError(403, 'This account has been disabled. Contact the shop owner.', 'ACCOUNT_DISABLED');
    }
    if (r.error) {
      this.audit.log({ req, user: r.user, action: 'auth.login_failed', meta: { email } });
      throw new AppError(401, 'Invalid email or password.');
    }
    this.audit.log({ req, user: r.user, action: 'auth.login' });
    return { token: this.tokens.sign(r.user), user: serializeUser(r.user), shop: serializeShop(r.user.shopId) };
  }

  @Post('register')
  @HttpCode(200)
  @RateLimit('auth')
  async register(@Body() dto: RegisterDto, @Req() req: AuthRequest) {
    if (!signupOpen() && (await this.auth.countUsers()) > 0) {
      throw new AppError(403, 'Public sign-up is disabled. Ask the shop owner to create your account.', 'SIGNUP_DISABLED');
    }
    const email = dto.email.toLowerCase();
    const pwErr = validatePassword(dto.password, { email, fullName: dto.fullName });
    if (pwErr) throw new AppError(400, pwErr);
    const result = await this.auth.register({ fullName: dto.fullName, email, password: dto.password, phone: dto.phone || '' });
    if (!result.success) throw new AppError(409, result.message);
    this.audit.log({ req, user: result.user, action: 'auth.register' });
    return { token: this.tokens.sign(result.user), user: serializeUser(result.user), shop: null };
  }

  @Post('register-shop')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async registerShop(@Body() dto: RegisterShopDto, @Req() req: AuthRequest) {
    const email = dto.email || '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(400, 'Enter a valid shop email address.');
    const result = await this.auth.registerShop(req.user._id, {
      name: dto.name, ownerName: dto.ownerName, phone: dto.phone, address: dto.address, city: dto.city, email: email || null, type: dto.type,
    });
    if (!result.success) throw new AppError(400, result.message);
    this.audit.log({ req, user: result.user, shopId: result.shop._id, action: 'shop.register', entityType: 'Shop', entityId: result.shop._id, meta: { type: dto.type } });
    return { message: result.message, user: serializeUser(result.user), shop: serializeShop(result.shop) };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: AuthRequest) {
    return { user: serializeUser(req.user), shop: serializeShop(req.shop) };
  }

  /** Issues a fresh token for a still-valid session. */
  @Post('refresh')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  refresh(@Req() req: AuthRequest) {
    return { token: this.tokens.sign(req.user), user: serializeUser(req.user), shop: serializeShop(req.shop) };
  }

  /** Logout = revoke every token of this user (all devices). */
  @Post('logout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: AuthRequest) {
    await this.auth.revokeTokens(req.user._id);
    this.audit.log({ req, action: 'auth.logout' });
    return { message: 'Logged out.' };
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @RateLimit('auth')
  async changePassword(@Body() dto: ChangePasswordDto, @Req() req: AuthRequest) {
    if (!(await this.auth.comparePassword(dto.currentPassword, req.user.passwordHash))) {
      this.audit.log({ req, action: 'auth.password_change_failed' });
      throw new AppError(400, 'Current password is incorrect.');
    }
    const pwErr = validatePassword(dto.newPassword, { email: req.user.email, fullName: req.user.fullName });
    if (pwErr) throw new AppError(400, pwErr);
    if (dto.newPassword === dto.currentPassword) throw new AppError(400, 'New password must be different from the current one.');
    const updated = await this.auth.setPassword(req.user._id, dto.newPassword);
    this.audit.log({ req, action: 'auth.password_change' });
    return { message: 'Password changed.', token: this.tokens.sign(updated), user: serializeUser(updated), shop: serializeShop(updated.shopId) };
  }
}
