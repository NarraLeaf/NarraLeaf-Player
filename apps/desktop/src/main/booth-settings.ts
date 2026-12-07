import {
    BOOTH_LIMITS,
    DEFAULT_BOOTH_SETTINGS,
    type BoothSettings,
} from "@narraleaf/player-launcher-protocol";

/**
 * Validation for booth settings.
 *
 * `normalizeBoothSettings` is what a stored file is read through: a damaged or hand-edited value
 * falls back to the default per field, so the booth always has a usable configuration.
 * `mergeBoothSettings` is the launcher's write path and is strict instead, because a patch that
 * names a field with a wrong type is a caller bug rather than a stale file.
 */
export function normalizeBoothSettings(value: unknown): BoothSettings {
    const record = isRecord(value) ? value : {};
    const audio = isRecord(record.audio) ? record.audio : {};
    const defaults = DEFAULT_BOOTH_SETTINGS;
    return {
        idleTimeoutSeconds: isValidIdleTimeout(record.idleTimeoutSeconds)
            ? record.idleTimeoutSeconds
            : defaults.idleTimeoutSeconds,
        warningSeconds: isIntegerBetween(record.warningSeconds, BOOTH_LIMITS.warningSeconds)
            ? record.warningSeconds
            : defaults.warningSeconds,
        clearSaves: typeof record.clearSaves === "boolean" ? record.clearSaves : defaults.clearSaves,
        clearProgress: typeof record.clearProgress === "boolean" ? record.clearProgress : defaults.clearProgress,
        keepScreenAwake: typeof record.keepScreenAwake === "boolean"
            ? record.keepScreenAwake
            : defaults.keepScreenAwake,
        restartOnCrash: typeof record.restartOnCrash === "boolean"
            ? record.restartOnCrash
            : defaults.restartOnCrash,
        audio: {
            muteUntilInput: typeof audio.muteUntilInput === "boolean"
                ? audio.muteUntilInput
                : defaults.audio.muteUntilInput,
            muteAfterReset: typeof audio.muteAfterReset === "boolean"
                ? audio.muteAfterReset
                : defaults.audio.muteAfterReset,
            alwaysMuted: typeof audio.alwaysMuted === "boolean"
                ? audio.alwaysMuted
                : defaults.audio.alwaysMuted,
        },
    };
}

/** Applies a launcher patch strictly. Null means the patch is malformed and must be refused. */
export function mergeBoothSettings(current: BoothSettings, patch: unknown): BoothSettings | null {
    if (!isRecord(patch)) {
        return null;
    }
    const next: BoothSettings = { ...current, audio: { ...current.audio } };
    if ("idleTimeoutSeconds" in patch) {
        if (!isValidIdleTimeout(patch.idleTimeoutSeconds)) {
            return null;
        }
        next.idleTimeoutSeconds = patch.idleTimeoutSeconds;
    }
    if ("warningSeconds" in patch) {
        if (!isIntegerBetween(patch.warningSeconds, BOOTH_LIMITS.warningSeconds)) {
            return null;
        }
        next.warningSeconds = patch.warningSeconds;
    }
    for (const key of ["clearSaves", "clearProgress", "keepScreenAwake", "restartOnCrash"] as const) {
        if (!(key in patch)) {
            continue;
        }
        if (typeof patch[key] !== "boolean") {
            return null;
        }
        next[key] = patch[key];
    }
    if ("audio" in patch) {
        const audio = patch.audio;
        if (!isRecord(audio)) {
            return null;
        }
        for (const key of ["muteUntilInput", "muteAfterReset", "alwaysMuted"] as const) {
            if (!(key in audio)) {
                continue;
            }
            if (typeof audio[key] !== "boolean") {
                return null;
            }
            next.audio[key] = audio[key];
        }
    }
    return next;
}

function isValidIdleTimeout(value: unknown): value is number {
    return value === 0 || isIntegerBetween(value, BOOTH_LIMITS.idleTimeoutSeconds);
}

function isIntegerBetween(
    value: unknown,
    range: { readonly min: number; readonly max: number },
): value is number {
    return typeof value === "number"
        && Number.isInteger(value)
        && value >= range.min
        && value <= range.max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
