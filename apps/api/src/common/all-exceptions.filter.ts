import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { DomainError, type DomainErrorCode } from '../domain/errors.js';
import type { ApiErrorBody } from './api-error.js';

/** Business-rule codes that describe bad input (422) rather than a conflict with current state (409). */
const UNPROCESSABLE: ReadonlySet<DomainErrorCode> = new Set([
  'INVALID_SCHEDULE',
  'NOT_A_SLOT',
  'SLOT_IN_FUTURE',
  'SLOT_TOO_OLD',
  'NOT_AS_NEEDED',
]);

const STATUS_CODES: Partial<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

/** Turns every error into the `{ error: { code, message, details } }` shape. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, body] = this.toResponse(exception);
    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : exception);
    res.status(status).json(body);
  }

  private toResponse(exception: unknown): [number, ApiErrorBody] {
    if (exception instanceof DomainError) {
      const status = UNPROCESSABLE.has(exception.code)
        ? HttpStatus.UNPROCESSABLE_ENTITY
        : HttpStatus.CONFLICT;
      return [
        status,
        {
          error: {
            code: exception.code,
            message: exception.message,
            ...(exception.details ? { details: exception.details } : {}),
          },
        },
      ];
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return [
          HttpStatus.CONFLICT,
          { error: { code: 'DUPLICATE', message: 'That already exists.' } },
        ];
      }
      if (exception.code === 'P2025') {
        return [HttpStatus.NOT_FOUND, { error: { code: 'NOT_FOUND', message: 'Not found.' } }];
      }
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'object' && response !== null && 'error' in response) {
        const error = (response as { error: unknown }).error;
        if (typeof error === 'object' && error !== null && 'code' in error) {
          return [status, response as ApiErrorBody];
        }
      }
      const message =
        status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : typeof response === 'string'
            ? response
            : ((response as { message?: string }).message ?? exception.message);
      return [
        status,
        { error: { code: STATUS_CODES[status] ?? 'ERROR', message: String(message) } },
      ];
    }
    return [
      HttpStatus.INTERNAL_SERVER_ERROR,
      { error: { code: 'INTERNAL', message: 'Something went wrong.' } },
    ];
  }
}
