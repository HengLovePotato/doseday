import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { createValidationPipe } from './common/validation.js';
import type { AppConfig } from './config/config.js';
import { SESSION_COOKIE } from './auth/tokens.js';

/** Middleware, pipes and filters shared by main.ts, the OpenAPI export and the integration tests. */
export function configureApp<T extends INestApplication>(app: T, config: AppConfig): T {
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  if (config.corsOrigins.length > 0) {
    app.enableCors({ origin: config.corsOrigins, credentials: true });
  }
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const doc = new DocumentBuilder()
    .setTitle('Doseday API')
    .setDescription(
      'Medication schedules, dose logging, adherence and refill forecasts. ' +
        'Authenticate with the session cookie set by /auth/login or with `Authorization: Bearer <token>`. ' +
        'Errors use `{ "error": { "code", "message", "details" } }`.',
    )
    .setVersion('0.1.0')
    .addCookieAuth(SESSION_COOKIE)
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, doc);
}
