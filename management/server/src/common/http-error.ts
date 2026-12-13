import { HttpException } from '@nestjs/common';

/**
 * One error type for the whole API. The global exception filter turns it into the JSON body
 * the frontends already understand: { message, code?, ...extra }.
 */
export class AppError extends HttpException {
  constructor(status: number, message: string, code?: string, extra: Record<string, unknown> = {}) {
    super({ message, ...(code ? { code } : {}), ...extra }, status);
  }
}

export const badRequest = (message: string, code?: string) => new AppError(400, message, code);
export const notFound = (message: string, code?: string) => new AppError(404, message, code);
export const forbidden = (message: string, code?: string, extra?: Record<string, unknown>) => new AppError(403, message, code, extra);
export const unauthorized = (message: string, code?: string) => new AppError(401, message, code);
