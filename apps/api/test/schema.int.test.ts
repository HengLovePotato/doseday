/**
 * Guards against drift between prisma/schema.prisma (which types the client) and the hand-written
 * SQL migrations (which build the database): every model field must exist as a column with the
 * same nullability and a compatible type, every column must be known to Prisma, and enum values
 * must match.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sql } from './helpers.js';

interface Field {
  column: string;
  type: string;
  optional: boolean;
  list: boolean;
  dbType: string | null;
}

const schemaPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../prisma/schema.prisma',
);
const schema = readFileSync(schemaPath, 'utf8');

function parseEnums(): Map<string, { dbName: string; values: string[] }> {
  const enums = new Map<string, { dbName: string; values: string[] }>();
  for (const [, name, body] of schema.matchAll(/^enum (\w+) \{([\s\S]*?)^\}/gm)) {
    const lines = body!
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.startsWith('///'));
    const map = lines.find((l) => l.startsWith('@@map'));
    enums.set(name!, {
      dbName: map ? map.match(/"(.+)"/)![1]! : name!,
      values: lines.filter((l) => !l.startsWith('@@')),
    });
  }
  return enums;
}

function parseModels(enumNames: Set<string>): Map<string, Field[]> {
  const models = new Map<string, Field[]>();
  const scalar = new Set(['String', 'Int', 'Decimal', 'DateTime', 'Boolean', ...enumNames]);
  for (const [, name, body] of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const lines = body!.split('\n').map((l) => l.trim());
    const table = lines.find((l) => l.startsWith('@@map'))?.match(/"(.+)"/)?.[1] ?? name!;
    const fields: Field[] = [];
    for (const line of lines) {
      const m = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?(.*)$/);
      if (!m || line.startsWith('@@') || !scalar.has(m[2]!)) continue;
      const attrs = m[5] ?? '';
      fields.push({
        column: attrs.match(/@map\("(.+?)"\)/)?.[1] ?? m[1]!,
        type: m[2]!,
        list: Boolean(m[3]),
        optional: Boolean(m[4]),
        dbType: attrs.match(/@db\.(\w+)/)?.[1] ?? null,
      });
    }
    models.set(table, fields);
  }
  return models;
}

function expectedDataType(field: Field, enumNames: Set<string>): string {
  if (field.list) return 'ARRAY';
  if (enumNames.has(field.type)) return 'USER-DEFINED';
  switch (field.type) {
    case 'String':
      return field.dbType === 'Uuid' ? 'uuid' : 'text';
    case 'Int':
      return 'integer';
    case 'Decimal':
      return 'numeric';
    case 'Boolean':
      return 'boolean';
    case 'DateTime':
      return field.dbType === 'Date' ? 'date' : 'timestamp with time zone';
    default:
      throw new Error(`Unhandled Prisma type ${field.type}`);
  }
}

const enums = parseEnums();
const enumNames = new Set(enums.keys());
const models = parseModels(enumNames);

describe('schema drift', () => {
  it('parses the Prisma schema', () => {
    expect([...models.keys()].sort()).toEqual([
      'dose_logs',
      'medications',
      'refills',
      'schedules',
      'sessions',
      'users',
    ]);
  });

  it('has exactly the tables Prisma knows about', async () => {
    const rows = await sql<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'`,
    );
    expect(rows.map((r) => r.table_name).sort()).toEqual([...models.keys()].sort());
  });

  for (const [table, fields] of models) {
    it(`matches columns, types and nullability of ${table}`, async () => {
      const rows = await sql<{ column_name: string; data_type: string; is_nullable: string }>(
        `SELECT column_name, data_type, is_nullable FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1`,
        [table],
      );
      const actual = Object.fromEntries(
        rows.map((r) => [r.column_name, { type: r.data_type, nullable: r.is_nullable === 'YES' }]),
      );
      const expected = Object.fromEntries(
        fields.map((f) => [
          f.column,
          { type: expectedDataType(f, enumNames), nullable: f.optional },
        ]),
      );
      expect(actual).toEqual(expected);
    });
  }

  it('has the same enum values', async () => {
    for (const { dbName, values } of enums.values()) {
      const rows = await sql<{ label: string }>(
        `SELECT e.enumlabel AS label FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = $1 ORDER BY e.enumsortorder`,
        [dbName],
      );
      expect(rows.map((r) => r.label)).toEqual(values);
    }
  });

  it('enforces the CHECK constraints the domain relies on', async () => {
    const rows = await sql<{ conname: string }>(
      `SELECT conname FROM pg_constraint WHERE contype = 'c'`,
    );
    const names = rows.map((r) => r.conname);
    expect(names).toEqual(
      expect.arrayContaining([
        'schedules_kind_fields',
        'schedules_times_format',
        'medications_stock_non_negative',
        'dose_logs_stock_deducted_range',
        'dose_logs_taken_has_time',
      ]),
    );
  });
});
