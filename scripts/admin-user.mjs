#!/usr/bin/env node
// Set the owner's password (it opens the locked drawer on the left of the desk). Resetting it locks the drawer again on every device.
import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { hashPassword } from '../src/lib/server/credentials.ts';

const file = path.join(path.resolve(process.env.DATA_DIR ?? 'data'), 'blog.db');
if (!existsSync(file)) quit(`Database not found: ${file}. Run npm run db:migrate first.`);
const db = new Database(file);
db.pragma('foreign_keys = ON');
if (!db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sessions'`).get()) {
	quit('The database is out of date. Run npm run db:migrate first.');
}

// Keep the password off the screen while it is typed: readline's output passes through here and is dropped while muted
let muted = false;
const screen = new Writable({
	write(chunk, _encoding, done) {
		if (!muted) process.stdout.write(chunk);
		done();
	}
});
const rl = readline.createInterface({ input: process.stdin, output: screen, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
rl.on('SIGINT', () => {
	muted = false;
	console.log();
	quit('Cancelled. Nothing was changed.');
});

async function ask(question, { hidden = false } = {}) {
	rl.setPrompt(question); // Keeps the prompt when backspace redraws the line
	rl.prompt();
	muted = hidden;
	const { value, done } = await lines.next();
	muted = false;
	if (hidden) console.log();
	if (done) quit('\nInput ended. Nothing was changed.');
	return value;
}

function quit(message) {
	console.error(message);
	process.exit(1);
}

const owner = db.prepare(`SELECT id FROM users WHERE role = 'admin' ORDER BY id`).get();
if (owner) console.log('A password is already set. This replaces it and locks the drawer again on every device.');
const password = await ask('New password (not shown while typing): ', { hidden: true });
if (!password) quit('No password entered. Nothing was changed.');
if ((await ask('Type it again: ', { hidden: true })) !== password) quit('The passwords do not match. Nothing was changed.');
rl.close();

const passwordHash = await hashPassword(password);
db.transaction(() => {
	if (owner) {
		db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, owner.id);
		db.prepare('DELETE FROM sessions WHERE user_id = ?').run(owner.id);
	} else {
		db.prepare(`INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES ('owner', 'Owner', ?, 'admin', ?)`).run(
			passwordHash,
			Math.floor(Date.now() / 1000)
		);
	}
})();
db.close();
console.log('Password set. Click the locked drawer on the left of the desk and enter it to open the drawer.');
