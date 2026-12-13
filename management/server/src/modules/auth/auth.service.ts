import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { M } from '../../database/schemas';
import { StorefrontService } from '../shop/storefront.service';
import { normalizeRole, permissionsFor } from '../../config/permissions';

const BCRYPT_ROUNDS = 12;

export function serializeUser(user: any) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: normalizeRole(user.role),
    permissions: permissionsFor(user.role),
    phone: user.phone,
    shopId: user.shopId ? user.shopId._id || user.shopId : null,
    isActive: user.isActive,
    mustChangePassword: !!user.mustChangePassword,
  };
}

export function serializeShop(shop: any) {
  if (!shop || !shop._id) return null;
  return { id: shop._id, name: shop.name, ownerName: shop.ownerName, phone: shop.phone, address: shop.address, city: shop.city, email: shop.email, type: shop.type, isActive: shop.isActive, slug: shop.slug || null, storefrontEnabled: !!shop.storefrontEnabled };
}

/** Accounts, passwords, brute-force lockout and token revocation. */
@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');
  private readonly maxFailed = Number(process.env.MAX_FAILED_LOGINS || 5);
  private readonly lockMinutes = Number(process.env.LOCKOUT_MINUTES || 15);
  // A real hash used to burn the same CPU time when the email does not exist (prevents account enumeration by timing).
  private readonly dummyHash = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

  constructor(
    @InjectModel(M.User) private readonly users: Model<any>,
    @InjectModel(M.Shop) private readonly shops: Model<any>,
    private readonly storefront: StorefrontService,
  ) {}

  hashPassword(pw: string) {
    return bcrypt.hash(pw, BCRYPT_ROUNDS);
  }

  comparePassword(pw: string, hash: string) {
    return bcrypt.compare(pw, hash);
  }

  /** Returns { user } on success or { error: 'invalid' | 'locked' | 'disabled', retryAfterMin? }. */
  async login(email: string, password: string): Promise<{ user?: any; error?: string; retryAfterMin?: number }> {
    const user = await this.users.findOne({ email: String(email).toLowerCase().trim() }).populate('shopId');
    if (!user) {
      await bcrypt.compare(String(password), this.dummyHash);
      return { error: 'invalid' };
    }
    if (user.lockUntil && user.lockUntil > new Date()) {
      return { error: 'locked', retryAfterMin: Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000), user };
    }
    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      const upd = await this.users.findOneAndUpdate({ _id: user._id }, { $inc: { failedLogins: 1 } }, { new: true });
      if (upd && upd.failedLogins >= this.maxFailed) {
        await this.users.updateOne({ _id: user._id }, { $set: { lockUntil: new Date(Date.now() + this.lockMinutes * 60000), failedLogins: 0 } });
        return { error: 'locked', retryAfterMin: this.lockMinutes, user };
      }
      return { error: 'invalid', user };
    }
    if (!user.isActive) return { error: 'disabled', user };
    await this.users.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockUntil: null, lastLoginAt: new Date() } });
    return { user };
  }

  countUsers() {
    return this.users.estimatedDocumentCount();
  }

  async register({ fullName, email, password, phone }: { fullName: string; email: string; password: string; phone?: string }) {
    const exists = await this.users.findOne({ email });
    if (exists) return { success: false, message: 'An account with this email already exists.' };
    const user = await this.users.create({ fullName, email, passwordHash: await this.hashPassword(password), phone, role: 'Owner', isActive: true, passwordChangedAt: new Date() });
    return { success: true, user };
  }

  async registerShop(userId: any, data: { name: string; ownerName?: string; phone?: string; address?: string; city?: string; email?: string | null; type: string }) {
    const user = await this.users.findById(userId);
    if (!user) return { success: false, message: 'You must be logged in to register a shop.' };
    if (user.shopId) return { success: false, message: 'This account already has a shop.' };
    if (user.role !== 'Owner') return { success: false, message: 'Only an Owner account can register a shop.' };

    let shop = await this.shops.create({ ...data, storefrontEnabled: true });
    try {
      shop = await this.storefront.ensureSlug(shop);
    } catch (err: any) {
      this.logger.warn(`Could not auto-generate slug on register: ${err.message}`);
    }
    user.shopId = shop._id;
    await user.save();
    return { success: true, message: `${data.type} shop '${data.name}' created successfully!`, shop, user };
  }

  /** Changes the password and revokes every existing token (tokenVersion bump). */
  setPassword(userId: any, newPassword: string, { mustChange = false } = {}) {
    return this.hashPassword(newPassword).then((passwordHash) =>
      this.users
        .findOneAndUpdate(
          { _id: userId },
          { $set: { passwordHash, mustChangePassword: mustChange, passwordChangedAt: new Date(), failedLogins: 0, lockUntil: null }, $inc: { tokenVersion: 1 } },
          { new: true },
        )
        .populate('shopId'),
    );
  }

  revokeTokens(userId: any) {
    return this.users.findOneAndUpdate({ _id: userId }, { $inc: { tokenVersion: 1 } }, { new: true });
  }
}
