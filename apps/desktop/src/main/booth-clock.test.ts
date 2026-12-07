import { describe, expect, it } from "vitest";
import { BoothClock } from "./booth-clock";

function clockAt(idleTimeoutSeconds = 300, warningSeconds = 30) {
    let now = 0;
    const clock = new BoothClock({ idleTimeoutSeconds, warningSeconds }, () => now);
    return {
        clock,
        advance(ms: number): void {
            now += ms;
        },
        at(): number {
            return now;
        },
    };
}

describe("BoothClock", () => {
    it("warns after the idle timeout and counts the warning down", () => {
        const { clock, advance } = clockAt();
        advance(299_000);
        expect(clock.tick()).toBeNull();
        advance(1_000);
        expect(clock.tick()).toEqual({ kind: "warning", secondsLeft: 30 });
        advance(15_000);
        expect(clock.tick()).toEqual({ kind: "countdown", secondsLeft: 15 });
        advance(14_000);
        expect(clock.tick()).toEqual({ kind: "countdown", secondsLeft: 1 });
        advance(1_000);
        expect(clock.tick()).toEqual({ kind: "reset" });
        // The reset is reported once even if the ticker runs again before the host reacts.
        expect(clock.tick()).toBeNull();
    });

    it("starts a fresh deadline on activity, until the warning is up", () => {
        const { clock, advance } = clockAt();
        advance(200_000);
        clock.noteActivity();
        advance(200_000);
        expect(clock.tick()).toBeNull();
        advance(100_000);
        expect(clock.tick()).toEqual({ kind: "warning", secondsLeft: 30 });

        // Input while the overlay is up does not dismiss it; only the cancel action does.
        clock.noteActivity();
        expect(clock.tick()).toBeNull();
        expect(clock.cancelWarning()).toBe(true);
        expect(clock.tick()).toBeNull();
        advance(299_000);
        expect(clock.tick()).toBeNull();
        advance(1_000);
        expect(clock.tick()).toEqual({ kind: "warning", secondsLeft: 30 });
    });

    it("stays suspended after a reset until the next input", () => {
        const { clock, advance } = clockAt(60, 10);
        advance(60_000);
        expect(clock.tick()).toEqual({ kind: "warning", secondsLeft: 10 });
        advance(10_000);
        expect(clock.tick()).toEqual({ kind: "reset" });
        clock.suspend();

        // A title screen waiting for the next player is not wiped again.
        advance(3_600_000);
        expect(clock.tick()).toBeNull();

        clock.noteActivity();
        advance(59_000);
        expect(clock.tick()).toBeNull();
        advance(1_000);
        expect(clock.tick()).toEqual({ kind: "warning", secondsLeft: 10 });
    });

    it("freezes the remaining warning time while the exit prompt is open", () => {
        const { clock, advance } = clockAt(60, 30);
        advance(60_000);
        expect(clock.tick()).toEqual({ kind: "warning", secondsLeft: 30 });
        advance(10_000);
        expect(clock.tick()).toEqual({ kind: "countdown", secondsLeft: 20 });

        clock.pause();
        advance(120_000);
        expect(clock.tick()).toBeNull();
        expect(clock.state).toBe("paused");

        clock.resume();
        expect(clock.state).toBe("warning");
        advance(5_000);
        expect(clock.tick()).toEqual({ kind: "countdown", secondsLeft: 15 });
    });

    it("does not count while the timeout is off", () => {
        const { clock, advance } = clockAt(0, 30);
        advance(86_400_000);
        expect(clock.tick()).toBeNull();
        expect(clock.cancelWarning()).toBe(false);
    });
});
