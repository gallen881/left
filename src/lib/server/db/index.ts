import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import * as schema from './schema';

export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'data');
mkdirSync(DATA_DIR, { recursive: true, mode: 0o750 }); // The password hash is in there: not for other accounts on this machine

const sqlite = new Database(path.join(DATA_DIR, 'blog.db'));
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });
export { schema };
