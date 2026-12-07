import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { BOOTH_LIMITS } from "@narraleaf/player-launcher-protocol";

/**
 * The booth exit password, stored as a salted scrypt hash.
 *
 * Only booth mode uses it, and it is checked no more than a few times per session, so a synchronous
 * derivation is fine: at these parameters it costs a few dozen milliseconds, far below the time a
 * person needs to type a password. The record is a pair of hex strings; nothing else ever sees the
 * password itself.
 */

const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1 } as const;

export type BoothPinRecord = {
    salt: string;
    hash: string;
};

export function isValidBoothPin(pin: unknown): pin is string {
    if (typeof pin !== "string") {
        return false;
    }
    const { min, max } = BOOTH_LIMITS.pinLength;
    if (pin.length < min || pin.length > max) {
        return false;
    }
    // Control characters would make the password impossible to type in the overlay; edge spaces
    // would make two visually identical passwords different.
    return !/[\u0000-\u001f\u007f]/.test(pin) && pin.trim() === pin;
}

export function hashBoothPin(pin: string): BoothPinRecord {
    const salt = randomBytes(SALT_LENGTH);
    const hash = scryptSync(pin, salt, KEY_LENGTH, SCRYPT_OPTIONS);
    return { salt: salt.toString("hex"), hash: hash.toString("hex") };
}

export function verifyBoothPin(pin: unknown, record: BoothPinRecord | null): boolean {
    if (typeof pin !== "string" || !record) {
        return false;
    }
    let salt: Buffer;
    let expected: Buffer;
    try {
        salt = Buffer.from(record.salt, "hex");
        expected = Buffer.from(record.hash, "hex");
    } catch {
        return false;
    }
    if (salt.length !== SALT_LENGTH || expected.length !== KEY_LENGTH) {
        return false;
    }
    let actual: Buffer;
    try {
        actual = scryptSync(pin, salt, KEY_LENGTH, SCRYPT_OPTIONS);
    } catch {
        return false;
    }
    return timingSafeEqual(actual, expected);
}

/** Reads a stored record, ignoring anything that is not exactly one salt and one hash. */
export function normalizeBoothPinRecord(value: unknown): BoothPinRecord | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return null;
    }
    const record = value as Record<string, unknown>;
    const salt = record.salt;
    const hash = record.hash;
    if (typeof salt !== "string" || typeof hash !== "string") {
        return null;
    }
    if (!/^[0-9a-f]+$/i.test(salt) || !/^[0-9a-f]+$/i.test(hash)) {
        return null;
    }
    if (salt.length !== SALT_LENGTH * 2 || hash.length !== KEY_LENGTH * 2) {
        return null;
    }
    return { salt, hash };
}
