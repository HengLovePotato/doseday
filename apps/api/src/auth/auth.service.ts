import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { AppConfig } from '../config/config.js';
import { APP_CONFIG } from '../config/tokens.js';
import { ApiError } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { isValidTimezone } from '../domain/dates.js';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LoginDto, RegisterDto, UpdateProfileDto, UserDto } from './auth.dto.js';
import { hashToken, newSessionToken } from './tokens.js';

const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    timezone: user.timezone,
    graceMinutes: user.graceMinutes,
    createdAt: user.createdAt.toISOString(),
  };
}

function assertTimezone(zone: string | undefined): void {
  if (zone !== undefined && !isValidTimezone(zone)) {
    throw new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'VALIDATION_FAILED',
      `"${zone}" is not a known time zone.`,
      {
        fields: [{ field: 'timezone', messages: ['Pick a time zone from the list.'] }],
      },
    );
  }
}

@Injectable()
export class AuthService {
  /** Compared against when the email is unknown, so both paths take about as long. */
  private readonly dummyHash: string;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    this.dummyHash = bcrypt.hashSync('doseday-timing-equaliser', config.bcryptRounds);
  }

  async register(dto: RegisterDto) {
    assertTimezone(dto.timezone);
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ApiError(
        HttpStatus.CONFLICT,
        'EMAIL_TAKEN',
        'An account with that email already exists.',
      );
    }
    const passwordHash = await bcrypt.hash(dto.password, this.config.bcryptRounds);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
        timezone: dto.timezone ?? 'UTC',
      },
    });
    return this.startSession(user);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? this.dummyHash);
    if (!user || !ok) {
      throw new ApiError(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect.',
      );
    }
    return this.startSession(user);
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }

  /** Resolves a session token to its user, or null when unknown or expired. */
  async authenticate(token: string): Promise<AuthUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session) return null;
    const now = Date.now();
    if (session.expiresAt.getTime() <= now) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastUsedAt: new Date(now) },
      });
    }
    const { user } = session;
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      timezone: user.timezone,
      graceMinutes: user.graceMinutes,
      sessionId: session.id,
    };
  }

  async me(userId: string): Promise<UserDto> {
    return toUserDto(await this.prisma.user.findUniqueOrThrow({ where: { id: userId } }));
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<UserDto> {
    assertTimezone(dto.timezone);
    const user = await this.prisma.user.update({ where: { id: userId }, data: dto });
    return toUserDto(user);
  }

  private async startSession(user: User) {
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + this.config.sessionTtlDays * 86_400_000);
    await this.prisma.session.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
    });
    // Opportunistic clean-up of this user's expired sessions.
    await this.prisma.session.deleteMany({
      where: { userId: user.id, expiresAt: { lt: new Date() } },
    });
    return { user: toUserDto(user), token, expiresAt };
  }
}
