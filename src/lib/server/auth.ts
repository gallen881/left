import { createHash, randomBytes } from 'node:crypto';
import { error, type Cookies } from '@sveltejs/kit';
import { and, asc, eq, gt, lte } from 'drizzle-orm';
import { db, schema } from './db';
import { verifyPassword } from './credentials';
import { addressKey, RateLimit, takeAll } from './rate-limit';

export interface Admin {
	id: number;
	username: string;
	displayName: string;
}

const COOKIE = 'desk_session';
const LIFETIME_S = 30 * 24 * 60 * 60;

// When testing over http on a local network, browsers refuse Secure cookies, so follow the address; the real site is https and always sets it
const cookieOptions = (url: URL) => ({ path: '/', httpOnly: true, sameSite: 'lax' as const, secure: url.protocol === 'https:' });

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// At most 10 tries per source in 15 minutes, reset by a correct one. A /48 of IPv6 holds 65,536 sources, so it gets 30 as a whole
const attempts = new RateLimit(10, 15 * 60 * 1000);
const nearby = new RateLimit(30, 15 * 60 * 1000);

/** Opens the owner's drawer with the password. There is only one owner, so no account name is needed. Returns null when it opened, otherwise the reason. */
export async function unlock({ password, address, cookies, url }: { password: string; address: string; cookies: Cookies; url: URL }): Promise<{ status: number; message: string } | null> {
	if (!password) return { status: 400, message: '還沒有輸入密碼。' };
	// Count first, compare the password after, so that sending many requests at once does not give extra tries
	const source = addressKey(address), around = addressKey(address, 3);
	const wait = takeAll([[attempts, source], [nearby, around]]);
	if (wait) return { status: 429, message: `試太多次了，請過 ${Math.ceil(wait / 60_000)} 分鐘再試。` };
	const owner = db.select().from(schema.users).where(eq(schema.users.role, 'admin')).orderBy(asc(schema.users.id)).get();
	if (!owner) return { status: 400, message: '還沒有設定密碼。請在伺服器上執行 npm run user:admin。' };
	if (!(await verifyPassword(owner.passwordHash, password))) return { status: 400, message: '密碼不對。' };
	attempts.clear(source);
	nearby.clear(around);
	startSession(cookies, url, owner.id);
	return null;
}

/** Everything only the owner may do calls this first. */
export function requireAdmin(locals: App.Locals): Admin {
	if (!locals.admin) error(403, '抽屜鎖著，請先用密碼打開。');
	return locals.admin;
}

/** Creates a new login and puts its token in the cookie. */
function startSession(cookies: Cookies, url: URL, userId: number) {
	const now = Date.now();
	endSession(cookies, url);
	db.delete(schema.sessions).where(lte(schema.sessions.expiresAt, new Date(now))).run();
	const token = randomBytes(32).toString('base64url');
	db.insert(schema.sessions)
		.values({ tokenHash: hashToken(token), userId, expiresAt: new Date(now + LIFETIME_S * 1000) })
		.run();
	cookies.set(COOKIE, token, { ...cookieOptions(url), maxAge: LIFETIME_S });
}

export function endSession(cookies: Cookies, url: URL) {
	const token = cookies.get(COOKIE);
	if (!token) return;
	db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(token))).run();
	cookies.delete(COOKIE, cookieOptions(url));
}

/** Which administrator sent this request. Visitors have no cookie, so the database is not queried for them. */
export function currentAdmin(cookies: Cookies): Admin | null {
	const token = cookies.get(COOKIE);
	if (!token) return null;
	return (
		db
			.select({ id: schema.users.id, username: schema.users.username, displayName: schema.users.displayName })
			.from(schema.sessions)
			.innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
			.where(and(eq(schema.sessions.tokenHash, hashToken(token)), gt(schema.sessions.expiresAt, new Date()), eq(schema.users.role, 'admin')))
			.get() ?? null
	);
}
