import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config/config.js';
import { APP_CONFIG } from '../config/tokens.js';
import { type AuthUser, CurrentUser, Public } from '../common/current-user.js';
import { AuthResponseDto, LoginDto, RegisterDto, UpdateProfileDto, UserDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { SESSION_COOKIE } from './tokens.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private cookieOptions(expires?: Date): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.cookieSecure,
      path: '/',
      expires,
    };
  }

  /** Create an account and start a session (sets the session cookie). */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const { user, token, expiresAt } = await this.auth.register(dto);
    res.cookie(SESSION_COOKIE, token, this.cookieOptions(expiresAt));
    return { user, token, expiresAt: expiresAt.toISOString() };
  }

  /** Sign in with email and password (sets the session cookie). */
  @Public()
  @UseGuards(ThrottlerGuard)
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const { user, token, expiresAt } = await this.auth.login(dto);
    res.cookie(SESSION_COOKIE, token, this.cookieOptions(expiresAt));
    return { user, token, expiresAt: expiresAt.toISOString() };
  }

  /** End the current session and clear the cookie. */
  @ApiCookieAuth()
  @HttpCode(204)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(user.sessionId);
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  /** The signed-in user's profile and settings. */
  @ApiCookieAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<UserDto> {
    return this.auth.me(user.id);
  }

  /** Update name, time zone or grace window. */
  @ApiCookieAuth()
  @Patch('me')
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto): Promise<UserDto> {
    return this.auth.updateProfile(user.id, dto);
  }
}
