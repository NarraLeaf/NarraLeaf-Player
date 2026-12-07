import { describe, expect, it } from "vitest";
import {
    hashBoothPin,
    isValidBoothPin,
    normalizeBoothPinRecord,
    verifyBoothPin,
} from "./booth-pin";

describe("booth password", () => {
    it("accepts 4 to 32 printable characters", () => {
        expect(isValidBoothPin("1234")).toBe(true);
        expect(isValidBoothPin("correct horse battery staple")).toBe(true);
        expect(isValidBoothPin("abcd1234!@#$")).toBe(true);
    });

    it("refuses short, long, padded or control-character passwords", () => {
        expect(isValidBoothPin("123")).toBe(false);
        expect(isValidBoothPin("x".repeat(33))).toBe(false);
        expect(isValidBoothPin(" 1234")).toBe(false);
        expect(isValidBoothPin("1234 ")).toBe(false);
        expect(isValidBoothPin("12\n34")).toBe(false);
        expect(isValidBoothPin(1234)).toBe(false);
        expect(isValidBoothPin(null)).toBe(false);
    });

    it("verifies only the matching password", () => {
        const record = hashBoothPin("open sesame");
        expect(record.salt).not.toBe(record.hash);
        expect(record.salt).toMatch(/^[0-9a-f]{32}$/);
        expect(record.hash).toMatch(/^[0-9a-f]{64}$/);
        expect(verifyBoothPin("open sesame", record)).toBe(true);
        expect(verifyBoothPin("Open sesame", record)).toBe(false);
        expect(verifyBoothPin("", record)).toBe(false);
        expect(verifyBoothPin("open sesame", null)).toBe(false);
        expect(JSON.stringify(record)).not.toContain("open sesame");
    });

    it("salts every record, so equal passwords differ on disk", () => {
        const first = hashBoothPin("same password");
        const second = hashBoothPin("same password");
        expect(first.salt).not.toBe(second.salt);
        expect(first.hash).not.toBe(second.hash);
    });

    it("rejects a malformed stored record", () => {
        expect(normalizeBoothPinRecord(null)).toBeNull();
        expect(normalizeBoothPinRecord({ salt: "aa", hash: "bb" })).toBeNull();
        expect(normalizeBoothPinRecord({ salt: 1, hash: 2 })).toBeNull();
        expect(normalizeBoothPinRecord("record")).toBeNull();
    });

    it("survives a record with the wrong hash length", () => {
        const record = hashBoothPin("password");
        expect(verifyBoothPin("password", { ...record, hash: "00" })).toBe(false);
    });
});
