/** Machine-readable codes for business-rule violations; the HTTP layer maps them to 409/422. */
export type DomainErrorCode =
  | 'ALREADY_TAKEN'
  | 'ALREADY_SKIPPED'
  | 'UNDO_FIRST'
  | 'NOTHING_TO_UNDO'
  | 'SLOT_IN_FUTURE'
  | 'SLOT_TOO_OLD'
  | 'NOT_A_SLOT'
  | 'AS_NEEDED_TOO_SOON'
  | 'AS_NEEDED_DAILY_LIMIT'
  | 'NOT_AS_NEEDED'
  | 'SCHEDULE_HAS_HISTORY'
  | 'MEDICATION_ARCHIVED'
  | 'INSUFFICIENT_STOCK'
  | 'INVALID_SCHEDULE';

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
