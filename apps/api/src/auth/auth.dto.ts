import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class RegisterDto {
  /** Sign-in email; stored lower-case. */
  @Transform(lower)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  /** At least 8 characters. */
  @IsString()
  @MinLength(8, { message: 'Use at least 8 characters for the password.' })
  @MaxLength(128)
  password: string;

  @Transform(trim)
  @IsString()
  @Length(1, 60, { message: 'Your name must be 1–60 characters.' })
  displayName: string;

  /** IANA time zone, e.g. "Asia/Kuala_Lumpur". Defaults to UTC. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

export class LoginDto {
  @Transform(lower)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 60)
  displayName?: string;

  /** IANA time zone used to decide what "today" means. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  /** Minutes after a dose time during which it still counts as on time (0–720). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  graceMinutes?: number;
}

export class UserDto {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  graceMinutes: number;
  createdAt: string;
}

export class AuthResponseDto {
  user: UserDto;
  /** The session token, for API clients that send `Authorization: Bearer`. Browsers use the cookie. */
  token: string;
  expiresAt: string;
}

export class SessionDto {
  /** Null when there is no valid session. */
  user: UserDto | null;
}
