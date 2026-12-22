/**
 * Writes the OpenAPI document to a YAML file without starting the HTTP server or touching the
 * database: `npm run openapi:export` → docs/openapi.yaml.
 */
import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { stringify } from 'yaml';
import { AppModule } from './app.module.js';
import { buildOpenApi, configureApp } from './app.setup.js';
import { loadConfig } from './config/config.js';

const target = path.resolve(process.argv[2] ?? 'openapi.yaml');
const config = loadConfig({ databaseUrl: 'postgresql://unused:unused@localhost:5432/unused' });
const app = configureApp(
  await NestFactory.create(AppModule.register(config), { logger: false }),
  config,
);
const doc = buildOpenApi(app);
await writeFile(target, stringify(doc, { sortMapEntries: false, lineWidth: 0 }));
await app.close();
console.info(`OpenAPI document written to ${target}`);
