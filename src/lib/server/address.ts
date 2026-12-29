// The address of a piece: a random code that says nothing about the title or how many pieces there are.
import { randomInt } from 'node:crypto';

/** No vowels, so a code never spells a word, and nothing that looks like something else (0 and o, 1 and l). The migration that gave earlier pieces their codes uses the same letters. */
const LETTERS = 'bcdfghjkmnpqrstvwxyz23456789';

export const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export const addressOf = (type: 'book' | 'article' | 'essay' | 'album', { code }: { code: string }) => `/${type}s/${code}`;
