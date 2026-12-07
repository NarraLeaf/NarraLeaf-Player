import type { PlayerLaunchOptions } from "@narraleaf/player-protocol";

/**
 * What the game preload asks main for over a synchronous IPC at preload time.
 *
 * It is synchronous because `player.js` reads `window.__NL_PLAYER_HOST__.launchOptions` on its first
 * line, before the page's own scripts run. The gameId is decided by which window sent the request,
 * never by this payload.
 */
export type GameBootConfig = {
    protocol: number;
    gameId: string;
    capabilities: string[];
    launchOptions: PlayerLaunchOptions;
    /** True when this window is the booth session's game; the preload then wires its overlay. */
    booth: boolean;
};

export type GameHostRequestPayload = {
    method: string;
    params?: unknown;
};

/**
 * What the booth overlay shows above the game page.
 *
 * Main formats every string, so the overlay never needs a translator of its own. `secondsLeft` is
 * the only value the overlay formats itself, by placing `unit` beside the number; `totalSeconds`
 * lets it draw how much of the countdown is left.
 */
export type BoothOverlayState =
    | { kind: "none" }
    | { kind: "mutedHint"; text: string }
    | {
          kind: "idle";
          secondsLeft: number;
          totalSeconds: number;
          title: string;
          description: string;
          unit: string;
          cancelLabel: string;
          restartLabel: string;
      }
    | {
          kind: "exit";
          title: string;
          description: string;
          placeholder: string;
          submitLabel: string;
          cancelLabel: string;
          hint: string;
          error: string | null;
      }
    | { kind: "cleaning"; title: string; description: string };

/** What the overlay's buttons and password field report to main. */
export type BoothAction =
    | { action: "cancelIdle" }
    | { action: "restartNow" }
    | { action: "submitPin"; pin: string }
    | { action: "cancelExit" };
