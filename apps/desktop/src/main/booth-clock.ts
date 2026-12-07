/**
 * The idle clock behind a booth session.
 *
 * It is deliberately free of Electron and timers: the session calls `tick` on an interval and the
 * tests call it with a fixed clock instead. Time is always passed in through `now`, so a test never
 * sleeps.
 *
 * Phases:
 * - `armed`: input resets the deadline; once the timeout passes the clock enters `warning`.
 * - `warning`: the reset can be cancelled; `secondsLeft` counts down once per second.
 * - `paused`: the exit prompt is open; remaining time is preserved rather than spent.
 * - `suspended`: after a reset, or after a game window was restarted. No deadline runs until the
 *   next input, so a title screen waiting for the next player is not wiped again.
 */

export type BoothClockSettings = {
    idleTimeoutSeconds: number;
    warningSeconds: number;
};

export type BoothClockEvent =
    | { kind: "warning"; secondsLeft: number }
    | { kind: "countdown"; secondsLeft: number }
    | { kind: "reset" };

export type BoothClockPhase = "armed" | "warning" | "paused" | "suspended";

export class BoothClock {
    private phase: BoothClockPhase = "armed";
    private lastActivityAt: number;
    private warningStartedAt = 0;
    private pausedFrom: "armed" | "warning" | null = null;
    private pausedAt = 0;
    private resetEmitted = false;
    private lastSecondsLeft: number | null = null;

    constructor(
        private readonly settings: BoothClockSettings,
        private readonly now: () => number = Date.now,
    ) {
        this.lastActivityAt = this.now();
    }

    get state(): BoothClockPhase {
        return this.phase;
    }

    /** Game input. Also starts the clock again after a reset suspended it. */
    noteActivity(): void {
        const now = this.now();
        if (this.phase === "suspended") {
            this.phase = "armed";
            this.lastActivityAt = now;
            return;
        }
        if (this.phase === "armed") {
            this.lastActivityAt = now;
        }
    }

    /** One period of the session's ticker. Returns at most one transition or countdown step. */
    tick(): BoothClockEvent | null {
        if (this.settings.idleTimeoutSeconds <= 0) {
            return null;
        }
        const now = this.now();
        if (this.phase === "armed") {
            if (now - this.lastActivityAt < this.settings.idleTimeoutSeconds * 1000) {
                return null;
            }
            this.phase = "warning";
            this.warningStartedAt = now;
            this.resetEmitted = false;
            this.lastSecondsLeft = this.settings.warningSeconds;
            return { kind: "warning", secondsLeft: this.settings.warningSeconds };
        }
        if (this.phase === "warning") {
            const remainingMs = this.settings.warningSeconds * 1000 - (now - this.warningStartedAt);
            if (remainingMs <= 0) {
                if (this.resetEmitted) {
                    return null;
                }
                this.resetEmitted = true;
                return { kind: "reset" };
            }
            const secondsLeft = Math.ceil(remainingMs / 1000);
            if (secondsLeft === this.lastSecondsLeft) {
                return null;
            }
            this.lastSecondsLeft = secondsLeft;
            return { kind: "countdown", secondsLeft };
        }
        return null;
    }

    /** Dismisses the warning. Returns whether there was a warning to dismiss. */
    cancelWarning(): boolean {
        if (this.phase !== "warning") {
            return false;
        }
        this.phase = "armed";
        this.lastActivityAt = this.now();
        this.resetEmitted = false;
        this.lastSecondsLeft = null;
        return true;
    }

    /** Stops the clock for a reset that is about to run. */
    suspend(): void {
        this.phase = "suspended";
        this.pausedFrom = null;
        this.resetEmitted = false;
        this.lastSecondsLeft = null;
    }

    /** Freezes time while the exit prompt is open, keeping whatever remained. */
    pause(): void {
        if (this.phase === "paused" || this.phase === "suspended") {
            return;
        }
        this.pausedFrom = this.phase;
        this.pausedAt = this.now();
        this.phase = "paused";
    }

    resume(): void {
        if (this.phase !== "paused" || this.pausedFrom === null) {
            return;
        }
        const delta = this.now() - this.pausedAt;
        this.lastActivityAt += delta;
        this.warningStartedAt += delta;
        this.phase = this.pausedFrom;
        this.pausedFrom = null;
    }

    /** A new game page was loaded under the same session; start the deadline over. */
    resetIdleTimer(): void {
        if (this.phase === "armed" || this.phase === "warning") {
            this.phase = "armed";
            this.lastActivityAt = this.now();
            this.resetEmitted = false;
            this.lastSecondsLeft = null;
        }
    }
}
