import crypto from 'crypto';

// No look-alikes (0/O, 1/l/I), since people copy these from an email or a screen.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const pick = (characters, length) => Array.from({ length }, () => characters[crypto.randomInt(characters.length)]).join('');

/** A random starter password, different for every account, e.g. JPTL-hkwmrtqz-4827. */
export const generateTemporaryPassword = () => `JPTL-${pick(LETTERS, 8)}-${pick(DIGITS, 4)}`;

/**
 * Every resident used to start with this same password, so anyone could guess it.
 * It is no longer given out, and signing in or choosing it is refused.
 */
export const isRetiredSharedPassword = (password) => String(password ?? '').trim().toLowerCase() === 'jptl2026';
