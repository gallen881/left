#!/usr/bin/env node
// Apply database migrations from ./drizzle (creates or updates the schema).
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.env.DATA_DIR ?? 'data');
mkdirSync(dataDir, { recursive: true });
const sqlite = new Database(path.join(dataDir, 'blog.db'));
sqlite.pragma('foreign_keys = ON');
migrate(drizzle(sqlite), { migrationsFolder: path.resolve(import.meta.dirname, '..', 'drizzle') });
sqlite.close();
console.log('migrated', path.join(dataDir, 'blog.db'));
