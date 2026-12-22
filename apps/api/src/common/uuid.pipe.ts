import { HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import { ApiError } from './api-error.js';

/** Malformed ids are treated as "not found" so ids cannot be probed by shape. */
export const UuidParam = new ParseUUIDPipe({
  exceptionFactory: () => new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found.'),
});
