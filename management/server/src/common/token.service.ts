import { Injectable, Logger } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

const PLACEHOLDER_SECRETS = ['', 'dev-secret-change-me', 'change-this-to-a-long-random-string'];

/** Signs and verifies the JWT access tokens. The token carries the user's tokenVersion (tv) so it can be revoked. */
@Injectable()
export class TokenService {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor() {
    this.secret = process.env.JWT_SECRET || 'dev-secret-change-me';
    this.expiresIn = process.env.JWT_EXPIRES_IN || '8h';
    if (process.env.NODE_ENV === 'production' && (PLACEHOLDER_SECRETS.includes(this.secret) || this.secret.length < 32)) {
      throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
    }
    if (PLACEHOLDER_SECRETS.includes(this.secret)) new Logger('Auth').warn('Using a placeholder JWT_SECRET (development only).');
  }

  sign(user: { _id: unknown; tokenVersion?: number }): string {
    return jwt.sign({ userId: String(user._id), tv: user.tokenVersion || 0 }, this.secret, { expiresIn: this.expiresIn as any });
  }

  verify(token: string): { userId: string; tv?: number } {
    return jwt.verify(token, this.secret) as any;
  }
}
