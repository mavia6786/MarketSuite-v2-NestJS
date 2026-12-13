import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

const AUTOMATION_PREFIX = '/api/automation/v1';
const DEFAULT_CODES: Record<number, string> = { 400: 'VALIDATION_ERROR', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 413: 'TOO_LARGE', 429: 'RATE_LIMITED', 500: 'INTERNAL_ERROR', 503: 'SERVICE_UNAVAILABLE' };

/**
 * Central error handler. Every error response is JSON:
 *   normal API:      { message, code?, ... }
 *   automation API:  { error: { code, message } }
 * Mongoose cast/validation errors -> 400, duplicate key -> 409, bad JSON -> 400, unknown route -> 404.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    if (res.headersSent) return;

    let status = 500;
    let body: Record<string, any> = { message: 'Internal server error.', code: 'SERVER_ERROR' };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r: any = exception.getResponse();
      if (typeof r === 'string') body = { message: r };
      else {
        body = { ...r };
        delete body.statusCode;
        delete body.error;
        if (Array.isArray(body.message)) body.message = body.message.join(' ');
      }
      // Nest's own "route not found" -> same shape as before
      if (status === 404 && typeof body.message === 'string' && body.message.startsWith('Cannot ')) {
        body = { message: 'Not found.', code: 'NOT_FOUND' };
      }
      // body-parser errors arrive wrapped
      const cause: any = (exception as any).cause || r?.cause;
      if (cause?.type === 'entity.parse.failed' || (status === 400 && /JSON/.test(String(body.message)) && !body.code)) {
        body = { message: 'Malformed JSON body.', code: 'BAD_JSON' };
      }
      if (status === 413) body = { message: 'Request body too large.', code: 'TOO_LARGE' };
    } else if (exception?.type === 'entity.parse.failed') {
      status = 400;
      body = { message: 'Malformed JSON body.', code: 'BAD_JSON' };
    } else if (exception?.type === 'entity.too.large') {
      status = 413;
      body = { message: 'Request body too large.', code: 'TOO_LARGE' };
    } else if (exception?.name === 'CastError' || exception?.name === 'ValidationError') {
      status = 400;
      body = { message: exception.name === 'CastError' ? 'Invalid id or value.' : exception.message, code: 'VALIDATION' };
    } else if (exception?.code === 11000) {
      status = 409;
      body = { message: 'A record with the same unique value already exists.', code: 'DUPLICATE' };
    } else {
      this.logger.error(exception?.stack || String(exception));
    }

    if (String(req.originalUrl || '').startsWith(AUTOMATION_PREFIX)) {
      const code = body.code && body.code !== 'VALIDATION' ? body.code : DEFAULT_CODES[status] || 'AUTOMATION_ERROR';
      const message = status === 404 && body.code === 'NOT_FOUND' ? 'Automation endpoint not found.' : body.message;
      res.status(status).json({ error: { code: status === 400 && body.code === 'VALIDATION' ? 'VALIDATION_ERROR' : code, message } });
      return;
    }
    res.status(status).json(body);
  }
}
