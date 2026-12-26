// The owner's password. The site and scripts/admin-user.mjs share this file, because both must treat it in exactly the same way;
// otherwise a password could be set that does not open the drawer. Node runs this file directly, so it may only use type annotations that can simply be stripped.
// Passwords have no limit on length or characters; that is up to the owner.
import { hash, verify } from '@node-rs/argon2';

// The minimum Argon2id parameters recommended by OWASP (this package uses Argon2id by default)
const PARAMS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

/** Full-width and half-width forms, or the same character typed with different input methods, must count as the same password. */
const normalize = (raw: string): string => raw.normalize('NFKC');

export const hashPassword = (raw: string): Promise<string> => hash(normalize(raw), PARAMS);

export const verifyPassword = (stored: string, raw: string): Promise<boolean> => verify(stored, normalize(raw));
